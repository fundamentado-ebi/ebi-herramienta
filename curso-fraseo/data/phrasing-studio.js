// ============================================================================
// MESA Y ESTUDIO UNIFICADO DE FRASEO BÍBLICO, CROMATISMO Y NOTAS (DIALS)
// Fusiona en UNA SOLA HERRAMIENTA:
//  - Flujo Guiado Paso a Paso (Pases 0–5: Offline + Co-piloto/Autopiloto IA)
//  - Vista Integral Libre (Todo en Uno: edición rápida, división, sangría, flechas y etiquetas)
//  - Matriz Cromática de 9 Colores palabra por palabra + Borrador + 3 Lentes
//  - Menú Contextual (Clic Derecho): Strong Griego/Hebreo, Interlineal, Gramática y Notas Exegéticas
//  - Conexión directa con las 9 Biblias Locales (./biblias/), Búsqueda Gramatical y API Key Global
//  - Exportación Académica Unificada: PNG de alta resolución, PDF Vertical/Horizontal multipágina y JSON
// ============================================================================
window.PhrasingStudio = (function () {
  const STUDIO_KEY = 'biblearc_phrasing_studio_v3';
  const LEGACY_STUDIO_KEY = 'biblearc_phrasing_studio_v2';
  const AI_CONF_KEY = 'biblearc_phrasing_ai_conf_v1';
  const SAVED_STUDIES_KEY = 'biblearc_phrasing_saved_list_v1';

  const K = window.PHRASING_KNOWLEDGE;
  const Engine = window.PhrasingOfflineEngine;

  const DEFAULT_9_COLORS = [
    { id: 'sustantivo', label: 'Sustantivos', short: 'Sust.', defaultHex: '#dc3545' },
    { id: 'verbo', label: 'Verbos', short: 'Verbos', defaultHex: '#28a745' },
    { id: 'pronombre', label: 'Pronombres', short: 'Pron.', defaultHex: '#6f42c1' },
    { id: 'determinante', label: 'Artículos / Det.', short: 'Art.', defaultHex: '#fd7e14' },
    { id: 'genitivo', label: 'Genitivos', short: 'Gen.', defaultHex: '#007bff' },
    { id: 'preposicion', label: 'Preposiciones', short: 'Prep.', defaultHex: '#eab308' },
    { id: 'adjetivo', label: 'Adjetivos', short: 'Adj.', defaultHex: '#e91e63' },
    { id: 'adverbio', label: 'Adverbios / Conj.', short: 'Adv/Conj', defaultHex: '#6c757d' },
    { id: 'secundario', label: 'Secundarios', short: 'Sec.', defaultHex: '#b19cd9' }
  ];

  let returnToStudioFlag = false;
  let undoStack = [];
  let pickingAnchorForId = null;
  let pickingTargetWordForId = null;
  let groupArrowMode = null; // null | { stage: 'select' | 'anchor', ids: [] }
  let extractState = null;
  let editingTextLineId = null;
  let activeBrush = null; // null | 'eraser' | { id, hex }
  let showColorBar = true;
  let exportMenuOpen = false;
  let aiBusy = false;
  let exportBusy = false;
  let inlineGrammarQuery = '';
  let bibleCompareCache = { key: '', rows: [], loading: false };
  let ctxState = null; // { x, y, lineId, wordIdx, cleanWord }
  let noteEditorState = null; // { lineId, wordIdx, cleanWord, text }
  let relPanelTabOverride = null; // null | 'core' | 'gen'
  let lastAutoNotice = null; // null | { tone: 'ok' | 'warn' | 'info', text: string }
  let reviewWarnLines = {}; // lineId -> string (aviso no bloqueante)

  let aiConfig = {
    useGlobalAppKeys: true,
    enabled: false,
    provider: 'gemini',
    apiKey: '',
    model: 'gemini-2.5-flash',
    baseUrl: 'https://api.openai.com/v1',
    showModal: false,
    lastStatus: ''
  };

  let state = {
    mode: 'offline',          // 'offline' | 'copilot' | 'autopilot'
    pacing: 'verse',          // 'verse' | 'all'
    activeVerse: 'all',
    showPrevContext: true,
    currentPass: 1,           // 0..5 + 6 ('Vista Integral Libre')
    subStage4: 'all',         // 'all' (unificado) | 'rels' | 'genitives' (filtro opcional)
    lenses: { grammar: false, notes: true, structure: true },
    selectedLineId: null,
    rightTab: 'learn',        // 'learn' | 'grammar' | 'tutor'
    passageRef: 'Juan 3:16',
    bibleMeta: { bookName: 'Juan', testament: 'NT', abbrev: 'Jn', chapter: 3, vStart: 16, vEnd: 16, version: 'RVR1960' },
    rawText: K.SAMPLE_PASSAGES[0].rawText,
    verses: Engine.parseVerses(K.SAMPLE_PASSAGES[0].rawText),
    lines: JSON.parse(JSON.stringify(K.SAMPLE_PASSAGES[0].workedSolution.lines)),
    savor: JSON.parse(JSON.stringify(K.SAMPLE_PASSAGES[0].workedSolution.savor)),
    instructorRefText: '',
    walkthroughNotes: null,
    feedback: null,
    tutorChat: [],
    savedModalOpen: false
  };

  function getRootEl() {
    return document.getElementById('phrasingGuidedStudioMount') || document.getElementById('view-lab');
  }

  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function uid() {
    return 'ln_' + Math.random().toString(36).slice(2, 9);
  }

  function getPalette() {
    const customMap = (typeof window.getExegesisColorMap === 'function') ? window.getExegesisColorMap() : null;
    return DEFAULT_9_COLORS.map(c => ({
      id: c.id,
      label: c.label,
      short: c.short,
      hex: (customMap && customMap[c.id] && customMap[c.id].hex) ? customMap[c.id].hex : c.defaultHex
    }));
  }

  function ensureWordMarks(ln) {
    if (!ln.wordMarks || typeof ln.wordMarks !== 'object') ln.wordMarks = {};
    return ln.wordMarks;
  }

  function loadStorage() {
    try {
      const rawS = localStorage.getItem(STUDIO_KEY) || localStorage.getItem(LEGACY_STUDIO_KEY);
      if (rawS) {
        const parsed = JSON.parse(rawS);
        state = Object.assign(state, parsed);
        if (!state.bibleMeta) {
          state.bibleMeta = { bookName: 'Juan', testament: 'NT', abbrev: 'Jn', chapter: 3, vStart: 16, vEnd: 16, version: 'LBLA' };
        }
        if (!state.lenses) {
          state.lenses = { grammar: false, notes: true, structure: true };
        } else if (typeof state.lenses.grammar !== 'boolean') {
          state.lenses.grammar = false;
        }
        state.subStage4 = 'all';
        (state.lines || []).forEach(ensureWordMarks);
      }
    } catch (e) {}
    try {
      const rawA = localStorage.getItem(AI_CONF_KEY);
      if (rawA) {
        aiConfig = Object.assign(aiConfig, JSON.parse(rawA), { showModal: false });
      }
    } catch (e) {}
  }

  function saveStorage() {
    try {
      localStorage.setItem(STUDIO_KEY, JSON.stringify(state));
      if (typeof window.syncSavorSummaryBox === 'function') {
        window.syncSavorSummaryBox(state.passageRef, state.savor);
      }
    } catch (e) {}
  }

  function saveAiConfig() {
    try {
      const copy = Object.assign({}, aiConfig, { showModal: false });
      localStorage.setItem(AI_CONF_KEY, JSON.stringify(copy));
    } catch (e) {}
  }

  function pushUndo() {
    undoStack.push(JSON.stringify({ lines: state.lines, savor: state.savor }));
    if (undoStack.length > 35) undoStack.shift();
  }

  function undo() {
    if (!undoStack.length) return;
    const snap = JSON.parse(undoStack.pop());
    state.lines = snap.lines;
    state.savor = snap.savor;
    extractState = null;
    pickingAnchorForId = null;
    pickingTargetWordForId = null;
    groupArrowMode = null;
    editingTextLineId = null;
    saveStorage();
    render();
  }

  // ==========================================================================
  // CONEXIÓN CON API KEY GLOBAL DE CONFIGURACIÓN (GEMINI FREE/PAID + AUTO FALLBACK)
  // ==========================================================================
  function getGlobalGeminiSettings() {
    const keyFree = (localStorage.getItem('geminiExtApiKeyFree') || '').trim();
    const keyPaid = (localStorage.getItem('geminiExtApiKeyPaid') || '').trim();
    const modelFree = (localStorage.getItem('geminiModelFree') || 'gemini-2.5-flash').trim();
    const modelPaid = (localStorage.getItem('geminiModelPaid') || 'gemini-2.5-flash').trim();
    const apiMode = (localStorage.getItem('geminiApiMode') || 'auto').trim();

    let primaryKey = '', primaryModel = 'gemini-2.5-flash', fallbackKey = '', fallbackModel = '', label = '';
    if (apiMode === 'free') {
      primaryKey = keyFree; primaryModel = modelFree;
      label = keyFree ? `Global Gratuita (${modelFree})` : '';
    } else if (apiMode === 'paid') {
      primaryKey = keyPaid; primaryModel = modelPaid;
      label = keyPaid ? `Global Pago (${modelPaid})` : '';
    } else {
      if (keyFree) {
        primaryKey = keyFree; primaryModel = modelFree;
        if (keyPaid) { fallbackKey = keyPaid; fallbackModel = modelPaid; label = `Global Auto (${modelFree} + respaldo Pago)`; }
        else label = `Global Auto (${modelFree})`;
      } else if (keyPaid) {
        primaryKey = keyPaid; primaryModel = modelPaid;
        label = `Global Auto (${modelPaid})`;
      }
    }
    return { ready: !!primaryKey, primaryKey, primaryModel, fallbackKey, fallbackModel, apiMode, label };
  }

  function hasAiReady() {
    const glob = getGlobalGeminiSettings();
    if (aiConfig.useGlobalAppKeys !== false && glob.ready) return true;
    if (!aiConfig.enabled) return false;
    if (aiConfig.provider === 'gemini') return !!aiConfig.apiKey.trim();
    return !!aiConfig.apiKey.trim() || /localhost|127\.0\.0\.1/.test(aiConfig.baseUrl || '');
  }

  function getAiStatusBadgeText() {
    const glob = getGlobalGeminiSettings();
    if (aiConfig.useGlobalAppKeys !== false && glob.ready) {
      return `● Activa (${glob.apiMode === 'paid' ? 'Pago' : 'Global'})`;
    }
    if (hasAiReady()) return '● Activa (Local)';
    return '○ Solo Offline';
  }

  function hasReturnContext() {
    return returnToStudioFlag;
  }

  function jumpToCourseStep(lessonId, stepNum) {
    if (!window.COURSE_LESSONS || !window.COURSE_LESSONS[lessonId]) return;
    returnToStudioFlag = true;
    if (typeof window.openCourseStepFromStudio === 'function') {
      window.openCourseStepFromStudio(lessonId, stepNum);
    }
  }

  // ==========================================================================
  // 9 BIBLIAS LOCALES (ExegesisBibleStore) + SELECTOR SUPERIOR COMPARTIDO
  // ==========================================================================
  async function loadFromLocalBible(bookName, chapter, vStart, vEnd, verKey, lessonIdOptional) {
    const ver = verKey || 'LBLA';
    const ch = parseInt(chapter, 10) || 1;
    const s = parseInt(vStart, 10) || 1;
    const e = Math.max(s, parseInt(vEnd, 10) || s);

    let versesArr = [];
    if (window.ExegesisBibleStore && typeof window.ExegesisBibleStore.getVersesForPassage === 'function') {
      versesArr = await window.ExegesisBibleStore.getVersesForPassage(ver, bookName, ch, s, e);
    }

    if (!versesArr || !versesArr.length) {
      alert(`No se pudo leer ${bookName} ${ch}:${s}-${e} (${ver}) desde ./biblias/. Si abriste por file:// sin servidor local, cárgala desde Pizarra (📚 Biblia Local .json) o pega el texto.`);
      return false;
    }

    const rawText = versesArr.map(v => `${v.verse} ${String(v.text || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()}`).join('\n');
    const rangeLbl = s === e ? `${s}` : `${s}–${e}`;
    const refLabel = `${bookName} ${ch}:${rangeLbl} (${ver})`;

    let instructorTxt = '';
    if (lessonIdOptional) {
      const task = K.getCourseAssignments().find(a => a.lessonId === Number(lessonIdOptional));
      if (task) instructorTxt = task.instructorText || '';
    }

    const bookInfo = (window.ExegesisBibleStore && window.ExegesisBibleStore.resolveBookEntry)
      ? window.ExegesisBibleStore.resolveBookEntry(bookName)
      : null;

    loadExternalPassage({
      ref: refLabel,
      rawText,
      bookName,
      testament: bookInfo && bookInfo.num <= 39 ? 'AT' : 'NT',
      abbrev: (bookInfo && bookInfo.abbrev) || '',
      chapter: ch,
      vStart: s,
      vEnd: e,
      version: ver,
      instructorRefText: instructorTxt,
      autoStartPass1: true
    });
    return true;
  }

  async function pullFromTopPassageBar(useHeuristicDraft) {
    const bookSel = document.getElementById('bibleBook');
    const verSel = document.getElementById('phrasingBibleVersion');
    const chInp = document.getElementById('bibleChapter');
    const vsInp = document.getElementById('bibleVerseStart');
    const veInp = document.getElementById('bibleVerseEnd');
    if (!bookSel || !chInp) return;

    const parts = bookSel.value.split('|');
    const bookName = parts[0];
    const testament = parts[1] || 'NT';
    const abbrev = parts[2] || '';
    const verKey = verSel ? verSel.value : 'LBLA';
    const ch = parseInt(chInp.value, 10) || 1;
    const vs = parseInt(vsInp ? vsInp.value : '1', 10) || 1;
    const ve = Math.max(vs, parseInt(veInp ? veInp.value : String(vs), 10) || vs);

    let versesArr = [];
    if (window.ExegesisBibleStore && typeof window.ExegesisBibleStore.getVersesForPassage === 'function') {
      versesArr = await window.ExegesisBibleStore.getVersesForPassage(verKey, bookName, ch, vs, ve);
    }
    if (!versesArr || !versesArr.length) {
      const topBtn = document.getElementById('btnLoadPassageText');
      if (topBtn) topBtn.click();
      return;
    }

    const rawText = versesArr.map(v => `${v.verse} ${String(v.text || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()}`).join('\n');
    const rangeLbl = vs === ve ? `${vs}` : `${vs}–${ve}`;
    loadExternalPassage({
      ref: `${bookName} ${ch}:${rangeLbl} (${verKey})`,
      rawText,
      bookName,
      testament,
      abbrev,
      chapter: ch,
      vStart: vs,
      vEnd: ve,
      version: verKey,
      useHeuristicDraft: !!useHeuristicDraft,
      autoStartPass1: true
    });
  }

  function loadExternalPassage(opts) {
    if (!opts || !opts.rawText) return;
    pushUndo();
    state.passageRef = opts.ref || 'Pasaje Bíblico';
    state.rawText = String(opts.rawText).trim();
    state.instructorRefText = opts.instructorRefText || '';
    if (opts.bookName) {
      state.bibleMeta = {
        bookName: opts.bookName,
        testament: opts.testament || 'NT',
        abbrev: opts.abbrev || '',
        chapter: opts.chapter || 1,
        vStart: opts.vStart || 1,
        vEnd: opts.vEnd || opts.vStart || 1,
        version: opts.version || 'LBLA'
      };
      try {
        localStorage.setItem('activeBibleRef', JSON.stringify({
          bookName: state.bibleMeta.bookName,
          testament: state.bibleMeta.testament,
          abbrev: state.bibleMeta.abbrev,
          chapter: state.bibleMeta.chapter,
          verseStart: state.bibleMeta.vStart,
          verseEnd: state.bibleMeta.vEnd,
          version: state.bibleMeta.version
        }));
        if (typeof window.updatePassageBadge === 'function') window.updatePassageBadge();
      } catch (e) {}
    }
    state.verses = Engine.parseVerses(state.rawText);
    state.lines = opts.useHeuristicDraft
      ? Engine.autoDraftOffline(state.verses)
      : state.verses.map((v, i) => Engine.makeLine('v_' + (i + 1), v.verse, v.text));
    state.lines.forEach(ensureWordMarks);
    if (window.EBICrossContext && typeof window.EBICrossContext.syncMorphologyToPhrasingLines === 'function') {
      const syncRes = window.EBICrossContext.syncMorphologyToPhrasingLines(state.lines, state.passageRef, state.rawText);
      if (syncRes && syncRes.active && (syncRes.syncedColors > 0 || syncRes.syncedNotes > 0)) {
        lastAutoNotice = {
          tone: 'ok',
          text: `🔗 Conectado con 1. Morfología: ${syncRes.syncedColors} etiqueta(s) cromáticas y ${syncRes.syncedNotes} nota(s) heredadas en memoria (activa «🎨 Morfología» en Vista para verlas sobre las palabras).`
        };
      }
    }
    state.savor = { mainIdea: '', head: '', heart: '', hands: '' };
    state.walkthroughNotes = null;
    state.feedback = null;
    state.currentPass = opts.autoStartPass1 === false ? 0 : (state.currentPass === 6 ? 6 : 1);
    state.activeVerse = (state.pacing === 'verse' && state.verses.length > 1 && state.currentPass <= 4) ? state.verses[0].verse : 'all';
    state.selectedLineId = state.lines[0] ? state.lines[0].id : null;
    bibleCompareCache = { key: '', rows: [], loading: false };
    saveStorage();
    render();
    warmInterlinearInBackground();
  }

  async function loadParallelLocalVersionsForVerse(verseNum) {
    if (!window.ExegesisBibleStore || !state.bibleMeta || !state.bibleMeta.bookName) return;
    const vNum = parseInt(String(verseNum || '').replace(/\D+/g, ''), 10) || state.bibleMeta.vStart || 1;
    const cacheKey = `${state.bibleMeta.bookName}|${state.bibleMeta.chapter}|${vNum}`;
    if (bibleCompareCache.key === cacheKey || bibleCompareCache.loading) return;

    bibleCompareCache = { key: cacheKey, rows: [], loading: true };
    const versionsToCompare = ['LBLA', 'RVR1960', 'NBLA', 'NVI', 'NTV'];
    const out = [];
    for (const ver of versionsToCompare) {
      try {
        const res = await window.ExegesisBibleStore.getVersesForPassage(ver, state.bibleMeta.bookName, state.bibleMeta.chapter, vNum, vNum);
        if (res && res.length && res[0].text) {
          out.push({ ver, text: String(res[0].text).replace(/<[^>]*>/g, '').trim() });
        }
      } catch (e) {}
    }
    bibleCompareCache = { key: cacheKey, rows: out, loading: false };
    if (state.rightTab === 'grammar') render();
  }

  function loadCourseAssignment(lessonId) {
    const list = K.getCourseAssignments();
    const item = list.find(a => a.lessonId === Number(lessonId));
    if (!item) return;
    const map2Ts = {
      1: [1, 1, 4], 2: [1, 5, 8], 3: [1, 9, 12], 4: [2, 1, 4], 5: [2, 5, 8],
      6: [2, 9, 12], 7: [2, 13, 17], 8: [3, 1, 5], 9: [3, 6, 13], 10: [3, 14, 18]
    };
    const c = map2Ts[lessonId] || [1, 1, 4];
    pushUndo();
    state.passageRef = item.ref + ' (ESV — Lección ' + lessonId + ')';
    state.bibleMeta = { bookName: '2 Tesalonicenses', testament: 'NT', abbrev: '2Ts', chapter: c[0], vStart: c[1], vEnd: c[2], version: 'ESV' };
    state.rawText = item.rawText;
    state.instructorRefText = item.instructorText || '';
    state.verses = Engine.parseVerses(item.rawText);
    state.lines = state.verses.map((v, i) => Engine.makeLine('v_' + (i + 1), v.verse, v.text));
    state.lines.forEach(ensureWordMarks);
    state.savor = { mainIdea: '', head: '', heart: '', hands: '' };
    state.walkthroughNotes = null;
    state.feedback = null;
    state.currentPass = 1;
    state.activeVerse = state.pacing === 'verse' && state.verses.length > 1 ? state.verses[0].verse : 'all';
    state.selectedLineId = state.lines[0] ? state.lines[0].id : null;
    bibleCompareCache = { key: '', rows: [], loading: false };
    saveStorage();
    render();
  }

  function loadPreset(presetId, withWorkedSolution) {
    const sample = K.SAMPLE_PASSAGES.find(p => p.id === presetId);
    if (sample) {
      pushUndo();
      state.passageRef = sample.ref;
      state.rawText = sample.rawText;
      state.instructorRefText = '';
      const metaGuess = {
        jn316_es: { bookName: 'Juan', testament: 'NT', abbrev: 'Jn', chapter: 3, vStart: 16, vEnd: 16, version: 'RVR1960' },
        '2ti27_es': { bookName: '2 Timoteo', testament: 'NT', abbrev: '2Ti', chapter: 2, vStart: 7, vEnd: 7, version: 'LBLA' },
        '2ts1_es': { bookName: '2 Tesalonicenses', testament: 'NT', abbrev: '2Ts', chapter: 1, vStart: 1, vEnd: 4, version: 'RVR1960' },
        ef2810_es: { bookName: 'Efesios', testament: 'NT', abbrev: 'Ef', chapter: 2, vStart: 8, vEnd: 10, version: 'RVR1960' },
        ro828_es: { bookName: 'Romanos', testament: 'NT', abbrev: 'Ro', chapter: 8, vStart: 28, vEnd: 30, version: 'RVR1960' },
        sal1_es: { bookName: 'Salmos', testament: 'AT', abbrev: 'Sal', chapter: 1, vStart: 1, vEnd: 3, version: 'RVR1960' }
      };
      if (metaGuess[presetId]) state.bibleMeta = metaGuess[presetId];
      state.verses = Engine.parseVerses(sample.rawText);
      if (withWorkedSolution && sample.workedSolution) {
        state.lines = JSON.parse(JSON.stringify(sample.workedSolution.lines));
        state.savor = JSON.parse(JSON.stringify(sample.workedSolution.savor));
        state.walkthroughNotes = {
          pass1: 'Cada frase conserva el orden exacto de palabras, extrae incrustadas con «…» cuando interrumpen sujeto–verbo y recibe uno de los 9 tipos.',
          pass2: 'Las proposiciones principales quedan en el margen izquierdo (nivel 0), mientras subordinadas, relativas y genitivas se sangran a la derecha de su ancla.',
          pass3: 'Flechas curvas conectadas: 🟦 Azul para Genitivas, 🟩 Verde para Relativas y 🟨 Amarilla para las demás subordinadas.',
          pass4a: 'Se etiquetan las relaciones subordinadas según las 3 familias (L4) y la compatibilidad por tipo de frase (L7–L9).',
          pass4b: 'Las frases genitivas reciben su etiqueta precisa entre los 19 Genitivos (L5) con prueba diagnóstica.',
          pass5: 'Los puntos principales articulan el bosquejo, culminando en Cabeza, Corazón y Manos.'
        };
        state.currentPass = 1;
      } else {
        state.lines = state.verses.map((v, i) => Engine.makeLine('v_' + (i + 1), v.verse, v.text));
        state.savor = { mainIdea: '', head: '', heart: '', hands: '' };
        state.walkthroughNotes = null;
        state.currentPass = 1;
      }
      state.lines.forEach(ensureWordMarks);
      if (window.EBICrossContext && typeof window.EBICrossContext.syncMorphologyToPhrasingLines === 'function') {
        const syncRes = window.EBICrossContext.syncMorphologyToPhrasingLines(state.lines, state.passageRef, state.rawText);
        if (syncRes && syncRes.active && (syncRes.syncedColors > 0 || syncRes.syncedNotes > 0)) {
          lastAutoNotice = {
            tone: 'ok',
            text: `🔗 Conectado con 1. Morfología: ${syncRes.syncedColors} etiqueta(s) cromáticas y ${syncRes.syncedNotes} nota(s) heredadas en memoria (activa «🎨 Morfología» en Vista para verlas sobre las palabras).`
          };
        }
      }
      state.activeVerse = state.pacing === 'verse' && state.verses.length > 1 ? state.verses[0].verse : 'all';
      state.selectedLineId = state.lines[0] ? state.lines[0].id : null;
      state.feedback = null;
      bibleCompareCache = { key: '', rows: [], loading: false };
      saveStorage();
      render();
      warmInterlinearInBackground();
      return;
    }
    const courseItem = K.getCourseAssignments().find(c => c.id === presetId);
    if (courseItem) {
      const useEs = document.getElementById('st-course-lang-es');
      if (useEs && useEs.checked) {
        const map2Ts = {
          1: [1, 1, 4], 2: [1, 5, 8], 3: [1, 9, 12], 4: [2, 1, 4], 5: [2, 5, 8],
          6: [2, 9, 12], 7: [2, 13, 17], 8: [3, 1, 5], 9: [3, 6, 13], 10: [3, 14, 18]
        };
        const c = map2Ts[courseItem.lessonId] || [1, 1, 4];
        const verSel = document.getElementById('phrasingBibleVersion');
        loadFromLocalBible('2 Tesalonicenses', c[0], c[1], c[2], verSel ? verSel.value : 'LBLA', courseItem.lessonId);
      } else {
        loadCourseAssignment(courseItem.lessonId);
      }
    }
  }

  function startFromCustomText(useHeuristicDraft, openAllInOne) {
    const refInput = document.getElementById('st-ref-input');
    const txtInput = document.getElementById('st-raw-input');
    const raw = txtInput ? txtInput.value.trim() : state.rawText.trim();
    if (!raw) {
      alert('Por favor carga un pasaje desde las 9 Biblias locales arriba o pega los versículos.');
      return;
    }
    pushUndo();
    state.passageRef = (refInput && refInput.value.trim()) ? refInput.value.trim() : 'Pasaje de Estudio';
    state.rawText = raw;
    state.instructorRefText = '';
    state.verses = Engine.parseVerses(raw);
    state.lines = useHeuristicDraft
      ? Engine.autoDraftOffline(state.verses)
      : state.verses.map((v, i) => Engine.makeLine('v_' + (i + 1), v.verse, v.text));
    state.lines.forEach(ensureWordMarks);
    if (window.EBICrossContext && typeof window.EBICrossContext.syncMorphologyToPhrasingLines === 'function') {
      const syncRes = window.EBICrossContext.syncMorphologyToPhrasingLines(state.lines, state.passageRef, state.rawText);
      if (syncRes && syncRes.active && (syncRes.syncedColors > 0 || syncRes.syncedNotes > 0)) {
        lastAutoNotice = {
          tone: 'ok',
          text: `🔗 Conectado con 1. Morfología: ${syncRes.syncedColors} etiqueta(s) cromáticas y ${syncRes.syncedNotes} nota(s) heredadas en memoria (activa «🎨 Morfología» en Vista para verlas sobre las palabras).`
        };
      }
    }
    state.savor = { mainIdea: '', head: '', heart: '', hands: '' };
    state.walkthroughNotes = null;
    state.feedback = null;
    state.currentPass = openAllInOne ? 6 : 1;
    state.activeVerse = (!openAllInOne && state.pacing === 'verse' && state.verses.length > 1) ? state.verses[0].verse : 'all';
    state.selectedLineId = state.lines[0] ? state.lines[0].id : null;
    saveStorage();
    render();
    warmInterlinearInBackground();
  }

  // ==========================================================================
  // OPERACIONES DE FRASEO CON PRESERVACIÓN EXACTA DE COLORES Y NOTAS POR PALABRA
  // ==========================================================================
  function splitLineAtWord(lineId, wordIndex) {
    const idx = state.lines.findIndex(l => l.id === lineId);
    if (idx < 0) return;
    const ln = state.lines[idx];
    const words = ln.text.trim().split(/\s+/);
    if (wordIndex <= 0 || wordIndex >= words.length) return;
    pushUndo();

    const oldMarks = ensureWordMarks(ln);
    const leftMarks = {};
    const rightMarks = {};
    Object.keys(oldMarks).forEach(k => {
      const wi = parseInt(k, 10);
      if (wi < wordIndex) leftMarks[wi] = oldMarks[k];
      else rightMarks[wi - wordIndex] = oldMarks[k];
    });

    ln.text = words.slice(0, wordIndex).join(' ');
    ln.wordMarks = leftMarks;

    const newLn = Engine.makeLine(uid(), ln.verse, words.slice(wordIndex).join(' '));
    newLn.indent = ln.indent || 0;
    newLn.wordMarks = rightMarks;

    state.lines.splice(idx + 1, 0, newLn);
    state.selectedLineId = newLn.id;
    extractState = null;
    saveStorage();
    render();
  }

  function mergeWithPrev(lineId) {
    const idx = state.lines.findIndex(l => l.id === lineId);
    if (idx <= 0) return;
    pushUndo();
    const cur = state.lines[idx];
    const prev = state.lines[idx - 1];
    const prevWords = prev.text.trim().split(/\s+/).filter(Boolean);
    const curWords = cur.text.trim().split(/\s+/).filter(Boolean);
    const prevMarks = ensureWordMarks(prev);
    const curMarks = ensureWordMarks(cur);

    if (cur.isExtracted && prevWords.includes('…')) {
      const ellIdx = prevWords.indexOf('…');
      const mergedMarks = {};
      Object.keys(prevMarks).forEach(k => {
        const wi = parseInt(k, 10);
        if (wi < ellIdx) mergedMarks[wi] = prevMarks[k];
        else if (wi > ellIdx) mergedMarks[wi - 1 + curWords.length] = prevMarks[k];
      });
      Object.keys(curMarks).forEach(k => {
        mergedMarks[ellIdx + parseInt(k, 10)] = curMarks[k];
      });
      prevWords.splice(ellIdx, 1, ...curWords);
      prev.text = prevWords.join(' ');
      prev.wordMarks = mergedMarks;
    } else {
      const offset = prevWords.length;
      Object.keys(curMarks).forEach(k => {
        prevMarks[offset + parseInt(k, 10)] = curMarks[k];
      });
      prev.text = prevWords.concat(curWords).join(' ');
    }

    state.lines.forEach(l => {
      if (l.anchorId === cur.id) l.anchorId = prev.id;
    });
    state.lines.splice(idx, 1);
    state.selectedLineId = prev.id;
    saveStorage();
    render();
  }

  function addBlankOrSplitLineAfter(lineId) {
    const idx = state.lines.findIndex(l => l.id === lineId);
    pushUndo();
    const refLn = idx >= 0 ? state.lines[idx] : state.lines[state.lines.length - 1];
    const newLn = Engine.makeLine(uid(), refLn ? refLn.verse : '1', 'Nueva frase…');
    newLn.indent = refLn ? (refLn.indent || 0) : 0;
    newLn.wordMarks = {};
    if (idx >= 0) state.lines.splice(idx + 1, 0, newLn);
    else state.lines.push(newLn);
    state.selectedLineId = newLn.id;
    editingTextLineId = newLn.id;
    saveStorage();
    render();
  }

  function saveInlineLineText(lineId, newText) {
    const ln = state.lines.find(l => l.id === lineId);
    editingTextLineId = null;
    if (!ln) { render(); return; }
    const clean = String(newText || '').replace(/\s+/g, ' ').trim();
    if (!clean) { render(); return; }
    if (clean !== ln.text) {
      pushUndo();
      ln.text = clean;
      saveStorage();
    }
    render();
  }

  function toggleExtractMode(lineId) {
    extractState = (extractState && extractState.lineId === lineId) ? null : { lineId, startIdx: null, endIdx: null };
    render();
  }

  function clickExtractWord(lineId, wIdx) {
    if (!extractState || extractState.lineId !== lineId) return;
    if (extractState.startIdx === null) {
      extractState.startIdx = wIdx;
      extractState.endIdx = wIdx;
    } else {
      extractState.endIdx = wIdx;
    }
    render();
  }

  function confirmExtract() {
    if (!extractState || extractState.startIdx === null) return;
    const idx = state.lines.findIndex(l => l.id === extractState.lineId);
    if (idx < 0) return;
    const ln = state.lines[idx];
    const words = ln.text.trim().split(/\s+/);
    const s = Math.min(extractState.startIdx, extractState.endIdx);
    const e = Math.max(extractState.startIdx, extractState.endIdx);
    if (s === 0 && e === words.length - 1) {
      alert('Selecciona solo las palabras incrustadas intermedias, dejando al menos parte de la frase madre.');
      return;
    }
    pushUndo();
    const oldMarks = ensureWordMarks(ln);
    const parentMarks = {};
    const extMarks = {};
    Object.keys(oldMarks).forEach(k => {
      const wi = parseInt(k, 10);
      if (wi < s) parentMarks[wi] = oldMarks[k];
      else if (wi >= s && wi <= e) extMarks[wi - s] = oldMarks[k];
      else parentMarks[wi - (e - s)] = oldMarks[k];
    });

    const extractedText = words.slice(s, e + 1).join(' ');
    const remaining = words.slice(0, s).concat(['…'], words.slice(e + 1)).join(' ');
    ln.text = remaining;
    ln.wordMarks = parentMarks;

    const extLn = Engine.makeLine(uid(), ln.verse, extractedText);
    extLn.isExtracted = true;
    extLn.indent = Math.min(7, (ln.indent || 0) + 1);
    extLn.anchorId = ln.id;
    extLn.wordMarks = extMarks;
    const hint = Engine.detectPhraseHint(extractedText, ln);
    extLn.type = hint.suggestedType || '';
    state.lines.splice(idx + 1, 0, extLn);
    state.selectedLineId = extLn.id;
    extractState = null;
    saveStorage();
    render();
  }

  function setLineField(lineId, field, value) {
    const ln = state.lines.find(l => l.id === lineId);
    if (!ln) return;
    pushUndo();
    ln[field] = value;
    if (field === 'type') {
      if (value === 'Genitive') ln.rel = '';
      else ln.genRel = '';
      if (value === 'Appositional' && !ln.rel) ln.rel = 'Explanation';
      if (value === 'Substantival' && !ln.rel) ln.rel = 'Content';
    }
    state.selectedLineId = lineId;
    saveStorage();
    render();
  }

  function changeIndent(lineId, delta) {
    const ln = state.lines.find(l => l.id === lineId);
    if (!ln) return;
    pushUndo();
    ln.indent = Math.max(0, Math.min(7, (ln.indent || 0) + delta));
    if (ln.indent === 0) {
      ln.anchorId = null;
      ln.isList = false;
    } else if (!ln.anchorId && !ln.isList) {
      const myIdx = state.lines.indexOf(ln);
      for (let j = myIdx - 1; j >= 0; j--) {
        if ((state.lines[j].indent || 0) < ln.indent) {
          ln.anchorId = state.lines[j].id;
          break;
        }
      }
    }
    state.selectedLineId = lineId;
    saveStorage();
    render();
  }

  function toggleListMember(lineId) {
    const ln = state.lines.find(l => l.id === lineId);
    if (!ln) return;
    pushUndo();
    ln.isList = !ln.isList;
    if (ln.isList) ln.anchorId = null;
    saveStorage();
    render();
  }

  function startPickAnchor(lineId) {
    groupArrowMode = null;
    pickingTargetWordForId = null;
    pickingAnchorForId = (pickingAnchorForId === lineId) ? null : lineId;
    render();
  }

  function selectAnchorTarget(anchorId) {
    if (!pickingAnchorForId || pickingAnchorForId === anchorId) return;
    const src = state.lines.find(l => l.id === pickingAnchorForId);
    if (!src) return;
    pushUndo();
    src.anchorId = anchorId;
    src.isList = false;
    src.arrowGroupId = '';
    const finishedId = pickingAnchorForId;
    pickingAnchorForId = null;
    if (src.type === 'Genitive' || src.type === 'Relative') {
      pickingTargetWordForId = finishedId;
    }
    saveStorage();
    render();
  }

  function startGroupArrow() {
    pickingAnchorForId = null;
    pickingTargetWordForId = null;
    groupArrowMode = null;
    extractState = null;
    groupArrowMode = groupArrowMode ? null : { stage: 'select', ids: [] };
    render();
  }

  function toggleGroupArrowLine(lineId) {
    if (!groupArrowMode || groupArrowMode.stage !== 'select') return;
    const idx = groupArrowMode.ids.indexOf(lineId);
    if (idx >= 0) groupArrowMode.ids.splice(idx, 1);
    else groupArrowMode.ids.push(lineId);
    render();
  }

  function proceedGroupArrowAnchor() {
    if (!groupArrowMode || groupArrowMode.ids.length < 2) return;
    groupArrowMode.stage = 'anchor';
    render();
  }

  function confirmGroupArrowAnchor(anchorId) {
    if (!groupArrowMode || !groupArrowMode.ids.length) return;
    if (groupArrowMode.ids.includes(anchorId)) return;
    pushUndo();
    const grpId = 'grp_' + Math.random().toString(36).slice(2, 8);
    groupArrowMode.ids.forEach(id => {
      const ln = state.lines.find(l => l.id === id);
      if (ln) {
        ln.anchorId = anchorId;
        ln.isList = false;
        ln.arrowGroupId = grpId;
      }
    });
    groupArrowMode = null;
    saveStorage();
    render();
  }

  function cancelGroupArrow() {
    groupArrowMode = null;
    render();
  }

  function selectTargetWord(wordClean) {
    if (!pickingTargetWordForId) return;
    const src = state.lines.find(l => l.id === pickingTargetWordForId);
    if (src) {
      pushUndo();
      src.targetWord = wordClean;
    }
    pickingTargetWordForId = null;
    saveStorage();
    render();
  }

  function clearAnchor(lineId) {
    const ln = state.lines.find(l => l.id === lineId);
    if (!ln) return;
    pushUndo();
    ln.anchorId = null;
    ln.targetWord = '';
    ln.arrowGroupId = '';
    saveStorage();
    render();
  }

  function getBranchIndexSuffix(ln) {
    if (!ln || !ln.anchorId || !ln.rel) return '';
    const relObj = K.getRelationship(ln.rel);
    if (relObj && relObj.isCoordinate) return '';
    const siblings = state.lines.filter(x => x.anchorId === ln.anchorId && x.rel === ln.rel && !x.isList);
    if (siblings.length < 2) return '';
    const pos = siblings.indexOf(ln);
    return pos >= 0 ? ` #${pos + 1}` : '';
  }

  // ==========================================================================
  // MOTOR MORFOSINTÁCTICO OFFLINE (MODO A): DIAGNÓSTICO, AUTO-DIVISIÓN Y AUTO-COLOR
  // ==========================================================================
  function getLineCtxOpts(ln) {
    const bm = state.bibleMeta || {};
    let bookName = bm.bookName || '';
    let chapter = Number(bm.chapter || 0);
    if ((!bookName || !chapter) && state.passageRef) {
      const m = String(state.passageRef).match(/^([1-3]?\s*[A-Za-zÁÉÍÓÚáéíóúÑñ\.]+(?:\s+[A-Za-zÁÉÍÓÚáéíóúÑñ\.]+)?)\s+(\d+)/);
      if (m) {
        bookName = bookName || m[1].trim();
        chapter = chapter || (parseInt(m[2], 10) || 1);
      }
    }
    const verse = ln ? ln.verse : (state.verses && state.verses[0] ? state.verses[0].verse : '1');
    return (bookName && chapter) ? { bookName, chapter, verse } : null;
  }

  async function prepareHybridInterlinearIfReady() {
    if (window.EBILinguisticsHybrid && typeof window.EBILinguisticsHybrid.preparePassage === 'function' && state.verses && state.verses.length) {
      try {
        return await window.EBILinguisticsHybrid.preparePassage(state.verses, state.bibleMeta, state.passageRef);
      } catch (e) {}
    }
    return null;
  }

  function warmInterlinearInBackground() {
    prepareHybridInterlinearIfReady().then(info => {
      if (info && info.used) render();
    }).catch(() => {});
  }

  function getDeepDiagnosis(ln) {
    if (!ln) return null;
    const i = state.lines.indexOf(ln);
    const prev = i > 0 ? state.lines[i - 1] : null;
    const next = i >= 0 && i + 1 < state.lines.length ? state.lines[i + 1] : null;
    const ctxOpts = getLineCtxOpts(ln);
    let base = null;
    if (window.ExegesisLinguistics && typeof window.ExegesisLinguistics.analyzeLineDeepOffline === 'function') {
      try { base = window.ExegesisLinguistics.analyzeLineDeepOffline(ln, prev, next); } catch (e) {}
    }
    if (Engine && typeof Engine.detectPhraseHint === 'function') {
      const enriched = Engine.detectPhraseHint(ln.text, prev, next, ln, ctxOpts);
      if (base && enriched) return Object.assign({}, base, enriched);
      return enriched || base;
    }
    return base;
  }

  function applyOfflineSuggestion(lineId) {
    const ln = state.lines.find(l => l.id === lineId);
    const d = getDeepDiagnosis(ln);
    if (!ln || !d) return;
    pushUndo();
    ln.type = d.suggestedType || ln.type;
    if (ln.type === 'Genitive') {
      ln.rel = '';
      if (d.suggestedGen && !ln.genRel) ln.genRel = d.suggestedGen;
    } else {
      ln.genRel = '';
      if (d.suggestedRel && !ln.rel && ln.type !== 'Relative') ln.rel = d.suggestedRel;
    }
    state.selectedLineId = lineId;
    saveStorage();
    render();
  }

  function applyOfflineSplitPlan(lineId) {
    const idx = state.lines.findIndex(l => l.id === lineId);
    if (idx < 0) return;
    const ln = state.lines[idx];
    const d = getDeepDiagnosis(ln);
    if (!d || !d.splitPlan || !d.splitPlan.cuts || !d.splitPlan.cuts.length) return;
    pushUndo();
    const words = ln.text.trim().split(/\s+/).filter(Boolean);
    // Recalcular índices sobre el texto original (por si la línea inicia con «…» o viñetas)
    const leadSkip = words.findIndex(w => !/^[•\-–—…]+$/.test(w));
    const cuts = d.splitPlan.cuts.map(c => c + Math.max(0, leadSkip)).filter(c => c > 0 && c < words.length).sort((a, b) => a - b);
    if (!cuts.length) return;
    const oldMarks = ensureWordMarks(ln);
    const bounds = [0].concat(cuts, [words.length]);
    const newLines = [];
    for (let b = 0; b < bounds.length - 1; b++) {
      const s = bounds[b], e = bounds[b + 1];
      const marks = {};
      Object.keys(oldMarks).forEach(k => {
        const wi = parseInt(k, 10);
        if (wi >= s && wi < e) marks[wi - s] = oldMarks[k];
      });
      if (b === 0) {
        ln.text = words.slice(s, e).join(' ');
        ln.wordMarks = marks;
        newLines.push(ln);
      } else {
        const nl = Engine.makeLine(uid(), ln.verse, words.slice(s, e).join(' '));
        nl.indent = ln.indent || 0;
        nl.wordMarks = marks;
        newLines.push(nl);
      }
    }
    state.lines.splice(idx, 1, ...newLines);
    // Clasificar cada segmento resultante con el motor profundo
    newLines.forEach(nl => {
      const dd = getDeepDiagnosis(nl);
      if (dd && dd.suggestedType) {
        nl.type = dd.suggestedType;
        if (nl.type === 'Genitive') nl.genRel = nl.genRel || dd.suggestedGen || '';
        else if (dd.suggestedRel && nl.type !== 'Relative') nl.rel = nl.rel || dd.suggestedRel;
      }
    });
    state.selectedLineId = ln.id;
    saveStorage();
    render();
  }

  function mergeGoldenRule(lineId) {
    const idx = state.lines.findIndex(l => l.id === lineId);
    if (idx < 0 || idx + 1 >= state.lines.length) return;
    mergeWithPrev(state.lines[idx + 1].id);
  }

  function assignTypeToSelectedLine(typeId) {
    const visibleNonCtx = getVisibleLines().filter(x => !x.isContext).map(x => x.line);
    const sel = state.lines.find(l => l.id === state.selectedLineId) || visibleNonCtx[0] || null;
    if (!sel) {
      lastAutoNotice = { tone: 'warn', text: 'Haz clic primero en una línea de frase para asignarle su Tipo de Frase.' };
      render();
      return;
    }
    lastAutoNotice = null;
    setLineField(sel.id, 'type', typeId || '');
  }

  function classifySingleLineType(ln) {
    const d = getDeepDiagnosis(ln);
    const i = state.lines.indexOf(ln);
    const prev = i > 0 ? state.lines[i - 1] : null;
    const next = i >= 0 && i + 1 < state.lines.length ? state.lines[i + 1] : null;
    const hint = d || (Engine && typeof Engine.detectPhraseHint === 'function' ? Engine.detectPhraseHint(ln.text, prev, next, ln, getLineCtxOpts(ln)) : null);
    const nextType = (hint && hint.suggestedType) || 'Unmarked';
    ln.type = nextType;
    if (nextType === 'Genitive') {
      ln.rel = '';
      if (hint && hint.suggestedGen && !ln.genRel) ln.genRel = hint.suggestedGen;
    } else {
      ln.genRel = '';
      if (nextType === 'Relative') ln.rel = '';
    }
    return { type: nextType, usedInterlinear: Boolean(hint && hint.interlinearInsight) };
  }

  async function autoIdentifyPhraseTypes() {
    const targets = getVisibleLines().filter(x => !x.isContext).map(x => x.line);
    if (!targets.length) return 0;
    const prepInfo = await prepareHybridInterlinearIfReady();
    pushUndo();
    const counts = {};
    let inlCount = 0;
    targets.forEach(ln => {
      const res = classifySingleLineType(ln);
      if (res.usedInterlinear) inlCount++;
      const pt = K.getPhraseType(res.type);
      const label = pt ? (pt.short || pt.es) : res.type;
      counts[label] = (counts[label] || 0) + 1;
    });
    const summary = Object.entries(counts).map(([k, v]) => `${k}: ${v}`).join(' · ');
    const inlTag = inlCount > 0 ? ` · 🏛️ ${inlCount} con Interlineal${prepInfo && prepInfo.bibleShort ? ` (${prepInfo.bibleShort})` : ''}` : '';
    lastAutoNotice = {
      tone: 'ok',
      text: `🪄 Tipos de Frases identificados en ${targets.length} línea${targets.length === 1 ? '' : 's'} (respetando tus divisiones actuales${inlTag}) — ${summary}.`
    };
    saveStorage();
    render();
    return targets.length;
  }

  async function autoSplitAndIdentifyAll() {
    const initialTargets = getVisibleLines().filter(x => !x.isContext).map(x => x.line);
    if (!initialTargets.length) return { splitsMade: 0, totalClassified: 0 };
    const prepInfo = await prepareHybridInterlinearIfReady();
    pushUndo();
    let splitsMade = 0;
    const targetIds = new Set(initialTargets.map(l => l.id));

    for (let idx = 0; idx < state.lines.length; idx++) {
      const ln = state.lines[idx];
      if (!targetIds.has(ln.id)) continue;
      const d = getDeepDiagnosis(ln);
      const words = (ln.text || '').trim().split(/\s+/).filter(Boolean);
      const leadSkip = words.findIndex(w => !/^[•\-–—…]+$/.test(w));

      let rawCuts = (d && d.splitPlan && Array.isArray(d.splitPlan.cuts) && d.splitPlan.cuts.length)
        ? d.splitPlan.cuts.map(c => c + Math.max(0, leadSkip))
        : [];
      // Si el motor heurístico no dividió pero la interlineal detectó participios/relativos/conjunciones claras
      if (!rawCuts.length && d && d.interlinearInsight && Array.isArray(d.interlinearInsight.splitCuts) && d.interlinearInsight.splitCuts.length && words.length >= 6) {
        rawCuts = d.interlinearInsight.splitCuts.slice();
      }
      const cuts = Array.from(new Set(rawCuts))
        .filter(c => c > 1 && c < words.length)
        .sort((a, b) => a - b);
      if (!cuts.length) continue;

      const oldMarks = ensureWordMarks(ln);
      const bounds = [0].concat(cuts, [words.length]);
      const newLines = [];
      for (let b = 0; b < bounds.length - 1; b++) {
        const s = bounds[b], e = bounds[b + 1];
        const marks = {};
        Object.keys(oldMarks).forEach(k => {
          const wi = parseInt(k, 10);
          if (wi >= s && wi < e) marks[wi - s] = oldMarks[k];
        });
        if (b === 0) {
          ln.text = words.slice(s, e).join(' ');
          ln.wordMarks = marks;
          newLines.push(ln);
        } else {
          const nl = Engine.makeLine(uid(), ln.verse, words.slice(s, e).join(' '));
          nl.indent = ln.indent || 0;
          nl.wordMarks = marks;
          newLines.push(nl);
        }
      }
      state.lines.splice(idx, 1, ...newLines);
      splitsMade += (newLines.length - 1);
      idx += (newLines.length - 1);
    }

    const finalTargets = getVisibleLines().filter(x => !x.isContext).map(x => x.line);
    let inlCount = 0;
    finalTargets.forEach(ln => {
      const res = classifySingleLineType(ln);
      if (res.usedInterlinear) inlCount++;
    });
    if (finalTargets[0] && !state.lines.some(l => l.id === state.selectedLineId)) {
      state.selectedLineId = finalTargets[0].id;
    }

    const inlTag = inlCount > 0 ? ` (🏛️ ${inlCount} con Interlineal${prepInfo && prepInfo.bibleShort ? ` ${prepInfo.bibleShort}` : ''})` : '';
    lastAutoNotice = {
      tone: 'ok',
      text: splitsMade > 0
        ? `✂ Se realizaron ${splitsMade} división(es) sintáctica(s) y se clasificaron ${finalTargets.length} frases según los 9 Tipos DIALS${inlTag}.`
        : `🪄 Las frases ya estaban divididas en unidades mínimas; se clasificaron las ${finalTargets.length} frases según los 9 Tipos DIALS${inlTag}.`
    };
    saveStorage();
    render();
    return { splitsMade, totalClassified: finalTargets.length };
  }

  function clearAllPhraseTypes() {
    const targets = getVisibleLines().filter(x => !x.isContext).map(x => x.line);
    if (!targets.length) return;
    if (!confirm('¿Quitar las etiquetas de Tipo de Frase de las líneas visibles? (Tus divisiones, sangrías y notas se conservarán intactas).')) return;
    pushUndo();
    targets.forEach(ln => { ln.type = ''; });
    lastAutoNotice = null;
    saveStorage();
    render();
  }

  function dismissAutoNotice() {
    lastAutoNotice = null;
    render();
  }

  function syncFromMorphology(silent) {
    if (!window.EBICrossContext || typeof window.EBICrossContext.syncMorphologyToPhrasingLines !== 'function') return null;
    const res = window.EBICrossContext.syncMorphologyToPhrasingLines(state.lines, state.passageRef, state.rawText);
    if (!res || !res.active) {
      if (!silent) {
        lastAutoNotice = { tone: 'warn', text: 'No hay palabras coloreadas en 1. Morfología para este mismo pasaje todavía.' };
        render();
      }
      return res;
    }
    if (!silent && state.lenses) state.lenses.grammar = true;
    if (!silent) {
      lastAutoNotice = {
        tone: 'ok',
        text: `🎨 Sincronizado con 1. Morfología: ${res.syncedColors} color(es)${res.clearedColors ? ` (${res.clearedColors} borrado(s))` : ''} y ${res.syncedNotes} nota(s) actualizados sin perder tus frases ni flechas.`
      };
    }
    saveStorage();
    render();
    return res;
  }

  async function autoColorLines(scope, overwrite) {
    if (!window.ExegesisLinguistics) {
      alert('El motor morfológico offline no está cargado.');
      return;
    }
    const pal = getPalette();
    const byId = {};
    pal.forEach(c => { byId[c.id] = c; });
    let targets;
    if (scope === 'line') {
      const sel = state.lines.find(l => l.id === state.selectedLineId);
      targets = sel ? [sel] : [];
    } else if (state.activeVerse && state.activeVerse !== 'all' && state.currentPass >= 1 && state.currentPass <= 4) {
      targets = state.lines.filter(l => l.verse === state.activeVerse);
    } else {
      targets = state.lines.slice();
    }
    if (!targets.length) return;
    await prepareHybridInterlinearIfReady();
    pushUndo();
    let painted = 0;
    targets.forEach(ln => {
      const toks = window.ExegesisLinguistics.analyzeTokensOffline(ln.text, getLineCtxOpts(ln));
      const wm = ensureWordMarks(ln);
      toks.forEach((t, i) => {
        if (!t || !t.catId || !byId[t.catId]) return;
        const cur = wm[i] || {};
        if (cur.color && !overwrite) return;
        wm[i] = Object.assign({}, cur, { color: byId[t.catId].hex, catId: t.catId, autoDetail: t.detail || '' });
        painted++;
      });
    });
    if (state.lenses) state.lenses.grammar = true;
    saveStorage();
    render();
    return painted;
  }

  // ==========================================================================
  // 9 PINCELES DE COLORES GRAMATICALES + LENTES + MENÚ CLIC DERECHO + NOTAS
  // ==========================================================================
  function selectBrush(brushId) {
    if (!brushId) {
      activeBrush = null;
    } else if (brushId === 'eraser') {
      activeBrush = (activeBrush === 'eraser') ? null : 'eraser';
    } else {
      const pal = getPalette();
      const found = pal.find(c => c.id === brushId);
      if (found) {
        activeBrush = (activeBrush && activeBrush.id === found.id) ? null : found;
      }
    }
    render();
  }

  function clearAllColorsAndNotes() {
    if (!confirm('¿Quitar todos los colores gramaticales y notas de las palabras del diagrama actual? (La estructura DIALS se conservará intacta).')) return;
    pushUndo();
    state.lines.forEach(ln => { ln.wordMarks = {}; });
    saveStorage();
    render();
  }

  function toggleLens(lensKey, checked) {
    if (!state.lenses) state.lenses = { grammar: true, notes: true, structure: true };
    state.lenses[lensKey] = !!checked;
    saveStorage();
    render();
  }

  function applyWordColor(lineId, wordIdx, brushObjOrEraser) {
    const ln = state.lines.find(l => l.id === lineId);
    if (!ln) return;
    pushUndo();
    const wm = ensureWordMarks(ln);
    const cur = wm[wordIdx] || {};
    if (brushObjOrEraser === 'eraser') {
      delete cur.color;
      delete cur.catId;
      if (!cur.note) delete wm[wordIdx];
      else wm[wordIdx] = cur;
    } else if (brushObjOrEraser && brushObjOrEraser.hex) {
      if (cur.color === brushObjOrEraser.hex) {
        delete cur.color;
        delete cur.catId;
        if (!cur.note) delete wm[wordIdx];
        else wm[wordIdx] = cur;
      } else {
        wm[wordIdx] = Object.assign({}, cur, { color: brushObjOrEraser.hex, catId: brushObjOrEraser.id });
      }
    }
    saveStorage();
    render();
  }

  function onWordClick(ev, lineId, wordIdx) {
    if (!activeBrush) return;
    ev.stopPropagation();
    applyWordColor(lineId, wordIdx, activeBrush);
  }

  function onWordContextMenu(ev, lineId, wordIdx, rawWord) {
    ev.preventDefault();
    ev.stopPropagation();
    const clean = String(rawWord || '').replace(/^[,.;:!?«"“‘'(\[]+|[,.;:!?»"”’')\]]+$/g, '').trim();
    if (!clean || clean === '…') return;
    state.selectedLineId = lineId;
    ctxState = {
      x: Math.min(ev.clientX, window.innerWidth - 275),
      y: Math.min(ev.clientY, window.innerHeight - 250),
      lineId,
      wordIdx,
      cleanWord: clean
    };
    render();
  }

  function closeCtxMenu() {
    if (ctxState) {
      ctxState = null;
      render();
    }
  }

  function openNoteEditorFromCtx() {
    if (!ctxState) return;
    const ln = state.lines.find(l => l.id === ctxState.lineId);
    const wm = ln ? ensureWordMarks(ln) : {};
    const existing = (wm[ctxState.wordIdx] && wm[ctxState.wordIdx].note) || '';
    noteEditorState = {
      lineId: ctxState.lineId,
      wordIdx: ctxState.wordIdx,
      cleanWord: ctxState.cleanWord,
      text: existing
    };
    ctxState = null;
    render();
    setTimeout(() => document.getElementById('st-note-textarea')?.focus(), 30);
  }

  function saveWordNote(deleteIt) {
    if (!noteEditorState) return;
    const ln = state.lines.find(l => l.id === noteEditorState.lineId);
    if (ln) {
      pushUndo();
      const wm = ensureWordMarks(ln);
      const cur = wm[noteEditorState.wordIdx] || {};
      const val = deleteIt ? '' : (document.getElementById('st-note-textarea')?.value || '').trim();
      if (!val) {
        delete cur.note;
        if (!cur.color) delete wm[noteEditorState.wordIdx];
        else wm[noteEditorState.wordIdx] = cur;
      } else {
        wm[noteEditorState.wordIdx] = Object.assign({}, cur, { note: val });
      }
      saveStorage();
    }
    noteEditorState = null;
    render();
  }

  function showHoverNote(ev, noteTxt) {
    if (!noteTxt || (state.lenses && !state.lenses.notes)) return;
    const viewer = document.getElementById('noteViewer');
    if (!viewer) return;
    viewer.textContent = '📝 ' + noteTxt;
    viewer.style.display = 'block';
    const r = ev.currentTarget.getBoundingClientRect();
    viewer.style.top = (r.top + window.scrollY - 34) + 'px';
    viewer.style.left = Math.max(10, r.left + window.scrollX) + 'px';
  }

  function hideHoverNote() {
    const viewer = document.getElementById('noteViewer');
    if (viewer) viewer.style.display = 'none';
  }

  function collectWordNotesForSavor() {
    const out = [];
    (state.lines || []).forEach(ln => {
      const wm = ln.wordMarks || {};
      const words = String(ln.text || '').trim().split(/\s+/);
      Object.entries(wm).forEach(([wIdx, meta]) => {
        const note = meta && String(meta.note || '').trim();
        if (!note) return;
        const w = String(words[Number(wIdx)] || '').replace(/^[,.;:!?«»"“”‘’'(\[]+|[,.;:!?«»"“”‘’')\]}]+$/g, '').trim();
        out.push(`• [v.${ln.verse || '?'}] «${w || ln.text.slice(0, 24)}»: ${note}`);
      });
    });
    return out;
  }

  function sendWordNotesToSavor(targetField) {
    const field = targetField || 'head';
    const notes = collectWordNotesForSavor();
    if (!notes.length) {
      alert('Aún no tienes notas escritas sobre palabras del pasaje (clic derecho sobre cualquier palabra → Nota).');
      return;
    }
    const current = String((state.savor && state.savor[field]) || '');
    const toAdd = notes.filter(line => !current.includes(line));
    if (!toAdd.length) {
      alert('Todas las notas de palabras ya estaban incluidas en este cuadro.');
      return;
    }
    pushUndo();
    if (!state.savor) state.savor = { mainIdea: '', head: '', heart: '', hands: '' };
    state.savor[field] = current.trim() ? `${current.trim()}\n${toAdd.join('\n')}` : toAdd.join('\n');
    saveStorage();
    render();
  }

  function analyzeWordInGrammarTab(word) {
    ctxState = null;
    inlineGrammarQuery = word || '';
    state.rightTab = 'grammar';
    render();
  }

  // ==========================================================================
  // PUENTES A OTROS TALLERES (STRONG, INTERLINEAL, IA 5 ETAPAS)
  // ==========================================================================
  function sendStudyToMainAiAssistant() {
    const out = [`${state.passageRef} — Diagrama de Fraseo DIALS trabajado:`, ''];
    state.lines.forEach(ln => {
      const pad = '    '.repeat(ln.indent || 0);
      const arrow = (ln.indent || 0) === 0 ? '' : (ln.type === 'Genitive' ? '└─▶🟦 ' : (ln.type === 'Relative' ? '└─▶🟩 ' : '└─▶🟨 '));
      const tags = [ln.type];
      if (ln.rel) tags.push(ln.rel);
      if (ln.genRel) tags.push('Gen:' + ln.genRel);
      if (ln.targetWord) tags.push('→"' + ln.targetWord + '"');
      out.push(`${pad}${arrow}(v.${ln.verse}) ${ln.text} [${tags.filter(Boolean).join(' | ')}]`);
    });
    if (state.savor && state.savor.mainIdea) {
      out.push(`\nIdea Central preliminar: ${state.savor.mainIdea}`);
    }
    out.push('\nPor favor revisa exhaustivamente mi Fraseo DIALS (Etapa 2) y ayúdame a verificar o avanzar a la Etapa 3 (Discourse / Arcing).');

    const aiInp = document.getElementById('aiInput');
    if (aiInp) aiInp.value = out.join('\n');

    const aiBtn = Array.from(document.querySelectorAll('.mesaInteractiva-btn')).find(b => (b.getAttribute('onclick') || '').includes('mesa-ai'));
    if (aiBtn && typeof window.openSubTab === 'function') {
      window.openSubTab({ currentTarget: aiBtn }, 'mesa-ai', 'mesaInteractiva');
    }
    if (aiInp) aiInp.focus();
  }

  let lastCtxWordTarget = null;

  function getActiveWordTarget() {
    if (ctxState) {
      const ln = state.lines.find(l => l.id === ctxState.lineId);
      return { lineId: ctxState.lineId, wordIdx: ctxState.wordIdx, verse: ln ? String(ln.verse || '') : '', word: ctxState.cleanWord };
    }
    return lastCtxWordTarget;
  }

  function findWordTarget(verseHint, wordHint) {
    const wLow = String(wordHint || '').replace(/^[,.;:!?«»"“”‘’'(\[]+|[,.;:!?«»"“”‘’')\]}]+$/g, '').toLowerCase().trim();
    if (!wLow || !Array.isArray(state.lines)) return null;
    for (let li = 0; li < state.lines.length; li++) {
      const ln = state.lines[li];
      if (verseHint && String(ln.verse) !== String(verseHint)) continue;
      const words = String(ln.text || '').trim().split(/\s+/).filter(Boolean);
      for (let wi = 0; wi < words.length; wi++) {
        const cw = words[wi].replace(/^[,.;:!?«»"“”‘’'(\[]+|[,.;:!?«»"“”‘’')\]}]+$/g, '');
        if (cw.toLowerCase() === wLow) {
          return { studioId: 'phrasing', lineId: ln.id, wordIdx: wi, verse: String(ln.verse || ''), word: cw };
        }
      }
    }
    return null;
  }

  function appendNoteToWord(lineId, wordIdx, snippetText) {
    const ln = state.lines.find(l => l.id === lineId);
    const addTxt = String(snippetText || '').trim();
    if (!ln || !addTxt) return;
    pushUndo();
    const wm = ensureWordMarks(ln);
    const cur = wm[wordIdx] || {};
    const prev = String(cur.note || '').trim();
    const next = prev ? (prev.includes(addTxt) ? prev : `${prev} | ${addTxt}`) : addTxt;
    wm[wordIdx] = Object.assign({}, cur, { note: next });
    if (state.lenses) state.lenses.notes = true;
    saveStorage();
    render();
  }

  function appendLineToNotebook(line) {
    const cleanLine = String(line || '').trim();
    if (!cleanLine) return;
    if (!state.savor) state.savor = { mainIdea: '', head: '', heart: '', hands: '' };
    const cur = String(state.savor.head || '').trim();
    if (cur.includes(cleanLine)) return;
    pushUndo();
    state.savor.head = cur ? `${cur}
${cleanLine}` : cleanLine;
    saveStorage();
    render();
  }

  function openConcordanceInLexicon(word, lineId) {
    const curWordIdx = ctxState ? ctxState.wordIdx : null;
    ctxState = null;
    const clean = String(word || '').replace(/^[,.;:!?«"“‘'(\[]+|[,.;:!?»"”’')\]]+$/g, '').trim();
    const ln = state.lines.find(l => l.id === (lineId || state.selectedLineId)) || state.lines[0];
    if (ln && curWordIdx != null) {
      lastCtxWordTarget = { lineId: ln.id, wordIdx: curWordIdx, verse: String(ln.verse || ''), word: clean };
    }
    state.rightTab = 'grammar';
    saveStorage();
    render();
    if (window.EBIConcordance) {
      const bm = state.bibleMeta || {};
      window.EBIConcordance.lookupInStudio('phrasing', {
        word: clean,
        lineId: ln ? ln.id : null,
        wordIdx: curWordIdx,
        bookName: bm.bookName || '',
        chapter: bm.chapter || 1,
        verse: ln ? ln.verse : '1',
        testament: bm.testament || 'NT',
        abbrev: bm.abbrev || ''
      });
    }
  }

  function openWordStrong(word) {
    ctxState = null;
    const clean = String(word || '').replace(/^[,.;:!?«"“‘'(\[]+|[,.;:!?»"”’')\]]+$/g, '').trim();
    if (!clean) return;
    const isOT = state.bibleMeta && state.bibleMeta.testament === 'AT';
    const base = isOT
      ? 'https://logosklogos.com/strong_hebrew?search='
      : 'https://logosklogos.com/strongcodes?search=';
    const url = base + encodeURIComponent(clean);
    if (typeof window.openURL === 'function') window.openURL(url);
    else window.open(url, '_blank', 'noopener');
    render();
  }

  function openChapterInterlinear() {
    ctxState = null;
    if (!state.bibleMeta || !state.bibleMeta.abbrev) {
      alert('Carga primero el pasaje desde el selector de Biblias locales para conocer el libro y capítulo del interlineal.');
      return;
    }
    const url = `https://logosklogos.com/interlinears/${state.bibleMeta.testament || 'NT'}/${state.bibleMeta.abbrev}/${state.bibleMeta.chapter || 1}`;
    if (typeof window.openURL === 'function') window.openURL(url);
    else window.open(url, '_blank', 'noopener');
    render();
  }

  // ==========================================================================
  // EXPORTACIÓN ACADÉMICA UNIFICADA (PNG + PDF VERTICAL/HORIZONTAL MULTIPÁGINA)
  // ==========================================================================
  function buildAcademicExportElement() {
    const pal = getPalette();
    const dateStr = new Date().toLocaleDateString('es-CO', { year: 'numeric', month: 'long', day: 'numeric' });
    const notesCollected = [];

    const legendHtml = pal.map(c => `
      <span style="display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:99px;font-size:10.5px;font-weight:700;background:${c.hex}18;color:${c.hex};border:1px solid ${c.hex}55;">
        <span style="width:8px;height:8px;border-radius:50%;background:${c.hex};display:inline-block;"></span>${esc(c.label)}
      </span>
    `).join(' ');

    const rowsHtml = state.lines.map(ln => {
      const wm = ensureWordMarks(ln);
      const words = (ln.text || '').trim().split(/\s+/).filter(Boolean);
      const wordsHtml = words.map((w, wi) => {
        const m = wm[wi];
        let noteSup = '';
        if (m && m.note && (!state.lenses || state.lenses.notes)) {
          notesCollected.push({ num: notesCollected.length + 1, verse: ln.verse, word: w, note: m.note });
          noteSup = `<sup style="color:#b45309;font-weight:800;font-size:9.5px;margin-left:1px;">[${notesCollected.length}]</sup>`;
        }
        if (m && m.color && (!state.lenses || state.lenses.grammar)) {
          const darkTxt = (m.color.toLowerCase() === '#eab308' || m.color.toLowerCase() === '#ffc107');
          return `<span style="background:${m.color};color:${darkTxt ? '#1e293b' : '#ffffff'};padding:1px 5px;border-radius:4px;font-weight:600;">${esc(w)}</span>${noteSup}`;
        }
        return `${esc(w)}${noteSup}`;
      }).join(' ');

      const effIndent = (!state.lenses || state.lenses.structure) ? (ln.indent || 0) : 0;
      const pt = K.getPhraseType(ln.type);
      let arrowBadge = '';
      if ((!state.lenses || state.lenses.structure) && effIndent > 0) {
        if (ln.isList) arrowBadge = `<span style="color:#4f46e5;font-weight:800;margin-right:5px;">☰</span>`;
        else if (ln.type === 'Genitive') arrowBadge = `<span style="color:#2563eb;font-weight:800;margin-right:5px;">└─▶🟦</span>`;
        else if (ln.type === 'Relative') arrowBadge = `<span style="color:#16a34a;font-weight:800;margin-right:5px;">└─▶🟩</span>`;
        else arrowBadge = `<span style="color:#ca8a04;font-weight:800;margin-right:5px;">└─▶🟨</span>`;
      }

      let metaBadges = '';
      if (!state.lenses || state.lenses.structure) {
        if (pt) metaBadges += `<span style="font-size:10px;font-weight:700;padding:1px 6px;border-radius:99px;border:1px solid ${pt.color};color:${pt.color};margin-left:6px;">${esc(pt.es)}</span>`;
        if (ln.targetWord) metaBadges += `<span style="font-size:10px;font-weight:700;padding:1px 6px;border-radius:5px;background:#dbeafe;color:#1e40af;margin-left:4px;">→ «${esc(ln.targetWord)}»</span>`;
        if (ln.type === 'Genitive' && ln.genRel) {
          const g = K.getGenitive(ln.genRel);
          metaBadges += `<span style="font-size:10px;font-weight:700;padding:1px 7px;border-radius:5px;background:#dbeafe;color:#1e40af;margin-left:4px;">Gen: ${esc(g ? g.es.replace(/^\d+\.\s*/, '') : ln.genRel)}</span>`;
        } else if (ln.rel) {
          const r = K.getRelationship(ln.rel);
          const suf = getBranchIndexSuffix(ln);
          if (r && r.isCoordinate) {
            metaBadges += `<span style="font-size:10px;font-weight:700;padding:1px 7px;border-radius:5px;background:#ede9fe;color:#5b21b6;margin-left:4px;">🔗 ${esc(r.es)}</span>`;
          } else {
            metaBadges += `<span style="font-size:10px;font-weight:700;padding:1px 7px;border-radius:5px;background:#fef3c7;color:#92400e;margin-left:4px;">${esc(r ? r.es : ln.rel)}${esc(suf)}</span>`;
          }
        }
      }

      const outlineBanner = (effIndent === 0 && ln.outline)
        ? `<div style="margin:8px 0 2px;padding:4px 10px;background:#f1f5f9;border-left:3px solid #1e3c72;font-size:11.5px;font-weight:800;color:#1e3c72;">${esc(ln.outline)}</div>`
        : '';

      return `
        ${outlineBanner}
        <div style="padding:6px 10px 6px ${12 + effIndent * 26}px;border-bottom:1px dashed #e2e8f0;font-size:13.5px;line-height:1.65;color:#0f172a;">
          ${arrowBadge}<span style="font-size:10px;font-weight:700;color:#64748b;background:#f8fafc;border:1px solid #cbd5e1;padding:0 5px;border-radius:4px;margin-right:6px;">v.${esc(ln.verse)}</span>${wordsHtml}${metaBadges}
        </div>
      `;
    }).join('');

    const notesSection = notesCollected.length ? `
      <div style="margin-top:18px;padding:14px 16px;background:#fffbeb;border:1px solid #fde68a;border-radius:9px;">
        <div style="font-size:12px;font-weight:800;color:#92400e;text-transform:uppercase;margin-bottom:8px;">📝 Notas Exegéticas y Léxicas</div>
        ${notesCollected.map(n => `
          <div style="font-size:12px;color:#1e293b;margin-bottom:4px;">
            <strong style="color:#b45309;">[${n.num}] (v.${esc(n.verse)} «${esc(n.word)}»):</strong> ${esc(n.note)}
          </div>
        `).join('')}
      </div>
    ` : '';

    const hasSavor = state.savor && (state.savor.mainIdea || state.savor.head || state.savor.heart || state.savor.hands);
    const savorSection = hasSavor ? `
      <div style="margin-top:18px;padding:14px 16px;background:#f8fafc;border:1px solid #cbd5e1;border-left:4px solid #1e3c72;border-radius:9px;">
        <div style="font-size:12px;font-weight:800;color:#1e3c72;text-transform:uppercase;margin-bottom:6px;">🔥 Síntesis Exegética y Saborear (Savor)</div>
        ${state.savor.mainIdea ? `<div style="font-size:12.5px;margin-bottom:6px;"><strong>🎯 Idea Central:</strong> ${esc(state.savor.mainIdea)}</div>` : ''}
        ${state.savor.head ? `<div style="font-size:12px;margin-bottom:4px;"><strong>🧠 Cabeza (Mente):</strong> ${esc(state.savor.head)}</div>` : ''}
        ${state.savor.heart ? `<div style="font-size:12px;margin-bottom:4px;"><strong>❤️ Corazón (Afectos):</strong> ${esc(state.savor.heart)}</div>` : ''}
        ${state.savor.hands ? `<div style="font-size:12px;"><strong>🤲 Manos (Obediencia):</strong> ${esc(state.savor.hands)}</div>` : ''}
      </div>
    ` : '';

    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;left:-9999px;top:0;width:960px;background:#ffffff;color:#0f172a;padding:28px 32px;font-family:"Segoe UI",system-ui,sans-serif;box-sizing:border-box;z-index:-1;';
    wrap.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #1e3c72;padding-bottom:12px;margin-bottom:14px;">
        <div>
          <div style="font-size:10.5px;font-weight:800;letter-spacing:0.8px;text-transform:uppercase;color:#b45309;">Exégesis Bíblica Inductiva • Diagrama Estructural DIALS y Cromatismo</div>
          <div style="font-size:22px;font-weight:800;color:#1e3c72;margin-top:2px;">${esc(state.passageRef)}</div>
        </div>
        <div style="font-size:11px;color:#64748b;">${esc(dateStr)}</div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:14px;">${legendHtml}</div>
      <div style="border:1px solid #cbd5e1;border-radius:10px;overflow:hidden;background:#ffffff;">${rowsHtml}</div>
      ${notesSection}
      ${savorSection}
    `;
    return wrap;
  }

  async function exportDocument(format) {
    if (!state.lines || !state.lines.length) {
      alert('Aún no hay frases cargadas para exportar.');
      return;
    }
    if (typeof html2canvas === 'undefined') {
      alert('La librería html2canvas aún está cargando. Intenta de nuevo en unos segundos.');
      return;
    }
    exportBusy = true;
    render();
    const el = buildAcademicExportElement();
    document.body.appendChild(el);
    const slug = 'Exegesis_DIALS_' + state.passageRef.replace(/[^a-z0-9áéíóúñ]+/gi, '_').replace(/^_|_$/g, '');

    try {
      const canvas = await html2canvas(el, { scale: 2, useCORS: true, backgroundColor: '#ffffff', logging: false });
      if (format === 'png') {
        const a = document.createElement('a');
        a.download = `${slug}.png`;
        a.href = canvas.toDataURL('image/png');
        a.click();
      } else {
        if (!window.jspdf || !window.jspdf.jsPDF) {
          alert('La librería jsPDF no está disponible; se descargará en PNG.');
          const a = document.createElement('a');
          a.download = `${slug}.png`;
          a.href = canvas.toDataURL('image/png');
          a.click();
        } else {
          const orientation = format === 'pdf-landscape' ? 'landscape' : 'portrait';
          const { jsPDF } = window.jspdf;
          const pdf = new jsPDF(orientation, 'mm', 'a4');
          const pageW = pdf.internal.pageSize.getWidth();
          const pageH = pdf.internal.pageSize.getHeight();
          const margin = 10;
          const usableW = pageW - margin * 2;
          const usableH = pageH - margin * 2;

          const pxPerMm = canvas.width / usableW;
          const slicePxH = Math.floor(usableH * pxPerMm);
          let yOffsetPx = 0;
          let pageIdx = 0;

          while (yOffsetPx < canvas.height) {
            if (pageIdx > 0) pdf.addPage();
            const curH = Math.min(slicePxH, canvas.height - yOffsetPx);
            const sliceCanvas = document.createElement('canvas');
            sliceCanvas.width = canvas.width;
            sliceCanvas.height = curH;
            const sctx = sliceCanvas.getContext('2d');
            sctx.fillStyle = '#ffffff';
            sctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
            sctx.drawImage(canvas, 0, yOffsetPx, canvas.width, curH, 0, 0, canvas.width, curH);

            const sliceMmH = curH / pxPerMm;
            pdf.addImage(sliceCanvas.toDataURL('image/jpeg', 0.96), 'JPEG', margin, margin, usableW, sliceMmH);
            yOffsetPx += curH;
            pageIdx++;
          }
          pdf.save(`${slug}.pdf`);
        }
      }
    } catch (err) {
      console.error('Error al exportar:', err);
      alert('No se pudo completar la exportación: ' + (err.message || err));
    } finally {
      el.remove();
      exportBusy = false;
      render();
    }
  }

  // ==========================================================================
  // MOTOR IA (TUTOR SOCRÁTICO + PILOTO AUTOMÁTICO PASO A PASO)
  // ==========================================================================
  async function callGeminiOnce(apiKey, model, sys, userPrompt, expectJson) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const body = {
      systemInstruction: { parts: [{ text: sys }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: { temperature: 0.2 }
    };
    if (expectJson) body.generationConfig.responseMimeType = 'application/json';
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const msg = (data && data.error && data.error.message) ? data.error.message : ('Error HTTP ' + resp.status);
      const err = new Error('Gemini API: ' + msg);
      err.status = resp.status;
      throw err;
    }
    return (((data.candidates || [])[0] || {}).content || {}).parts
      ? data.candidates[0].content.parts.map(p => p.text || '').join('')
      : '';
  }

  async function callLLM(userPrompt, expectJson) {
    if (!hasAiReady()) {
      throw new Error('Configura tu API Key en ⚙️ Configuración → Inteligencia Artificial (o usa el Modo A 100% Offline).');
    }
    const sys = Engine.buildMasterSystemPrompt();
    const glob = getGlobalGeminiSettings();

    if (aiConfig.useGlobalAppKeys !== false && glob.ready) {
      try {
        return await callGeminiOnce(glob.primaryKey, glob.primaryModel, sys, userPrompt, expectJson);
      } catch (err) {
        if (glob.fallbackKey && (err.status === 429 || /quota|rate|exhausted/i.test(err.message || ''))) {
          return await callGeminiOnce(glob.fallbackKey, glob.fallbackModel, sys, userPrompt, expectJson);
        }
        throw err;
      }
    }

    if (aiConfig.provider === 'gemini') {
      return await callGeminiOnce(aiConfig.apiKey.trim(), (aiConfig.model || 'gemini-2.5-flash').trim(), sys, userPrompt, expectJson);
    }

    const base = (aiConfig.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const url = base + '/chat/completions';
    const headers = { 'Content-Type': 'application/json' };
    if (aiConfig.apiKey.trim()) headers['Authorization'] = 'Bearer ' + aiConfig.apiKey.trim();
    const body = {
      model: (aiConfig.model || 'gpt-4o-mini').trim(),
      temperature: 0.2,
      messages: [
        { role: 'system', content: sys },
        { role: 'user', content: userPrompt }
      ]
    };
    if (expectJson && /api\.openai\.com/.test(base)) body.response_format = { type: 'json_object' };
    const resp = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const msg = (data && data.error && data.error.message) ? data.error.message : ('Error HTTP ' + resp.status);
      throw new Error('API IA: ' + msg);
    }
    return (((data.choices || [])[0] || {}).message || {}).content || '';
  }

  function extractJsonSafe(raw) {
    const cleaned = String(raw || '').trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    try {
      return JSON.parse(cleaned);
    } catch (e) {
      const first = cleaned.indexOf('{');
      const last = cleaned.lastIndexOf('}');
      if (first >= 0 && last > first) return JSON.parse(cleaned.slice(first, last + 1));
      throw new Error('La respuesta de la IA no tuvo formato JSON válido.');
    }
  }

  function normalizeAiPhrasing(parsed) {
    const validTypes = new Set(K.PHRASE_TYPES.map(t => t.id));
    const validRels = new Set(K.RELATIONSHIPS_27.map(r => r.id));
    const validGens = new Set(K.GENITIVES_19.map(g => g.id));

    const rawLines = Array.isArray(parsed.lines) ? parsed.lines : [];
    if (!rawLines.length) throw new Error('La IA no devolvió líneas de fraseo.');

    const idSet = new Set();
    const normLines = rawLines.map((item, idx) => {
      const id = String(item.id || ('a' + (idx + 1)));
      idSet.add(id);
      let type = String(item.type || 'Unmarked');
      if (!validTypes.has(type)) {
        const matchT = K.PHRASE_TYPES.find(t => t.es.toLowerCase().includes(type.toLowerCase()) || t.en.toLowerCase() === type.toLowerCase());
        type = matchT ? matchT.id : 'Unmarked';
      }
      const indent = Math.max(0, Math.min(7, parseInt(item.indent, 10) || 0));
      let rel = String(item.rel || '');
      if (rel && !validRels.has(rel)) {
        const matchR = K.RELATIONSHIPS_27.find(r => r.es.toLowerCase().includes(rel.toLowerCase()) || r.en.toLowerCase() === rel.toLowerCase());
        rel = matchR ? matchR.id : '';
      }
      let genRel = String(item.genRel || '');
      if (genRel && !validGens.has(genRel)) {
        const matchG = K.GENITIVES_19.find(g => g.es.toLowerCase().includes(genRel.toLowerCase()) || g.en.toLowerCase() === genRel.toLowerCase());
        genRel = matchG ? matchG.id : 'Possessive';
      }
      return {
        id,
        verse: String(item.verse || '1').replace(/^v\.?\s*/i, ''),
        text: String(item.text || '').trim(),
        type,
        indent,
        isExtracted: !!item.isExtracted,
        isList: indent > 0 ? !!item.isList : false,
        anchorId: indent > 0 && !item.isList && item.anchorId ? String(item.anchorId) : null,
        targetWord: String(item.targetWord || ''),
        rel: type === 'Genitive' ? '' : rel,
        genRel: type === 'Genitive' ? (genRel || 'Possessive') : '',
        outline: indent === 0 ? String(item.outline || '') : '',
        note: String(item.note || ''),
        wordMarks: {}
      };
    });

    normLines.forEach((ln, idx) => {
      if (ln.anchorId && (!idSet.has(ln.anchorId) || ln.anchorId === ln.id)) {
        let fallback = null;
        for (let j = idx - 1; j >= 0; j--) {
          if (normLines[j].indent < ln.indent) { fallback = normLines[j].id; break; }
        }
        ln.anchorId = fallback;
      }
    });

    return {
      lines: normLines,
      walkthroughNotes: parsed.walkthroughNotes || null,
      savor: Object.assign({ mainIdea: '', head: '', heart: '', hands: '' }, parsed.savor || {})
    };
  }

  async function runFullAiAutopilot() {
    const refInput = document.getElementById('st-ref-input');
    const txtInput = document.getElementById('st-raw-input');
    if (txtInput && txtInput.value.trim()) {
      state.rawText = txtInput.value.trim();
      state.verses = Engine.parseVerses(state.rawText);
    }
    if (refInput && refInput.value.trim()) state.passageRef = refInput.value.trim();
    if (!state.rawText.trim()) {
      alert('Carga primero un pasaje desde las 9 Biblias locales o pega el texto bíblico.');
      return;
    }
    if (!hasAiReady()) {
      aiConfig.showModal = true;
      render();
      return;
    }

    aiBusy = true;
    render();
    try {
      const versesDesc = state.verses.map(v => `[Versículo ${v.verse}] ${v.text}`).join('\n');
      const prompt = [
        `Realiza el proceso COMPLETO de Fraseo Bíblico (los 5 Pases DIALS) sobre el siguiente pasaje (${state.passageRef}):`,
        '--- TEXTO BÍBLICO ---',
        versesDesc,
        '---------------------',
        'Devuelve ESTRICTAMENTE un único objeto JSON con esta estructura exacta (sin texto fuera del JSON):',
        '{',
        '  "lines": [',
        '    {',
        '      "id": "a1", "verse": "1", "text": "texto exacto de la frase",',
        '      "type": "Unmarked|Conjunction|Participle|Infinitive|Relative|Prepositional|Appositional|Substantival|Genitive",',
        '      "indent": 0, "isExtracted": false, "isList": false, "anchorId": null, "targetWord": "",',
        '      "rel": "", "genRel": "", "outline": "", "note": "Explicación pedagógica breve"',
        '    }',
        '  ],',
        '  "walkthroughNotes": { "pass1": "...", "pass2": "...", "pass3": "...", "pass4a": "...", "pass4b": "...", "pass5": "..." },',
        '  "savor": { "mainIdea": "...", "head": "...", "heart": "...", "hands": "..." }',
        '}'
      ].join('\n');

      const rawResp = await callLLM(prompt, true);
      const parsed = extractJsonSafe(rawResp);
      const normalized = normalizeAiPhrasing(parsed);

      pushUndo();
      state.mode = 'autopilot';
      state.lines = normalized.lines;
      state.walkthroughNotes = normalized.walkthroughNotes;
      state.savor = normalized.savor;
      state.currentPass = 1;
      state.activeVerse = (state.pacing === 'verse' && state.verses.length > 1) ? state.verses[0].verse : 'all';
      state.selectedLineId = state.lines[0] ? state.lines[0].id : null;
      state.rightTab = 'tutor';
      state.feedback = {
        source: 'ai',
        ok: true,
        summary: '¡Fraseo completo generado con IA! Recorre del Pase 1 al 5 o abre «⚡ 6. Vista Integral» para colorear palabras y exportar a PDF/PNG.',
        items: []
      };
      saveStorage();
    } catch (err) {
      alert(err.message || 'No fue posible completar el análisis con IA.');
    } finally {
      aiBusy = false;
      render();
    }
  }

  async function askAiCoach(modeType) {
    if (!hasAiReady()) {
      runOfflineReview();
      return;
    }
    aiBusy = true;
    state.rightTab = 'tutor';
    render();
    try {
      const effPass = state.currentPass === 6 ? 4 : state.currentPass;
      const passObj = K.PASSES[effPass] || K.PASSES[1];
      const scopeDesc = state.activeVerse !== 'all' ? `enfocándote especialmente en el Versículo ${state.activeVerse}` : 'en todo el pasaje';
      const studentState = JSON.stringify({
        passageRef: state.passageRef,
        currentPass: effPass,
        subStage4: effPass === 4 ? state.subStage4 : null,
        lines: state.lines,
        savor: effPass === 5 ? state.savor : undefined
      }, null, 2);

      const userPrompt = modeType === 'hint'
        ? [
            `El estudiante trabaja en "${passObj.title}" ${scopeDesc}. Dale 2 o 3 pistas socráticas breves citando lecciones L1–L10 sin resolverlo por completo:`,
            studentState,
            'Devuelve JSON exacto: { "summary": "...", "items": [ { "level": "tip", "lineId": "id_o_null", "message": "..." } ] }'
          ].join('\n')
        : [
            `Evalúa el trabajo actual del estudiante en "${passObj.title}" ${scopeDesc}. Felicita aciertos y señala ajustes citando la regla del curso:`,
            studentState,
            'Devuelve JSON exacto: { "ok": true, "summary": "...", "items": [ { "level": "ok|warn|tip", "lineId": "id_o_null", "message": "..." } ] }'
          ].join('\n');

      const raw = await callLLM(userPrompt, true);
      const parsed = extractJsonSafe(raw);
      state.feedback = {
        source: 'ai',
        ok: parsed.ok !== false,
        summary: parsed.summary || 'Revisión del Tutor IA completada.',
        items: Array.isArray(parsed.items) ? parsed.items : []
      };
      saveStorage();
    } catch (err) {
      const effPass = state.currentPass === 6 ? 4 : state.currentPass;
      state.feedback = {
        source: 'ai',
        ok: false,
        summary: 'Error al consultar IA (' + (err.message || err) + '). Revisión local Offline aplicada:',
        items: Engine.reviewCurrentPass(effPass, state.subStage4, state.lines, state.savor, state.activeVerse).items
      };
    } finally {
      aiBusy = false;
      render();
    }
  }

  async function sendTutorQuestion() {
    const inp = document.getElementById('st-tutor-q');
    if (!inp || !inp.value.trim()) return;
    const q = inp.value.trim();
    inp.value = '';
    if (!hasAiReady()) {
      state.tutorChat.push({ role: 'user', text: q });
      state.tutorChat.push({ role: 'tutor', text: 'Estás en Modo Offline sin API Key activa. Agrega tu clave Gemini en ⚙️ Configuración → Inteligencia Artificial, o usa la pestaña «🔎 Gramática» para consultar preposiciones griegas, conectores y las 9 Biblias sin internet.' });
      render();
      return;
    }
    state.tutorChat.push({ role: 'user', text: q });
    aiBusy = true;
    render();
    try {
      const selLn = state.lines.find(l => l.id === state.selectedLineId);
      const prompt = [
        `Pasaje actual: ${state.passageRef}`,
        selLn ? `Frase seleccionada: "${selLn.text}" (tipo=${selLn.type}, indent=${selLn.indent}, rel=${selLn.rel}, genRel=${selLn.genRel})` : '',
        `Estado de frases:\n${JSON.stringify(state.lines)}`,
        `Pregunta del estudiante: ${q}`,
        'Responde en español en máximo 2 párrafos claros, didácticos y fieles a las reglas del curso de Phrasing de Biblearc.'
      ].join('\n');
      const ans = await callLLM(prompt, false);
      state.tutorChat.push({ role: 'tutor', text: ans.trim() });
      saveStorage();
    } catch (err) {
      state.tutorChat.push({ role: 'tutor', text: 'No se pudo conectar con la IA: ' + (err.message || err) });
    } finally {
      aiBusy = false;
      render();
    }
  }

  async function testAiConnection() {
    readModalInputs();
    aiConfig.lastStatus = 'Probando conexión…';
    render();
    try {
      const res = await callLLM('Responde únicamente con la frase: Conexión exitosa con el Tutor de Fraseo.', false);
      aiConfig.lastStatus = '✅ ' + (res.trim().slice(0, 90) || 'Conexión verificada.');
      saveAiConfig();
    } catch (err) {
      aiConfig.lastStatus = '❌ ' + (err.message || err);
    }
    render();
  }

  function readModalInputs() {
    const ug = document.getElementById('ai-use-global-chk');
    const en = document.getElementById('ai-enabled-chk');
    const pr = document.getElementById('ai-provider-sel');
    const ky = document.getElementById('ai-key-inp');
    const md = document.getElementById('ai-model-inp');
    const bu = document.getElementById('ai-baseurl-inp');
    if (ug) aiConfig.useGlobalAppKeys = ug.checked;
    if (en) aiConfig.enabled = en.checked;
    if (pr) aiConfig.provider = pr.value;
    if (ky) aiConfig.apiKey = ky.value.trim();
    if (md) aiConfig.model = md.value.trim();
    if (bu) aiConfig.baseUrl = bu.value.trim() || 'https://api.openai.com/v1';
  }

  function runOfflineReview(silentToast) {
    if (!silentToast && window.EBILinguisticsHybrid && typeof window.EBILinguisticsHybrid.preparePassage === 'function') {
      prepareHybridInterlinearIfReady().then(() => runOfflineReviewCore(false));
      return null;
    }
    return runOfflineReviewCore(Boolean(silentToast));
  }

  function runOfflineReviewCore(silentToast) {
    const effPass = state.currentPass === 6 ? 4 : state.currentPass;
    const res = Engine.reviewCurrentPass(effPass, state.subStage4, state.lines, state.savor, state.activeVerse, state.bibleMeta);
    reviewWarnLines = {};
    (res.items || []).forEach(it => {
      if (it.level === 'warn' && it.lineId && !reviewWarnLines[it.lineId]) {
        reviewWarnLines[it.lineId] = it.message;
      }
    });
    const warnCount = Object.keys(reviewWarnLines).length;
    state.feedback = { source: 'offline', ok: res.ok, summary: res.summary, items: res.items };
    state.rightTab = 'tutor';
    if (!silentToast && warnCount > 0) {
      lastAutoNotice = {
        tone: 'warn',
        text: `⚠️ Revisión del Pase ${state.currentPass === 6 ? 'Integral' : state.currentPass}: ${warnCount} frase(s) resaltada(s) para revisión manual. Haz clic en cada aviso del Tutor para revisarla o continúa libremente.`
      };
    }
    saveStorage();
    render();
    return { res, warnCount };
  }

  async function completeCurrentPassOffline() {
    const targets = getVisibleLines().filter(x => !x.isContext).map(x => x.line);
    if (!targets.length) return 0;
    const prepInfo = await prepareHybridInterlinearIfReady();
    const pass = state.currentPass;
    pushUndo();
    let changes = 0;

    if (pass === 1 || pass === 6) {
      targets.forEach(ln => {
        if (!ln.type) {
          classifySingleLineType(ln);
          changes++;
        }
      });
    }

    if (pass === 2 || pass === 6) {
      const subTypes = new Set(['Prepositional', 'Genitive', 'Relative', 'Infinitive', 'Participle', 'Appositional', 'Substantival']);
      targets.forEach((ln, idx) => {
        if (idx === 0 || (ln.indent || 0) > 0) return;
        const d = getDeepDiagnosis(ln);
        const ins = d && d.interlinearInsight;
        const sugType = ln.type || (d && d.suggestedType) || '';
        const isSubConj = sugType === 'Conjunction' && /^(porque|pues|para que|a fin de que|si |cuando|aunque|de modo que|por tanto|así que|sino)/i.test(String(ln.text || '').trim());
        const isInterlinearSub = Boolean(ins && (ins.hasParticipleOnly || ins.hasInfinitiveOnly || ins.indentHint === 'subordinate') && !ins.hasFiniteVerb);
        if (subTypes.has(sugType) || isSubConj || isInterlinearSub) {
          ln.indent = (sugType === 'Genitive' || sugType === 'Relative' || sugType === 'Appositional')
            ? Math.min(5, ((targets[idx - 1]?.indent || 0) + 1))
            : 1;
          changes++;
        }
      });
    }

    if (pass === 3 || pass === 6) {
      targets.forEach(ln => {
        if (ln.anchorId || ln.isList) return;
        const gIdx = state.lines.indexOf(ln);
        if (gIdx <= 0) return;
        const ind = ln.indent || 0;
        if (ind === 0 && ln.type !== 'Genitive' && ln.type !== 'Relative') return;
        let anchor = null;
        for (let k = gIdx - 1; k >= 0; k--) {
          const cand = state.lines[k];
          if ((cand.indent || 0) < ind || (ind === 0 && cand.verse === ln.verse)) {
            anchor = cand;
            break;
          }
        }
        if (!anchor) anchor = state.lines[gIdx - 1];
        if (anchor && anchor.id !== ln.id) {
          ln.anchorId = anchor.id;
          changes++;
        }
      });
    }

    if (pass === 4 || pass === 6) {
      targets.forEach(ln => {
        if (!ln.anchorId || ln.isList || ln.type === 'Relative') return;
        const d = getDeepDiagnosis(ln);
        const i = state.lines.indexOf(ln);
        const prev = i > 0 ? state.lines[i - 1] : null;
        const next = i >= 0 && i + 1 < state.lines.length ? state.lines[i + 1] : null;
        const hint = d || (Engine && typeof Engine.detectPhraseHint === 'function' ? Engine.detectPhraseHint(ln.text, prev, next, ln, getLineCtxOpts(ln)) : null);
        if (ln.type === 'Genitive') {
          if (!ln.genRel && hint && hint.suggestedGen) {
            ln.genRel = hint.suggestedGen;
            changes++;
          }
        } else {
          if (!ln.rel && hint && hint.suggestedRel) {
            ln.rel = hint.suggestedRel;
            changes++;
          }
        }
      });
    }

    const { warnCount } = runOfflineReview(true);
    const passName = pass === 6 ? 'Vista Integral' : `Pase ${pass}`;
    const inlNote = prepInfo && prepInfo.used ? ` · 🏛️ apoyado en Interlineal (${prepInfo.bibleShort})` : '';
    lastAutoNotice = {
      tone: warnCount > 0 ? 'warn' : (changes > 0 ? 'ok' : 'info'),
      text: `🧩 Completado (${passName}${inlNote}): se completaron ${changes} elemento(s) faltante(s) respetando todo tu trabajo previo.${warnCount > 0 ? ` Hay ${warnCount} frase(s) resaltada(s) para que las revises manualmente.` : ' ¡Sin observaciones pendientes!'} (Puedes avanzar libremente o deshacer con ↶).`
    };
    saveStorage();
    render();
    requestAnimationFrame(drawSvgArrows);
    return changes;
  }

  function clearReviewHighlights() {
    reviewWarnLines = {};
    lastAutoNotice = null;
    render();
  }

  // ==========================================================================
  // GUARDAR / CARGAR ESTUDIOS Y JSON
  // ==========================================================================
  function getSavedStudies() {
    try { return JSON.parse(localStorage.getItem(SAVED_STUDIES_KEY) || '[]'); }
    catch (e) { return []; }
  }

  function saveCurrentStudyToList() {
    const list = getSavedStudies();
    list.unshift({
      id: 'st_' + Date.now(),
      date: new Date().toLocaleString('es'),
      passageRef: state.passageRef,
      bibleMeta: state.bibleMeta,
      rawText: state.rawText,
      verses: state.verses,
      lines: state.lines,
      savor: state.savor,
      walkthroughNotes: state.walkthroughNotes
    });
    try {
      localStorage.setItem(SAVED_STUDIES_KEY, JSON.stringify(list.slice(0, 35)));
      alert('¡Estudio de «' + state.passageRef + '» guardado en Mis Estudios!');
    } catch (e) {}
    render();
  }

  function loadSavedStudy(id) {
    const item = getSavedStudies().find(x => x.id === id);
    if (!item) return;
    pushUndo();
    state.passageRef = item.passageRef;
    if (item.bibleMeta) state.bibleMeta = item.bibleMeta;
    state.rawText = item.rawText;
    state.verses = item.verses || Engine.parseVerses(item.rawText);
    state.lines = item.lines;
    state.lines.forEach(ensureWordMarks);
    state.savor = item.savor || { mainIdea: '', head: '', heart: '', hands: '' };
    state.walkthroughNotes = item.walkthroughNotes || null;
    state.currentPass = 6;
    state.savedModalOpen = false;
    saveStorage();
    render();
  }

  function deleteSavedStudy(id) {
    const list = getSavedStudies().filter(x => x.id !== id);
    try { localStorage.setItem(SAVED_STUDIES_KEY, JSON.stringify(list)); } catch (e) {}
    render();
  }

  function exportJson() {
    const payload = {
      app: 'EBI Unified Phrasing & Chromatic Studio',
      exportedAt: new Date().toISOString(),
      passageRef: state.passageRef,
      bibleMeta: state.bibleMeta,
      rawText: state.rawText,
      lines: state.lines,
      savor: state.savor,
      walkthroughNotes: state.walkthroughNotes
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'fraseo_' + state.passageRef.replace(/[^a-z0-9áéíóúñ]+/gi, '_').toLowerCase() + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function importJsonFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (ev) {
      try {
        const data = JSON.parse(ev.target.result);
        pushUndo();
        if (Array.isArray(data)) {
          state.lines = data.map((d, idx) => Object.assign(Engine.makeLine('imp_' + idx, '1', d.text || ''), {
            indent: d.indent || 0,
            type: d.type || 'Unmarked',
            rel: d.rel || '',
            wordMarks: d.wordMarks || {}
          }));
        } else if (data && Array.isArray(data.lines)) {
          state.passageRef = data.passageRef || 'Estudio Importado';
          if (data.bibleMeta) state.bibleMeta = data.bibleMeta;
          state.rawText = data.rawText || data.lines.map(l => l.text).join(' ');
          state.verses = Engine.parseVerses(state.rawText);
          state.lines = data.lines;
          state.lines.forEach(ensureWordMarks);
          state.savor = data.savor || { mainIdea: '', head: '', heart: '', hands: '' };
          state.walkthroughNotes = data.walkthroughNotes || null;
          state.currentPass = 6;
        }
        saveStorage();
        render();
      } catch (err) {
        alert('El archivo seleccionado no es un JSON de fraseo válido.');
      }
    };
    reader.readAsText(file);
  }

  function copyPlainDiagram() {
    const out = [`=== ${state.passageRef} (Fraseo DIALS) ===`, ''];
    state.lines.forEach(ln => {
      if (ln.outline && (ln.indent || 0) === 0) out.push(`\n[${ln.outline}]`);
      const pad = '    '.repeat(ln.indent || 0);
      const arrow = (ln.indent || 0) === 0 ? '• ' : (ln.type === 'Genitive' ? '└─▶🟦 ' : (ln.type === 'Relative' ? '└─▶🟩 ' : '└─▶🟨 '));
      const tags = [];
      if (ln.type) tags.push(ln.type);
      if (ln.rel) tags.push(ln.rel);
      if (ln.genRel) tags.push('Gen: ' + ln.genRel);
      if (ln.targetWord) tags.push('→ ' + ln.targetWord);
      out.push(`${pad}${arrow}(v.${ln.verse}) ${ln.text}${tags.length ? '  [' + tags.join(' | ') + ']' : ''}`);
    });
    if (state.savor && (state.savor.mainIdea || state.savor.head || state.savor.heart || state.savor.hands)) {
      out.push('\n--- QUINTO PASE: SABOREAR ---');
      if (state.savor.mainIdea) out.push('Idea Central: ' + state.savor.mainIdea);
      if (state.savor.head) out.push('Cabeza (Mente): ' + state.savor.head);
      if (state.savor.heart) out.push('Corazón (Afectos): ' + state.savor.heart);
      if (state.savor.hands) out.push('Manos (Voluntad): ' + state.savor.hands);
    }
    navigator.clipboard.writeText(out.join('\n')).then(
      () => alert('¡Diagrama DIALS copiado al portapapeles con flechas 🟦🟩🟨 y etiquetas!'),
      () => alert('No se pudo copiar automáticamente; usa Exportar JSON.')
    );
  }

  // ==========================================================================
  // DIBUJO DE FLECHAS SVG ORTOGONALES TIPO BIBLEARC (🟦 / 🟩 / 🟨 + TRONCO COMPARTIDO)
  // ==========================================================================
  function drawSvgArrows() {
    const svg = document.getElementById('studio-arrows-svg');
    const wrap = document.getElementById('studio-canvas-rows');
    const hideStruct = state.lenses && !state.lenses.structure;
    if (!svg || !wrap || state.currentPass < 3 || hideStruct) {
      if (svg) svg.innerHTML = '';
      return;
    }

    const wrapRect = wrap.getBoundingClientRect();
    if (!wrapRect.width && !wrapRect.height) return;
    const w = Math.max(wrap.scrollWidth, wrapRect.width);
    const h = Math.max(wrap.scrollHeight, wrapRect.height);
    svg.setAttribute('width', w);
    svg.setAttribute('height', h);
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);

    let pathsHtml = `
      <defs>
        <marker id="st-arrow-yellow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
          <path d="M0,1 L7,4 L0,7 Z" fill="#ca8a04"></path>
        </marker>
        <marker id="st-arrow-blue" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
          <path d="M0,1 L7,4 L0,7 Z" fill="#2563eb"></path>
        </marker>
        <marker id="st-arrow-green" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
          <path d="M0,1 L7,4 L0,7 Z" fill="#16a34a"></path>
        </marker>
      </defs>
    `;

    // Agrupar conexiones por (anchorId + color) para dibujar tronco vertical compartido tipo Biblearc (Salmo 1:1–2)
    const groupsMap = new Map();
    state.lines.forEach(ln => {
      if (!ln.anchorId || ln.isList) return;
      const srcRow = wrap.querySelector(`.st-row[data-id="${ln.id}"] .st-node-dot`);
      const dstRow = wrap.querySelector(`.st-row[data-id="${ln.anchorId}"] .st-node-dot`);
      if (!srcRow || !dstRow) return;

      const r1 = srcRow.getBoundingClientRect();
      const r2 = dstRow.getBoundingClientRect();
      const x1 = r1.left - wrapRect.left + r1.width / 2;
      const y1 = r1.top - wrapRect.top + r1.height / 2;
      const x2 = r2.left - wrapRect.left + r2.width / 2;
      const y2 = r2.top - wrapRect.top + r2.height / 2;

      let colorKey = 'yellow', stroke = '#ca8a04', marker = 'url(#st-arrow-yellow)';
      if (ln.type === 'Genitive') { colorKey = 'blue'; stroke = '#2563eb'; marker = 'url(#st-arrow-blue)'; }
      else if (ln.type === 'Relative') { colorKey = 'green'; stroke = '#16a34a'; marker = 'url(#st-arrow-green)'; }

      const gKey = ln.arrowGroupId ? `grp:${ln.arrowGroupId}:${ln.anchorId}` : `${ln.anchorId}:${colorKey}`;
      if (!groupsMap.has(gKey)) {
        groupsMap.set(gKey, { anchorId: ln.anchorId, x2, y2, stroke, marker, items: [] });
      }
      groupsMap.get(gKey).items.push({ ln, x1, y1 });
    });

    // Asignar carriles verticales sin colisiones para troncos
    const usedLanes = [];
    groupsMap.forEach(grp => {
      const minX = Math.min(grp.x2, ...grp.items.map(it => it.x1));
      const allYs = [grp.y2, ...grp.items.map(it => it.y1)];
      const minY = Math.min(...allYs);
      const maxY = Math.max(...allYs);
      const anySelected = grp.items.some(it => state.selectedLineId === it.ln.id) || state.selectedLineId === grp.anchorId;
      const isMulti = grp.items.length > 1;

      let trunkX = Math.max(8, minX - (isMulti ? 18 : 14));
      // Separar levemente si otro tronco cruza el mismo tramo vertical en la misma X
      let guard = 0;
      while (guard < 6 && usedLanes.some(u => Math.abs(u.x - trunkX) < 5 && !(maxY < u.minY || minY > u.maxY))) {
        trunkX = Math.max(5, trunkX - 6);
        guard++;
      }
      usedLanes.push({ x: trunkX, minY, maxY });

      const sw = anySelected ? (isMulti ? '2.7' : '2.4') : (isMulti ? '2.2' : '1.85');
      const op = anySelected ? '1' : '0.88';
      const targetX = grp.x2 - 5;

      if (!isMulti) {
        const it = grp.items[0];
        const dash = it.ln.isExtracted ? 'stroke-dasharray="4,3"' : '';
        const d = `M ${it.x1 - 4} ${it.y1} L ${trunkX} ${it.y1} L ${trunkX} ${grp.y2} L ${targetX} ${grp.y2}`;
        pathsHtml += `<path d="${d}" fill="none" stroke="${grp.stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round" opacity="${op}" ${dash} marker-end="${grp.marker}"></path>`;
      } else {
        // Tronco vertical compartido tipo Biblearc (múltiples ramas paralelas -> 1 sola flecha al ancla)
        pathsHtml += `<line x1="${trunkX}" y1="${minY}" x2="${trunkX}" y2="${maxY}" stroke="${grp.stroke}" stroke-width="${sw}" stroke-linecap="round" opacity="${op}"></line>`;
        grp.items.forEach(it => {
          const dash = it.ln.isExtracted ? 'stroke-dasharray="4,3"' : '';
          pathsHtml += `<line x1="${it.x1 - 4}" y1="${it.y1}" x2="${trunkX}" y2="${it.y1}" stroke="${grp.stroke}" stroke-width="${sw}" stroke-linecap="round" opacity="${op}" ${dash}></line>`;
          pathsHtml += `<circle cx="${trunkX}" cy="${it.y1}" r="2.6" fill="${grp.stroke}" opacity="${op}"></circle>`;
        });
        pathsHtml += `<line x1="${trunkX}" y1="${grp.y2}" x2="${targetX}" y2="${grp.y2}" stroke="${grp.stroke}" stroke-width="${sw}" stroke-linecap="round" opacity="${op}" marker-end="${grp.marker}"></line>`;
      }
    });

    svg.innerHTML = pathsHtml;
  }

  function getVisibleLines() {
    if (state.currentPass >= 5 || state.activeVerse === 'all' || state.verses.length <= 1) {
      return state.lines.map(l => ({ line: l, isContext: false }));
    }
    const activeIdx = state.verses.findIndex(v => v.verse === state.activeVerse);
    const prevVerses = new Set(state.verses.slice(0, Math.max(0, activeIdx)).map(v => v.verse));
    const result = [];
    state.lines.forEach(l => {
      if (l.verse === state.activeVerse) result.push({ line: l, isContext: false });
      else if (state.showPrevContext && state.currentPass >= 2 && prevVerses.has(l.verse)) result.push({ line: l, isContext: true });
    });
    return result;
  }

  // ==========================================================================
  // RENDERIZADO INTEGRAL DE LA MESA UNIFICADA DIALS + 9 COLORES + NOTAS
  // ==========================================================================
  function renderChromaticAndLensBar() {
    if (state.currentPass === 0) return '';
    const lenses = state.lenses || { grammar: false, notes: true, structure: true };
    const selLn = state.lines.find(l => l.id === state.selectedLineId) || null;
    const hasWordColors = state.lines.some(ln => ln.wordMarks && Object.values(ln.wordMarks).some(m => m && m.color));
    const hasUpstreamMorph = Boolean(window.EBICrossContext?.getMorphologyContext?.(state.passageRef, state.rawText));
    return `
      <div class="st-ribbon">
        <div class="st-ribbon-group st-ribbon-brushes">
          <button type="button" class="st-ribbon-toggle" onclick="PhrasingStudio.toggleColorBar()" title="${showColorBar ? 'Ocultar' : 'Mostrar'} los 9 Tipos de Frases DIALS (haz clic para etiquetar la frase seleccionada)">
            🏷️ <span>${showColorBar ? '9 Tipos de Frases' : 'Mostrar 9 Tipos'}</span> <em>${showColorBar ? '▾' : '▸'}</em>
          </button>
          ${showColorBar ? `
            ${(K.PHRASE_TYPES || []).map(pt => {
              const isAct = !!(selLn && selLn.type === pt.id);
              return `
                <button type="button" class="st-brush-pill ${isAct ? 'active' : ''}"
                  style="${isAct ? `background:${pt.color};color:#fff;border-color:${pt.color};` : `border-color:${pt.color}40;`}"
                  onclick="PhrasingStudio.assignTypeToSelectedLine('${pt.id}')" title="${esc(pt.es)}: ${esc(pt.def)} (clic para asignar a la frase seleccionada)">
                  <span class="st-brush-dot" style="background:${pt.color};"></span>${esc(pt.short || pt.es)}
                </button>
              `;
            }).join('')}
            ${selLn && selLn.type ? `
              <button type="button" class="st-brush-pill" onclick="PhrasingStudio.assignTypeToSelectedLine('')" title="Quitar Tipo de Frase de la línea seleccionada">✕</button>
            ` : ''}
          ` : ''}
        </div>
        <div class="st-ribbon-group st-lenses-inline" title="Clic derecho en cualquier palabra → Strong, Interlineal, Gramática o Nota Exegética">
          <span class="st-ribbon-label">Vista</span>
          ${hasWordColors ? `<label class="st-switch ${lenses.grammar ? 'on' : ''}" title="Mostrar colores morfológicos heredados de 1. Morfología"><input type="checkbox" ${lenses.grammar ? 'checked' : ''} onchange="PhrasingStudio.toggleLens('grammar', this.checked)" /> 🎨 Morfología</label>` : ''}
          ${hasUpstreamMorph ? `<button type="button" class="st-brush-pill" onclick="PhrasingStudio.syncFromMorphology()" title="Actualizar colores y notas desde 1. Morfología sobre tus frases actuales">🔄 Paso 1</button>` : ''}
          <label class="st-switch ${lenses.notes ? 'on' : ''}"><input type="checkbox" ${lenses.notes ? 'checked' : ''} onchange="PhrasingStudio.toggleLens('notes', this.checked)" /> 📝 Notas</label>
          <label class="st-switch ${lenses.structure ? 'on' : ''}"><input type="checkbox" ${lenses.structure ? 'checked' : ''} onchange="PhrasingStudio.toggleLens('structure', this.checked)" /> 📐 Estructura</label>
        </div>
        <div class="st-ribbon-auto-group">
          <button type="button" class="st-brush-pill st-auto-color" onclick="PhrasingStudio.autoIdentifyPhraseTypes()" title="Identificar automáticamente el Tipo de Frase (9 Tipos DIALS) en cada línea actual sin modificar tus divisiones">${window.EBIIcons ? EBIIcons.svg('wand', 13) : '🪄'} Auto-identificar Tipos</button>
          <button type="button" class="st-brush-pill" onclick="PhrasingStudio.autoSplitAndIdentifyAll()" title="Dividir versículos largos en cláusulas/frases y clasificar automáticamente sus 9 Tipos de Frases">✂ Auto-dividir y Clasificar</button>
          <button type="button" class="st-brush-pill" onclick="PhrasingStudio.clearAllPhraseTypes()" title="Limpiar solo las etiquetas de Tipos de Frases conservando tus divisiones y sangrías">${window.EBIIcons ? EBIIcons.svg('trash', 13) : '🗑️'}</button>
        </div>
      </div>
    `;
  }

  function getPassCompletion(n) {
    const L = state.lines || [];
    if (!L.length) return false;
    if (n === 0) return true;
    if (n === 1) return L.every(l => !!l.type);
    if (n === 2) return L.some(l => (l.indent || 0) === 0) && L.some(l => (l.indent || 0) > 0) && L.every(l => !(['Genitive', 'Relative', 'Appositional'].includes(l.type) && (l.indent || 0) === 0));
    if (n === 3) return L.every(l => (l.indent || 0) === 0 || l.isList || !!l.anchorId);
    if (n === 4) return L.every(l => {
      if ((l.indent || 0) === 0 || l.isList) return true;
      if (l.type === 'Genitive') return !!l.genRel;
      if (l.type === 'Relative') return true;
      return !!l.rel;
    });
    if (n === 5) return !!(state.savor && state.savor.head && state.savor.heart && state.savor.hands);
    return false;
  }

  function render() {
    const root = getRootEl();
    if (!root) return;

    const aiReady = hasAiReady();
    const passInfo = state.currentPass === 6
      ? {
          title: 'Vista Integral Libre (Todo en Uno: Fraseo DIALS · 9 Tipos · Relaciones)',
          goal: 'Divide frases, clasifica sus 9 Tipos de Frases DIALS, sangra subordinadas, conecta flechas 🟦🟩🟨 y etiqueta las 27 Relaciones y 19 Genitivos en un solo lienzo.',
          goldenRules: [
            'Pasa el cursor entre palabras y pulsa | para dividir una nueva frase, o usa ✂ Auto-dividir y Clasificar.',
            'Selecciona una frase y pulsa cualquiera de los 9 Tipos de Frases arriba (o 🪄 Auto-identificar Tipos).',
            'Haz clic derecho sobre cualquier palabra para consultar Strong Griego/Hebreo, abrir el Interlineal o guardar una Nota Exegética.'
          ],
          lessonLinks: [
            { lessonId: 1, stepNum: '1.5', label: '9 Tipos (L1.5)' },
            { lessonId: 4, stepNum: '4.2', label: '27 Relaciones (L4.2)' },
            { lessonId: 5, stepNum: '5.2', label: '19 Genitivos (L5.2)' }
          ]
        }
      : (K.PASSES[state.currentPass] || K.PASSES[0]);

    let html = `
      <div class="st-shell st-exec" onclick="if(!event.target.closest('.st-dropdown')) PhrasingStudio.closeExportMenu()">
        <div class="st-header st-exec-header">
          <div class="st-exec-title">
            <div class="st-kicker">Paso 3 · Fraseo DIALS · 9 Tipos de Frases · 27 Relaciones + 19 Genitivos</div>
            <h3 class="st-main-title">${window.EBIIcons ? EBIIcons.svg('indent', 19) : ''} ${esc(state.passageRef)}</h3>
            <div class="st-sub-meta">
              <span class="st-meta-chip">${state.verses.length} versículo${state.verses.length === 1 ? '' : 's'}</span>
              <span class="st-meta-chip">${state.lines.length} frase${state.lines.length === 1 ? '' : 's'}</span>
              ${window.ExegesisLinguistics ? '<span class="st-meta-chip ok" title="Motor morfosintáctico offline profundo activo">Motor Offline Pro</span>' : ''}
              ${activeBrush ? `<span class="st-meta-chip brush">${esc(activeBrush === 'eraser' ? 'Borrador' : activeBrush.label)}</span>` : ''}
            </div>
          </div>
          <div class="st-exec-right">
            <div class="st-seg" role="tablist" aria-label="Modo de estudio">
              <button type="button" class="st-seg-btn ${state.mode === 'offline' ? 'active' : ''}" onclick="PhrasingStudio.setMode('offline')" title="Modo A: motor morfosintáctico local, 9 Biblias, auto-división, auto-coloreado y reglas del curso (100% offline)">${window.EBIIcons ? EBIIcons.svg('compass', 13) : ''} Modo A · Offline</button>
              <button type="button" class="st-seg-btn ${state.mode === 'copilot' ? 'active' : ''}" onclick="PhrasingStudio.setMode('copilot')" title="Modo B1: tú fraseas y el Tutor IA te da pistas socráticas y evalúa">${window.EBIIcons ? EBIIcons.svg('users', 13) : ''} B1 · Co-piloto IA</button>
              <button type="button" class="st-seg-btn ${state.mode === 'autopilot' ? 'active' : ''}" onclick="PhrasingStudio.setMode('autopilot')" title="Modo B2: la IA ejecuta los 5 pases y te explica cada decisión">${window.EBIIcons ? EBIIcons.svg('bot', 13) : ''} B2 · Demo IA</button>
            </div>
            <div class="st-top-controls">
              <button type="button" class="st-icon-btn" onclick="PhrasingStudio.undo()" ${undoStack.length ? '' : 'disabled'} title="Deshacer último cambio">↶</button>
              <div class="st-dropdown ${exportMenuOpen ? 'open' : ''}">
                <button type="button" class="st-btn primary st-sm" onclick="event.stopPropagation(); PhrasingStudio.toggleExportMenu()" ${exportBusy ? 'disabled' : ''}>${window.EBIIcons ? EBIIcons.svg('upload', 13) : ''} Exportar ▾</button>
                ${exportMenuOpen ? `
                  <div class="st-dropdown-menu" onclick="event.stopPropagation(); PhrasingStudio.closeExportMenu()">
                    <button type="button" onclick="PhrasingStudio.exportDocument('png')">📸 Imagen PNG (colores y notas)</button>
                    <button type="button" onclick="PhrasingStudio.exportDocument('pdf-portrait')">📄 PDF Vertical (A4)</button>
                    <button type="button" onclick="PhrasingStudio.exportDocument('pdf-landscape')">📄 PDF Horizontal (A4)</button>
                    <button type="button" onclick="PhrasingStudio.copyPlainDiagram()">📋 Copiar como texto</button>
                    <button type="button" onclick="PhrasingStudio.exportJson()">⬇ Archivo JSON</button>
                    <div class="st-dropdown-sep"></div>
                    <button type="button" onclick="PhrasingStudio.sendStudyToMainAiAssistant()">🧠 Enviar al Asistente IA de 5 Etapas</button>
                  </div>
                ` : ''}
              </div>
              <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.openSavedModal()" title="Estudios guardados en la caché de este navegador">${window.EBIIcons ? EBIIcons.svg('database', 13) : ''} En navegador (${getSavedStudies().length})</button>
              <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.jumpToCourseStep(1, '1.1')" title="Ir al Curso Oficial EQUIP de Fraseo DIALS (10 Lecciones)">${window.EBIIcons ? EBIIcons.svg('graduation-cap', 14) : ''} Curso</button>
              <button type="button" class="st-btn secondary st-sm mesa-danger-btn" onclick="if(window.EBIStudiesStore) EBIStudiesStore.clearCurrentTab('mesa-herramientas')" title="Borrar únicamente este módulo (Fraseo DIALS)">${window.EBIIcons ? EBIIcons.svg('eraser', 13) : ''} Borrar módulo</button>
              <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.openAiModal()" title="Configurar IA (opcional)">
                ${window.EBIIcons ? EBIIcons.svg('settings', 13) : ''} <span class="st-ai-dot ${aiReady ? 'on' : ''}"></span>${esc(getAiStatusBadgeText())}
              </button>
            </div>
          </div>
        </div>

        ${window.EBIWorkspaceBridge ? window.EBIWorkspaceBridge.renderFlowBar('phrasing') : ''}

        <div class="st-stepper st-pipeline">
          ${K.PASSES.map(p => {
            const isDone = p.num > 0 && getPassCompletion(p.num);
            const label = String(p.shortTitle || '').replace(/^\d+\.\s*/, '');
            return `
            <button type="button" class="st-step-tab ${state.currentPass === p.num ? 'active' : ''} ${isDone ? 'done' : ''}"
              onclick="PhrasingStudio.goToPass(${p.num})" title="${esc(p.title)}">
              <span class="st-step-num">${isDone && state.currentPass !== p.num ? '✓' : p.num}</span>
              <span class="st-step-lbl">${esc(label)}</span>
            </button>
          `;
          }).join('<span class="st-step-link"></span>')}
          <button type="button" class="st-step-tab all-in-one ${state.currentPass === 6 ? 'active' : ''}"
            onclick="PhrasingStudio.goToPass(6)" title="Ver y editar simultáneamente división, 9 Tipos de Frases, sangría, flechas, etiquetas y notas">
            <span class="st-step-num">⚡</span><span class="st-step-lbl">Vista Integral</span>
          </button>
        </div>

        ${renderChromaticAndLensBar()}
    `;

    html += `<div class="st-workspace">`;
    html += `<div class="st-main-col">`;

    if (state.currentPass === 0) {
      html += renderPass0Setup();
    } else if ((state.currentPass >= 1 && state.currentPass <= 4) || state.currentPass === 6) {
      html += renderInteractiveCanvas();
    } else if (state.currentPass === 5) {
      html += renderPass5Savor();
    }

    html += renderStepFooter();
    html += `</div>`;
    html += `<aside class="st-side-col">${renderRightPanel(passInfo)}</aside>`;
    html += `</div>`;

    if (ctxState) html += renderWordContextMenu();
    if (noteEditorState) html += renderWordNoteModal();
    if (aiConfig.showModal) html += renderAiModal();
    if (state.savedModalOpen) html += renderSavedModal();
    html += `</div>`;

    root.innerHTML = html;
    if (state.rightTab === 'grammar' && window.EBIConcordance) {
      window.EBIConcordance.paintInlineStudioWidget('phrasing');
    }
    requestAnimationFrame(drawSvgArrows);
  }

  function renderPass0Setup() {
    const courseTasks = K.getCourseAssignments();
    return `
      <div class="st-card">
        <div class="st-local-bible-banner">
          <div>
            <strong>📚 Conectado con tus 9 Biblias Locales (selector superior <code>📖 PASAJE</code>):</strong>
            <div style="font-size:0.82rem;opacity:0.88;margin-top:2px;">Elige arriba Versión (LBLA, NBLA, RVR1960, NVI, NTV…), Libro, Capítulo y Versículos, o pulsa aquí para cargarlo directo:</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="st-btn primary st-sm" onclick="PhrasingStudio.pullFromTopPassageBar(false)">📥 Cargar Pasaje (Paso a Paso)</button>
            <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.pullFromTopPassageBar(true)">⚡ Cargar con Pre-división Offline</button>
          </div>
        </div>

        <h4 style="margin:12px 0 8px;">O elige un pasaje modelo del curso para practicar:</h4>
        <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap:10px; margin-bottom:12px;">
          <div>
            <label class="st-lbl">Pasajes recomendados (con modelo en español)</label>
            <select class="st-input" onchange="if(this.value) PhrasingStudio.loadPreset(this.value, false)">
              <option value="">-- Cargar pasaje en español para practicar --</option>
              ${K.SAMPLE_PASSAGES.map(p => `<option value="${esc(p.id)}">${esc(p.title)}</option>`).join('')}
            </select>
          </div>
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <label class="st-lbl">Las 10 Prácticas de 2 Tesalonicenses (L1–L10)</label>
              <label style="font-size:0.74rem;cursor:pointer;">
                <input type="checkbox" id="st-course-lang-es" checked /> En Español (Biblias locales)
              </label>
            </div>
            <select class="st-input" onchange="if(this.value) PhrasingStudio.loadPreset(this.value, false)">
              <option value="">-- Cargar pasaje de 2 Tesalonicenses (L1–L10) --</option>
              ${courseTasks.map(c => `<option value="${esc(c.id)}">L${c.lessonId}: ${esc(c.ref)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div style="margin-bottom:10px;">
          <label class="st-lbl">Referencia del pasaje</label>
          <input type="text" id="st-ref-input" class="st-input" value="${esc(state.passageRef)}" placeholder="Ej. Filipenses 2:5–8 (LBLA)" />
        </div>

        <div style="margin-bottom:12px;">
          <label class="st-lbl">Texto bíblico (uno o varios versículos; conserva números como 1, 2, 3…)</label>
          <textarea id="st-raw-input" class="st-input" rows="5" style="line-height:1.6;" placeholder="Carga arriba desde las 9 Biblias locales o pega aquí cualquier pasaje...">${esc(state.rawText)}</textarea>
        </div>

        <div class="st-pacing-bar">
          <div>
            <strong style="font-size:0.85rem;">Ritmo en Pases 1–4:</strong>
            <label style="margin-left:10px; font-size:0.84rem; cursor:pointer;">
              <input type="radio" name="st-pacing" value="verse" ${state.pacing === 'verse' ? 'checked' : ''} onchange="PhrasingStudio.setPacing('verse')" />
              Versículo a versículo (recomendado)
            </label>
            <label style="margin-left:10px; font-size:0.84rem; cursor:pointer;">
              <input type="radio" name="st-pacing" value="all" ${state.pacing === 'all' ? 'checked' : ''} onchange="PhrasingStudio.setPacing('all')" />
              Todo el pasaje a la vez
            </label>
          </div>
        </div>

        <div style="display:flex; flex-wrap:wrap; gap:8px; margin-top:12px;">
          <button type="button" class="st-btn primary" onclick="PhrasingStudio.startFromCustomText(false, false)">
            ✍️ Iniciar Guiado (Pase 1 al 5)
          </button>
          <button type="button" class="st-btn secondary" onclick="PhrasingStudio.startFromCustomText(true, false)">
            ⚡ Iniciar con Pre-división Offline
          </button>
          <button type="button" class="st-btn secondary" onclick="PhrasingStudio.startFromCustomText(true, true)">
            🛠️ Abrir Directo en Vista Integral Libre
          </button>
          <button type="button" class="st-btn success" onclick="PhrasingStudio.runFullAiAutopilot()" ${aiBusy ? 'disabled' : ''}>
            ${aiBusy ? '⏳ Analizando con IA…' : '🤖 Hacer Todo el Proceso con IA'}
          </button>
          <label class="st-btn secondary" style="cursor:pointer;">
            ⬆ Importar JSON
            <input type="file" accept=".json" style="display:none;" onchange="PhrasingStudio.importJsonFile(this.files[0])" />
          </label>
        </div>

        <div class="st-demo-links">
          <strong>🎓 Modelos completos resueltos 100% Offline:</strong>
          <button type="button" class="st-link-btn" onclick="PhrasingStudio.loadPreset('jn316_es', true)">Juan 3:16 resuelto</button> •
          <button type="button" class="st-link-btn" onclick="PhrasingStudio.loadPreset('2ti27_es', true)">2 Timoteo 2:7 resuelto</button> •
          <button type="button" class="st-link-btn" onclick="PhrasingStudio.loadPreset('2ts1_es', true)">2 Tesalonicenses 1:1–4 resuelto</button>
        </div>
      </div>
    `;
  }

  function renderInteractiveCanvas() {
    const visible = getVisibleLines();
    const showStruct = !state.lenses || state.lenses.structure;
    let banner = '';

    if (groupArrowMode) {
      if (groupArrowMode.stage === 'select') {
        const cnt = groupArrowMode.ids.length;
        banner = `
          <div class="st-action-banner" style="border-color:#2563eb;">
            <span>🔗 <strong>Agrupar varias frases en 1 flecha (Paso 1/2):</strong> Marca 2 o más frases paralelas o independientes (${cnt} seleccionada${cnt === 1 ? '' : 's'}) y luego elige el ancla destino.</span>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" class="st-btn primary st-sm" onclick="PhrasingStudio.proceedGroupArrowAnchor()" ${cnt < 2 ? 'disabled' : ''}>Elegir Ancla destino (${cnt}) →</button>
              <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.cancelGroupArrow()">Cancelar</button>
            </div>
          </div>
        `;
      } else {
        banner = `
          <div class="st-action-banner" style="border-color:#16a34a;">
            <span>🎯 <strong>Agrupar en 1 flecha (Paso 2/2):</strong> Haz clic en <strong>«⚓ Anclar bloque aquí»</strong> en la frase destino (arriba ↑ o abajo ↓) para unir las ${groupArrowMode.ids.length} frases con un solo tronco vertical.</span>
            <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.cancelGroupArrow()">Cancelar</button>
          </div>
        `;
      }
    } else if (pickingAnchorForId) {
      const src = state.lines.find(l => l.id === pickingAnchorForId);
      banner = `
        <div class="st-action-banner">
          <span>🎯 <strong>Eligiendo Frase Ancla</strong> para «<em>${esc(src ? src.text : '')}</em>»: haz clic en <strong>«⚓ Anclar aquí»</strong> en la frase modificada.</span>
          <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.startPickAnchor(null)">Cancelar</button>
        </div>
      `;
    } else if (pickingTargetWordForId) {
      const src = state.lines.find(l => l.id === pickingTargetWordForId);
      const isRel = src && src.type === 'Relative';
      banner = `
        <div class="st-action-banner" style="border-color:${isRel ? '#16a34a' : '#2563eb'};">
          <span>${isRel ? '🟩' : '🟦'} <strong>Precisión de ${esc(src ? src.type : '')} (L3.2):</strong> Haz clic sobre el <strong>sustantivo exacto</strong> en la frase ancla al que modifica «<em>${esc(src ? src.text : '')}</em>» (o pulsa Omitir).</span>
          <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.skipTargetWord()">Omitir</button>
        </div>
      `;
    } else if (extractState) {
      banner = `
        <div class="st-action-banner" style="border-color:#d97706;">
          <span>📤 <strong>Extraer frase incrustada (Regla de Oro L1.6):</strong> Haz clic en la primera y última palabra a extraer debajo dejando «…».</span>
          <div style="display:flex; gap:6px;">
            ${extractState.startIdx !== null ? `<button type="button" class="st-btn success st-sm" onclick="PhrasingStudio.confirmExtract()">✓ Extraer selección</button>` : ''}
            <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.toggleExtractMode(null)">Cancelar</button>
          </div>
        </div>
      `;
    }

    let walkNote = '';
    if (state.mode === 'autopilot') {
      walkNote += `
        <div class="st-action-banner" style="margin-bottom:10px;">
          <span>🤖 <strong>Demostración Completa por IA:</strong> Genera automáticamente los 5 pases para <strong>${esc(state.passageRef)}</strong>.</span>
          <div style="display:flex; gap:6px;">
            <button type="button" class="st-btn success st-sm" onclick="PhrasingStudio.runFullAiAutopilot()" ${aiBusy ? 'disabled' : ''}>
              ${aiBusy ? '⏳ Procesando…' : '▶ Ejecutar Proceso Completo con IA'}
            </button>
            <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.goToPass(0)">Cambiar pasaje</button>
          </div>
        </div>
      `;
    }
    if (state.walkthroughNotes && state.currentPass <= 5) {
      const key = state.currentPass === 4 ? (state.subStage4 === 'genitives' ? 'pass4b' : 'pass4a') : ('pass' + state.currentPass);
      if (state.walkthroughNotes[key]) {
        walkNote += `
          <div class="st-walkthrough-box">
            <strong>🎓 Explicación Docente de este Pase (${esc(state.passageRef)}):</strong>
            <div>${esc(state.walkthroughNotes[key])}</div>
          </div>
        `;
      }
    }

    const verseSelectorInline = (state.currentPass >= 1 && state.currentPass <= 4 && state.verses.length > 1) ? `
      <div class="st-verse-inline">
        <span class="st-ribbon-label">Versículo</span>
        <button type="button" class="st-v-pill ${state.activeVerse === 'all' ? 'active' : ''}" onclick="PhrasingStudio.setActiveVerse('all')">Todos (${esc(state.verses[0].verse)}–${esc(state.verses[state.verses.length - 1].verse)})</button>
        ${state.verses.map(v => `
          <button type="button" class="st-v-pill ${state.activeVerse === v.verse ? 'active' : ''}" onclick="PhrasingStudio.setActiveVerse('${esc(v.verse)}')">v.${esc(v.verse)}</button>
        `).join('')}
        ${state.activeVerse !== 'all' && state.currentPass >= 2 ? `
          <label class="st-switch ${state.showPrevContext ? 'on' : ''}" title="Mostrar versículos previos como contexto de anclaje">
            <input type="checkbox" ${state.showPrevContext ? 'checked' : ''} onchange="PhrasingStudio.togglePrevContext(this.checked)" /> Contexto previo
          </label>
        ` : ''}
      </div>
    ` : '';

    const genTotalCount = state.lines.filter(l => l.type === 'Genitive').length;
    const subTotalCount = state.lines.filter(l => ((l.indent || 0) > 0 || !!l.anchorId) && l.type !== 'Genitive' && l.type !== 'Relative' && !l.isList).length;
    const pass4FilterInline = state.currentPass === 4 ? `
      <div class="st-verse-inline" style="margin-top:2px;">
        <span class="st-ribbon-label">Vista</span>
        <button type="button" class="st-v-pill ${state.subStage4 === 'all' ? 'active' : ''}" onclick="PhrasingStudio.setSubStage4('all')">Todas (27 + 19)</button>
        <button type="button" class="st-v-pill ${state.subStage4 === 'rels' ? 'active' : ''}" onclick="PhrasingStudio.setSubStage4('rels')">🟨 Subordinadas (${subTotalCount})</button>
        <button type="button" class="st-v-pill ${state.subStage4 === 'genitives' ? 'active' : ''}" onclick="PhrasingStudio.setSubStage4('genitives')">🟦 Genitivos (${genTotalCount})</button>
      </div>
    ` : '';

    const coachBtns = `
      <div class="st-canvas-toolbar st-exec-canvas-bar">
        <div class="st-canvas-bar-left">
          ${verseSelectorInline}
          ${pass4FilterInline}
          <div class="st-canvas-tip">
            ${state.currentPass === 1 ? '💡 Pasa entre palabras y pulsa <strong>|</strong> para dividir, o usa <strong>Clic derecho</strong> → Strong / Notas.' : ''}
            ${state.currentPass === 2 ? '💡 Usa <strong>◀ / ▶</strong> para sangrar subordinadas y <strong>☰</strong> para alinear listas.' : ''}
            ${state.currentPass === 3 ? '💡 Conecta cada frase a su ancla (🟦 Genitiva, 🟩 Relativa, 🟨 Subordinada) o usa <strong>🔗 Agrupar en 1 flecha</strong> para bloques paralelos.' : ''}
            ${state.currentPass === 4 ? '💡 Etiqueta en una sola vista las <strong>27 Subordinadas (🟨)</strong>, los <strong>19 Genitivos (🟦)</strong> y, si deseas, <strong>Coordinadas (🔗 Puente a Arqueo)</strong>.' : ''}
            ${state.currentPass === 6 ? '⚡ <strong>Vista Integral:</strong> divide con <strong>|</strong>, clasifica los <strong>9 Tipos de Frases</strong>, sangra, conecta flechas y etiqueta 27/19/Coordinadas.' : ''}
          </div>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap; flex-shrink:0;">
          ${(state.currentPass === 3 || state.currentPass === 6) ? `
            <button type="button" class="st-btn ${groupArrowMode ? 'primary' : 'secondary'} st-sm" onclick="PhrasingStudio.startGroupArrow()" title="Seleccionar 2 o más frases paralelas/independientes y unirlas en una sola flecha troncal tipo Biblearc">
              🔗 ${groupArrowMode ? 'Agrupando…' : 'Agrupar en 1 flecha'}
            </button>
          ` : ''}
          ${(state.currentPass >= 1 && state.currentPass <= 4) || state.currentPass === 6 ? `<button type="button" class="st-btn secondary st-sm st-complete-step" onclick="PhrasingStudio.completeCurrentPassOffline()" title="Completar solo lo faltante de este Pase respetando tus elecciones y resaltando posibles errores para tu revisión manual">🧩 Completar ${state.currentPass === 6 ? 'faltantes' : 'Pase ' + state.currentPass}</button>` : ''}
          <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.runOfflineReview()">✅ Revisar (Offline)</button>
          ${(state.mode !== 'offline' || hasAiReady()) ? `
            <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.askAiCoach('hint')" ${aiBusy ? 'disabled' : ''}>💡 Pista IA</button>
            <button type="button" class="st-btn primary st-sm" onclick="PhrasingStudio.askAiCoach('review')" ${aiBusy ? 'disabled' : ''}>${aiBusy ? '⏳…' : '🧑‍🏫 Evaluar IA'}</button>
          ` : ''}
        </div>
      </div>
    `;

    let rowsHtml = '';
    visible.forEach(({ line: ln, isContext }) => {
      const globalIdx = state.lines.indexOf(ln);
      const isSelected = state.selectedLineId === ln.id;
      const effIndent = (showStruct && state.currentPass >= 2) ? (ln.indent || 0) : 0;
      const isAnchorCandidate = pickingAnchorForId && pickingAnchorForId !== ln.id;
      const isGroupPicked = !!(groupArrowMode && groupArrowMode.ids.includes(ln.id));
      const isGroupAnchorCandidate = !!(groupArrowMode && groupArrowMode.stage === 'anchor' && !isGroupPicked);
      const isWordTargetRow = pickingTargetWordForId && (() => {
        const src = state.lines.find(x => x.id === pickingTargetWordForId);
        return src && src.anchorId === ln.id;
      })();

      const dotCls = ln.type === 'Genitive' ? 'blue' : (ln.type === 'Relative' ? 'green' : ((effIndent > 0 || ln.anchorId) ? 'yellow' : ''));
      let diagDot = '';
      if (!isContext && (state.currentPass === 1 || state.currentPass === 6) && window.ExegesisLinguistics) {
        const dRow = getDeepDiagnosis(ln);
        if (dRow && (dRow.goldenRuleAlert || dRow.mismatchAlert)) {
          diagDot = `<span class="st-diag-dot warn" title="${esc(dRow.goldenRuleAlert ? dRow.goldenRuleAlert.message : dRow.mismatchAlert.message)}">!</span>`;
        } else if (dRow && dRow.splitPlan && dRow.splitPlan.segments && dRow.splitPlan.segments.length > 1) {
          diagDot = `<span class="st-diag-dot split" title="Contiene ${dRow.splitPlan.segments.length} sub-frases divisibles (ver panel Diagnóstico)">✂</span>`;
        }
      }

      let railsHtml = '';
      for (let g = 1; g <= effIndent; g++) {
        railsHtml += `<span class="st-indent-rail" style="left:${20 + (g - 1) * 28}px;"></span>`;
      }

      const rowClick = (groupArrowMode && groupArrowMode.stage === 'select' && !isContext)
        ? `PhrasingStudio.toggleGroupArrowLine('${esc(ln.id)}')`
        : (isGroupAnchorCandidate ? `PhrasingStudio.confirmGroupArrowAnchor('${esc(ln.id)}')` : `PhrasingStudio.selectLine('${esc(ln.id)}')`);

      rowsHtml += `
        <div class="st-row ${isSelected ? 'selected' : ''} ${isGroupPicked ? 'group-picked' : ''} ${isContext ? 'is-context' : ''} ${reviewWarnLines[ln.id] ? 'ebi-review-warn-row' : ''}" data-id="${esc(ln.id)}" ${reviewWarnLines[ln.id] ? `title="${esc('⚠️ ' + reviewWarnLines[ln.id])}"` : ''}
          onclick="${rowClick}">
          ${railsHtml}
          <div class="st-row-main" style="padding-left:${34 + effIndent * 28}px;">
            <span class="st-node-dot ${dotCls} ${effIndent === 0 && state.currentPass >= 2 ? 'main-dot' : ''}"></span>
            <span class="st-v-tag">v.${esc(ln.verse)}</span>
            ${diagDot}
            ${showStruct && ln.isExtracted ? '<span class="st-badge extracted">Extraída</span>' : ''}
            ${showStruct && state.currentPass >= 2 && ln.isList ? '<span class="st-badge list-b">☰ Lista</span>' : ''}
            <div class="st-phrase-text">${renderPhraseWords(ln, isContext, isWordTargetRow)}</div>
            ${showStruct ? renderInlineBadges(ln) : ''}
          </div>
          ${!isContext ? `<div class="st-row-controls" onclick="event.stopPropagation()">${renderRowControls(ln, globalIdx, isAnchorCandidate)}</div>` : (
            isGroupAnchorCandidate
              ? `<div class="st-row-controls" onclick="event.stopPropagation()"><button type="button" class="st-btn success st-xs" onclick="PhrasingStudio.confirmGroupArrowAnchor('${esc(ln.id)}')">⚓ Anclar bloque aquí (v.${esc(ln.verse)})</button></div>`
              : (isAnchorCandidate ? `<div class="st-row-controls" onclick="event.stopPropagation()"><button type="button" class="st-btn success st-xs" onclick="PhrasingStudio.selectAnchorTarget('${esc(ln.id)}')">⚓ Anclar aquí (v.${esc(ln.verse)})</button></div>` : '')
          )}
        </div>
      `;
    });

    const autoToastHtml = lastAutoNotice ? `
      <div class="st-action-banner" style="margin-bottom:8px; border-color:${lastAutoNotice.tone === 'warn' ? '#d97706' : '#16a34a'}; background:${lastAutoNotice.tone === 'warn' ? 'rgba(245,158,11,0.08)' : 'rgba(22,163,74,0.08)'};">
        <span style="font-size:0.83rem;">${esc(lastAutoNotice.text)}</span>
        <button type="button" class="st-btn secondary st-xs" onclick="PhrasingStudio.dismissAutoNotice()" title="Cerrar aviso">✕</button>
      </div>
    ` : '';

    return `
      ${walkNote}
      ${banner}
      ${autoToastHtml}
      ${coachBtns}
      <div class="st-canvas-box" id="studio-canvas-rows">
        <svg id="studio-arrows-svg" class="st-arrows-svg"></svg>
        ${rowsHtml}
      </div>
    `;
  }

  function renderPhraseWords(ln, isContext, isWordTargetRow) {
    if (editingTextLineId === ln.id) {
      return `
        <span style="display:inline-flex;gap:5px;align-items:center;min-width:260px;" onclick="event.stopPropagation()">
          <input type="text" id="st-edit-ln-inp" class="st-input" style="padding:3px 7px;font-size:0.88rem;" value="${esc(ln.text)}"
            onkeydown="if(event.key==='Enter') PhrasingStudio.saveInlineLineText('${esc(ln.id)}', this.value); if(event.key==='Escape') PhrasingStudio.cancelEditLine();" />
          <button type="button" class="st-btn success st-xs" onclick="PhrasingStudio.saveInlineLineText('${esc(ln.id)}', document.getElementById('st-edit-ln-inp').value)">✓</button>
        </span>
      `;
    }

    const words = (ln.text || '').trim().split(/\s+/).filter(Boolean);
    const wm = ensureWordMarks(ln);
    const showGrammar = Boolean(state.lenses && state.lenses.grammar);
    const showNotes = !state.lenses || state.lenses.notes;

    if (isWordTargetRow) {
      return words.map(w => {
        const clean = w.replace(/^[,.;:!?«"“‘'(\[]+|[,.;:!?»"”’')\]]+$/g, '');
        return `<button type="button" class="st-word-pick" onclick="event.stopPropagation(); PhrasingStudio.selectTargetWord('${esc(clean)}')">${esc(w)}</button>`;
      }).join(' ');
    }

    if (extractState && extractState.lineId === ln.id) {
      const s = extractState.startIdx !== null ? Math.min(extractState.startIdx, extractState.endIdx) : -1;
      const e = extractState.startIdx !== null ? Math.max(extractState.startIdx, extractState.endIdx) : -1;
      return words.map((w, i) => {
        const inSel = i >= s && i <= e;
        return `<button type="button" class="st-word-pick ${inSel ? 'sel' : ''}" onclick="event.stopPropagation(); PhrasingStudio.clickExtractWord('${esc(ln.id)}', ${i})">${esc(w)}</button>`;
      }).join(' ');
    }

    const targetedWords = new Set(
      (!state.lenses || state.lenses.structure)
        ? state.lines.filter(other => other.anchorId === ln.id && other.targetWord).map(other => other.targetWord.toLowerCase())
        : []
    );

    const canSplitBetweenWords = (state.currentPass === 1 || state.currentPass === 6) && !isContext;

    return words.map((w, i) => {
      const splitBtn = (canSplitBetweenWords && i > 0)
        ? `<span class="st-split-gap" title="Clic para dividir nueva frase aquí" onclick="event.stopPropagation(); PhrasingStudio.splitLineAtWord('${esc(ln.id)}', ${i})"><span class="st-split-bar"></span></span>`
        : (i > 0 ? ' ' : '');

      const m = wm[i];
      const cleanLow = w.replace(/^[,.;:!?«"“‘'(\[]+|[,.;:!?»"”’')\]]+$/g, '').toLowerCase();
      const isTargetNoun = state.currentPass >= 3 && targetedWords.has(cleanLow);

      let styleStr = '';
      let cls = 'st-word-token';
      if (activeBrush && !isContext) cls += ' brush-ready';
      if (isTargetNoun) cls += ' st-target-noun';
      if (m && m.color && showGrammar) {
        const darkTxt = (m.color.toLowerCase() === '#eab308' || m.color.toLowerCase() === '#ffc107');
        styleStr += `background:${m.color};color:${darkTxt ? '#0f172a' : '#ffffff'};padding:1px 5px;border-radius:4px;font-weight:600;`;
      }
      if (m && m.note && showNotes) {
        cls += ' has-word-note';
      }

      const noteAttr = (m && m.note && showNotes)
        ? `onmouseenter="PhrasingStudio.showHoverNote(event, '${esc(m.note)}')" onmouseleave="PhrasingStudio.hideHoverNote()"`
        : '';

      return `${splitBtn}<span class="${cls}" style="${styleStr}" ${noteAttr}
        onclick="PhrasingStudio.onWordClick(event, '${esc(ln.id)}', ${i})"
        oncontextmenu="PhrasingStudio.onWordContextMenu(event, '${esc(ln.id)}', ${i}, '${esc(w)}')">${esc(w)}${m && m.note && showNotes ? '<sup class="st-note-dot">✦</sup>' : ''}</span>`;
    }).join('');
  }

  function renderInlineBadges(ln) {
    let b = '';
    const pt = K.getPhraseType(ln.type);
    if (pt && state.currentPass !== 6) {
      b += `<span class="st-type-pill" style="border-color:${pt.color}; color:${pt.color}; background:${pt.color}14;">${esc(pt.es)}</span>`;
    }
    if ((state.currentPass >= 3) && ln.targetWord && (ln.type === 'Genitive' || ln.type === 'Relative')) {
      const cls = ln.type === 'Relative' ? 'green' : 'blue';
      b += `<span class="st-rel-pill ${cls}">→ «${esc(ln.targetWord)}»</span>`;
    }
    if (state.currentPass >= 4 && state.currentPass !== 6) {
      if (ln.type === 'Genitive' && ln.genRel) {
        const g = K.getGenitive(ln.genRel);
        b += `<span class="st-rel-pill gen">🟦 Gen: ${esc(g ? g.es.replace(/^\d+\.\s*/, '') : ln.genRel)}</span>`;
      } else if (ln.rel) {
        const r = K.getRelationship(ln.rel);
        const suf = getBranchIndexSuffix(ln);
        if (r && r.isCoordinate) {
          b += `<span class="st-rel-pill coord">🔗 ${esc(r.es)}</span>`;
        } else {
          b += `<span class="st-rel-pill">🟨 ${esc(r ? r.es : ln.rel)}${esc(suf)}</span>`;
        }
      }
    }
    return b;
  }

  function renderRowControls(ln, globalIdx, isAnchorCandidate) {
    if (groupArrowMode) {
      const gPos = groupArrowMode.ids.indexOf(ln.id);
      if (groupArrowMode.stage === 'select') {
        return `<button type="button" class="st-btn ${gPos >= 0 ? 'primary' : 'secondary'} st-xs" onclick="PhrasingStudio.toggleGroupArrowLine('${esc(ln.id)}')">
          ${gPos >= 0 ? `☑️ Rama #${gPos + 1}` : '☐ Incluir'}
        </button>`;
      }
      if (gPos >= 0) return `<span class="st-rel-pill coord">Rama #${gPos + 1}</span>`;
      return `<button type="button" class="st-btn success st-xs" onclick="PhrasingStudio.confirmGroupArrowAnchor('${esc(ln.id)}')">⚓ Anclar bloque aquí</button>`;
    }

    if (isAnchorCandidate) {
      return `<button type="button" class="st-btn success st-xs" onclick="PhrasingStudio.selectAnchorTarget('${esc(ln.id)}')">⚓ Anclar aquí</button>`;
    }

    if (state.currentPass === 1) {
      const pt = K.getPhraseType(ln.type);
      const opts = K.PHRASE_TYPES.map(t => `<option value="${t.id}" ${ln.type === t.id ? 'selected' : ''}>${esc(t.es)}</option>`).join('');
      return `
        <select class="st-sel" style="${pt ? `border-color:${pt.color};color:${pt.color};font-weight:700;` : ''}" onchange="PhrasingStudio.setLineField('${esc(ln.id)}', 'type', this.value)">
          <option value="">-- 9 Tipos de Frases --</option>
          ${opts}
        </select>
        <button type="button" class="st-btn secondary st-xs" onclick="PhrasingStudio.toggleExtractMode('${esc(ln.id)}')" title="Extraer frase incrustada dejando «…»">📤 Extraer</button>
        ${globalIdx > 0 ? `<button type="button" class="st-btn secondary st-xs" onclick="PhrasingStudio.mergeWithPrev('${esc(ln.id)}')" title="Unir con la frase superior">⤴ Unir</button>` : ''}
      `;
    }

    if (state.currentPass === 2) {
      return `
        <button type="button" class="st-btn secondary st-xs" onclick="PhrasingStudio.changeIndent('${esc(ln.id)}', -1)" ${(ln.indent || 0) <= 0 ? 'disabled' : ''}>◀</button>
        <span style="font-size:0.75rem; min-width:36px; text-align:center;">Niv.${ln.indent || 0}</span>
        <button type="button" class="st-btn secondary st-xs" onclick="PhrasingStudio.changeIndent('${esc(ln.id)}', 1)">▶</button>
        ${(ln.indent || 0) > 0 ? `<button type="button" class="st-btn ${ln.isList ? 'primary' : 'secondary'} st-xs" onclick="PhrasingStudio.toggleListMember('${esc(ln.id)}')">☰ Lista</button>` : '<span class="st-main-tag">Principal</span>'}
      `;
    }

    if (state.currentPass === 3) {
      if (ln.isList) {
        return `
          <span style="font-size:0.75rem; opacity:0.8;">☰ Lista</span>
          <button type="button" class="st-btn secondary st-xs" onclick="PhrasingStudio.toggleListMember('${esc(ln.id)}')">Quitar</button>
        `;
      }
      const anchorIdx = ln.anchorId ? state.lines.findIndex(x => x.id === ln.anchorId) : -1;
      const arrowIcon = ln.type === 'Genitive' ? '🟦' : (ln.type === 'Relative' ? '🟩' : '🟨');
      const isMain = (ln.indent || 0) === 0;
      return `
        ${isMain && !ln.anchorId ? '<span class="st-main-tag">Principal</span>' : ''}
        <button type="button" class="st-btn ${ln.anchorId ? 'secondary' : (isMain ? 'secondary' : 'primary')} st-xs" onclick="PhrasingStudio.startPickAnchor('${esc(ln.id)}')" title="${isMain ? 'Conectar opcionalmente a un ancla (p. ej. bloque hacia conclusión)' : 'Elegir frase ancla'}">
          ${arrowIcon} ${anchorIdx >= 0 ? `Ancla #${anchorIdx + 1}` : 'Conectar'}
        </button>
        ${(ln.type === 'Genitive' || ln.type === 'Relative') && ln.anchorId ? `
          <button type="button" class="st-btn secondary st-xs" onclick="PhrasingStudio.pickWordFor('${esc(ln.id)}')">Sustantivo</button>
        ` : ''}
        ${ln.anchorId ? `<button type="button" class="st-btn secondary st-xs" onclick="PhrasingStudio.clearAnchor('${esc(ln.id)}')" title="Quitar flecha">✕</button>` : ''}
      `;
    }

    if (state.currentPass === 4) {
      // Pase 4 UNIFICADO: 19 Genitivos + 27 Subordinadas + 3 Coordinadas (Puente a Arqueo) en una sola pantalla
      if (state.subStage4 === 'genitives' && ln.type !== 'Genitive') {
        return `<span style="font-size:0.73rem; opacity:0.55;">No es Genitiva</span>`;
      }
      if (state.subStage4 === 'rels' && ln.type === 'Genitive') {
        return `<span style="font-size:0.73rem; color:#2563eb; opacity:0.8;">🟦 Genitiva</span>`;
      }
      if (ln.type === 'Genitive') {
        return renderGenitiveSelect(ln, false);
      }
      return renderSubordinateSelect(ln, false);
    }

    // PASE 6: VISTA INTEGRAL LIBRE (TODO EN UNO)
    if (state.currentPass === 6) {
      const pt = K.getPhraseType(ln.type);
      const typeOpts = K.PHRASE_TYPES.map(t => `<option value="${t.id}" ${ln.type === t.id ? 'selected' : ''}>${esc(t.es)}</option>`).join('');
      let relControl = '';
      if (ln.type === 'Genitive') {
        relControl = renderGenitiveSelect(ln, true);
      } else if (ln.type === 'Relative') {
        relControl = `<span class="st-rel-pill green">🟩 Relativa</span>`;
      } else {
        relControl = renderSubordinateSelect(ln, true);
      }

      return `
        <button type="button" class="st-btn secondary st-xs" onclick="PhrasingStudio.changeIndent('${esc(ln.id)}', -1)" ${(ln.indent || 0) <= 0 ? 'disabled' : ''} title="Menos sangría">◀</button>
        <button type="button" class="st-btn secondary st-xs" onclick="PhrasingStudio.changeIndent('${esc(ln.id)}', 1)" title="Sangrar subordinada">▶</button>
        <select class="st-sel st-sel-compact" style="${pt ? `border-color:${pt.color};color:${pt.color};font-weight:700;` : ''}" onchange="PhrasingStudio.setLineField('${esc(ln.id)}', 'type', this.value)">
          <option value="">- Tipo (9) -</option>
          ${typeOpts}
        </select>
        ${relControl}
        <button type="button" class="st-btn secondary st-xs" onclick="PhrasingStudio.startPickAnchor('${esc(ln.id)}')" title="Conectar o cambiar frase ancla de la flecha">⚓</button>
        <button type="button" class="st-btn secondary st-xs" onclick="PhrasingStudio.startEditLine('${esc(ln.id)}')" title="Editar texto de esta frase">✎</button>
        <button type="button" class="st-btn secondary st-xs" onclick="PhrasingStudio.addBlankOrSplitLineAfter('${esc(ln.id)}')" title="Añadir línea debajo">➕</button>
        ${globalIdx > 0 ? `<button type="button" class="st-btn secondary st-xs" onclick="PhrasingStudio.mergeWithPrev('${esc(ln.id)}')" title="Unir con la superior">⤴</button>` : ''}
      `;
    }

    return '';
  }

  function renderGenitiveSelect(ln, compact) {
    const commonList = K.GENITIVES_19.filter(g => g.group === 'common');
    const lessList = K.GENITIVES_19.filter(g => g.group !== 'common');
    const fmtOpt = g => {
      const baseLbl = `${g.cleanEs || g.es.replace(/^\d+\.\s*/, '')} (${g.en})`;
      return `<option value="${g.id}" ${ln.genRel === g.id ? 'selected' : ''}>${compact ? '🟦 ' + esc(baseLbl) : esc(baseLbl)}</option>`;
    };
    return `
      <select class="st-sel st-sel-gen ${compact ? 'st-sel-compact' : ''}" onchange="PhrasingStudio.setLineField('${esc(ln.id)}', 'genRel', this.value)" title="Seleccionar relación genitiva (8 Más Comunes + 11 Menos Comunes)">
        <option value="">${compact ? '🟦 Genitivos (19)' : '🟦 -- 19 Genitivos (Más / Menos Comunes) --'}</option>
        <optgroup label="── Más Comunes (8) ──">
          ${commonList.map(fmtOpt).join('')}
        </optgroup>
        <optgroup label="── Menos Comunes (11) ──">
          ${lessList.map(fmtOpt).join('')}
        </optgroup>
      </select>
    `;
  }

  function buildRelPreviewInnerHtml(kind, itemId) {
    if (kind === 'gen') {
      const g = K.getGenitive(itemId) || K.GENITIVES_19[0];
      if (!g) return '';
      const exHtml = g.biblearcEx
        ? `<div class="st-rel-live-ex"><span class="st-rel-live-ex-kicker">Ejemplo</span> ${esc(g.biblearcEx.pre)}<strong class="st-rel-live-hi gen">${esc(g.biblearcEx.hi)}</strong>${esc(g.biblearcEx.post)} <span class="st-rel-live-ref">${esc(g.biblearcEx.ref)}</span></div>`
        : `<div class="st-rel-live-ex"><span class="st-rel-live-ex-kicker">Ejemplo</span> ${esc(g.example || '')}</div>`;
      return `
        <div class="st-rel-live-title gen">${esc((g.cleanEs || g.es).toUpperCase())} <span>(${esc(g.en)})</span></div>
        <div class="st-rel-live-def">${esc(g.summary)}</div>
        <div class="st-rel-live-test"><strong>Prueba:</strong> ${esc(g.diagnosticTest)}</div>
        ${exHtml}
      `;
    }
    const r = K.getRelationship(itemId) || K.RELATIONSHIPS_27[0];
    if (!r) return '';
    const shortEs = r.es.includes(': ') ? r.es.split(': ').slice(1).join(': ') : r.es;
    return `
      <div class="st-rel-live-title core">${esc(shortEs.toUpperCase())} <span>(${esc(r.en)})</span></div>
      <div class="st-rel-live-def">${esc(r.summary)}</div>
      <div class="st-rel-live-test"><strong>Prueba:</strong> ${esc(r.testQuestion)}</div>
      <div class="st-rel-live-ex"><span class="st-rel-live-ex-kicker">Palabras clave</span> ${esc(r.keywordsEs)} <span class="st-rel-live-ref">(${esc(r.keywordsEn)})</span></div>
    `;
  }

  function previewRelDetail(kind, itemId) {
    const box = document.getElementById('st-rel-live-preview');
    if (box) box.innerHTML = buildRelPreviewInnerHtml(kind, itemId);
  }

  function assignRelationFromPanel(lineId, kind, relId) {
    const ln = state.lines.find(l => l.id === lineId);
    if (!ln) return;
    pushUndo();
    if (kind === 'gen') {
      ln.type = 'Genitive';
      ln.rel = '';
      ln.genRel = (ln.genRel === relId) ? '' : relId;
      relPanelTabOverride = 'gen';
    } else {
      if (ln.type === 'Genitive' || !ln.type) ln.type = 'Prepositional';
      ln.genRel = '';
      ln.rel = (ln.rel === relId) ? '' : relId;
      relPanelTabOverride = 'core';
    }
    state.selectedLineId = lineId;
    saveStorage();
    render();
  }

  function clearLineRelation(lineId) {
    const ln = state.lines.find(l => l.id === lineId);
    if (!ln || (!ln.genRel && !ln.rel)) return;
    pushUndo();
    ln.genRel = '';
    ln.rel = '';
    saveStorage();
    render();
  }

  function stepSelectedLine(delta) {
    if (!state.lines || !state.lines.length) return;
    let curIdx = state.selectedLineId ? state.lines.findIndex(l => l.id === state.selectedLineId) : 0;
    if (curIdx < 0) curIdx = 0;
    const nextIdx = Math.max(0, Math.min(state.lines.length - 1, curIdx + delta));
    state.selectedLineId = state.lines[nextIdx].id;
    relPanelTabOverride = null;
    render();
  }

  function renderSideRelationMatrixCard(selLn, liveHint) {
    if (!selLn || (state.currentPass !== 4 && state.currentPass !== 6)) return '';
    const activeTab = relPanelTabOverride || (selLn.type === 'Genitive' ? 'gen' : 'core');
    const curIdx = state.lines.findIndex(l => l.id === selLn.id);
    const hasAnyRel = !!(selLn.genRel || selLn.rel);

    let pillsHtml = '';
    let initialPreviewHtml = '';

    if (activeTab === 'gen') {
      const commonList = K.GENITIVES_19.filter(g => g.group === 'common');
      const lessList = K.GENITIVES_19.filter(g => g.group !== 'common');
      const renderGenPill = g => {
        const isAct = selLn.genRel === g.id;
        const isSug = liveHint && liveHint.suggestedGen === g.id && !selLn.genRel;
        const lbl = g.cleanEs || g.es.replace(/^\d+\.\s*/, '');
        return `<button type="button" class="st-rel-pill-btn gen ${isAct ? 'active' : ''} ${isSug ? 'suggested' : ''}"
          title="${esc(lbl)} (${esc(g.en)})"
          onmouseenter="PhrasingStudio.previewRelDetail('gen', '${g.id}')"
          onfocus="PhrasingStudio.previewRelDetail('gen', '${g.id}')"
          onclick="PhrasingStudio.assignRelationFromPanel('${esc(selLn.id)}', 'gen', '${g.id}')">${esc(lbl)}${isSug ? ' ★' : ''}</button>`;
      };
      pillsHtml = `
        <div class="st-rel-group-lbl">Más Comunes <span>(Most Common · 8)</span></div>
        <div class="st-rel-pill-grid">${commonList.map(renderGenPill).join('')}</div>
        <div class="st-rel-group-lbl" style="margin-top:8px;">Menos Comunes <span>(Less Common · 11)</span></div>
        <div class="st-rel-pill-grid">${lessList.map(renderGenPill).join('')}</div>
      `;
      const defaultGenId = selLn.genRel || (liveHint && liveHint.suggestedGen) || 'Attributed';
      initialPreviewHtml = buildRelPreviewInnerHtml('gen', defaultGenId);
    } else {
      const pt = K.getPhraseType(selLn.type);
      const allowedSet = (pt && Array.isArray(pt.allowedRels) && pt.allowedRels.length) ? new Set(pt.allowedRels) : null;
      const famReit = K.RELATIONSHIPS_27.filter(r => r.family === 'reiteracion');
      const famDist = K.RELATIONSHIPS_27.filter(r => r.family === 'distinta');
      const famCont = K.RELATIONSHIPS_27.filter(r => r.family === 'contraria');
      const renderCorePill = r => {
        const isAct = selLn.rel === r.id;
        const isSug = liveHint && liveHint.suggestedRel === r.id && !selLn.rel;
        const isDim = allowedSet && !allowedSet.has(r.id) && !isAct;
        const shortEs = r.es.includes(': ') ? r.es.split(': ').slice(1).join(': ') : r.es;
        return `<button type="button" class="st-rel-pill-btn core ${isAct ? 'active' : ''} ${isSug ? 'suggested' : ''} ${isDim ? 'dim' : ''}"
          title="${esc(r.es)} (${esc(r.en)})"
          onmouseenter="PhrasingStudio.previewRelDetail('core', '${r.id}')"
          onfocus="PhrasingStudio.previewRelDetail('core', '${r.id}')"
          onclick="PhrasingStudio.assignRelationFromPanel('${esc(selLn.id)}', 'core', '${r.id}')">${esc(shortEs)}${isSug ? ' ★' : ''}</button>`;
      };
      pillsHtml = `
        <div class="st-rel-group-lbl fam-reit">Apoyo por Reiteración <span>(15)</span></div>
        <div class="st-rel-pill-grid">${famReit.map(renderCorePill).join('')}</div>
        <div class="st-rel-group-lbl fam-dist" style="margin-top:8px;">Apoyo por Declaración Distinta <span>(11)</span></div>
        <div class="st-rel-pill-grid">${famDist.map(renderCorePill).join('')}</div>
        <div class="st-rel-group-lbl fam-cont" style="margin-top:8px;">Apoyo por Declaración Contraria <span>(1)</span></div>
        <div class="st-rel-pill-grid">${famCont.map(renderCorePill).join('')}</div>
      `;
      const defaultCoreId = selLn.rel || (liveHint && liveHint.suggestedRel) || 'Ground';
      initialPreviewHtml = buildRelPreviewInnerHtml('core', defaultCoreId);
    }

    return `
      <div class="st-side-box st-rel-matrix-card">
        <div class="st-rel-matrix-top">
          <div class="st-rel-tabs" role="tablist" aria-label="Categorías de relaciones DIALS">
            <button type="button" class="st-rel-tab core ${activeTab === 'core' ? 'active' : ''}" onclick="PhrasingStudio.setRelPanelTab('core')">Principales (27)</button>
            <button type="button" class="st-rel-tab gen ${activeTab === 'gen' ? 'active' : ''}" onclick="PhrasingStudio.setRelPanelTab('gen')">Genitivos (19)</button>
          </div>
          <div class="st-rel-line-nav">
            <button type="button" class="st-rel-nav-btn" onclick="PhrasingStudio.stepSelectedLine(-1)" ${curIdx <= 0 ? 'disabled' : ''} title="Frase anterior">↑</button>
            <button type="button" class="st-rel-nav-btn" onclick="PhrasingStudio.stepSelectedLine(1)" ${curIdx >= state.lines.length - 1 ? 'disabled' : ''} title="Siguiente frase">↓</button>
          </div>
        </div>
        <div class="st-rel-matrix-body">
          ${pillsHtml}
        </div>
        <div id="st-rel-live-preview" class="st-rel-live-card">
          ${initialPreviewHtml}
        </div>
        <div class="st-rel-matrix-foot">
          <button type="button" class="st-rel-clear-btn" onclick="PhrasingStudio.clearLineRelation('${esc(selLn.id)}')" ${hasAnyRel ? '' : 'disabled'}>
            ✕ Limpiar relación
          </button>
          <span class="st-rel-foot-hint">Pasa el cursor para ver ejemplo · Clic para asignar</span>
        </div>
      </div>
    `;
  }

  function formatRelOptionLabel(r, availableIdsSet) {
    if (!r.parent) return r.es;
    const shortChild = r.es.includes(': ') ? r.es.split(': ').slice(1).join(': ') : r.es;
    // Si su padre está justo arriba en el mismo bloque, indentar visualmente con espacio fijo + ↳
    if (!availableIdsSet || availableIdsSet.has(r.parent)) {
      return `\u00A0\u00A0\u00A0↳ ${shortChild}`;
    }
    const parentObj = K.getRelationship(r.parent);
    const parentShort = parentObj ? parentObj.es.split(' ')[0] : '';
    return `${parentShort ? parentShort + ' ▸ ' : ''}${shortChild}`;
  }

  function renderCoordinateSelect(ln, compact) {
    const coords = K.COORDINATE_3 || [];
    if (!coords.length) return '';
    return `
      <select class="st-sel st-sel-coord ${compact ? 'st-sel-compact' : ''}" onchange="PhrasingStudio.setLineField('${esc(ln.id)}', 'rel', this.value)" title="Opcional: relación coordinada (Puente a Arqueo / Paso 3)">
        <option value="">${compact ? '🔗 Coord.' : '🔗 Coordinada (opcional)'}</option>
        ${coords.map(c => `<option value="${c.id}" ${ln.rel === c.id ? 'selected' : ''}>🔗 ${esc(c.es)}</option>`).join('')}
      </select>
    `;
  }

  function renderSubordinateSelect(ln, compact) {
    if (ln.type === 'Genitive') return renderGenitiveSelect(ln, compact);
    if (ln.type === 'Relative') return `<span style="font-size:0.75rem; color:#16a34a; font-weight:600;">🟩 Relativa</span>`;

    const isMainUnanchored = (ln.indent || 0) === 0 && !ln.anchorId;
    if (isMainUnanchored) {
      const looksCoord = ln.type === 'Conjunction' || /^(y|e|ni|o|u|and|or|nor)\b/i.test((ln.text || '').trim()) || !!(ln.rel && K.getCoordinate && K.getCoordinate(ln.rel));
      if (looksCoord) {
        return `<span class="st-main-tag">Principal</span>${renderCoordinateSelect(ln, true)}`;
      }
      return `<span class="st-main-tag">Principal</span>`;
    }

    if (ln.isList) {
      return `<span style="font-size:0.74rem; opacity:0.8;">☰ Lista</span>${renderCoordinateSelect(ln, true)}`;
    }

    const pt = K.getPhraseType(ln.type);
    const recSet = new Set(pt ? pt.allowedRels : []);
    const recommended = K.RELATIONSHIPS_27.filter(r => recSet.has(r.id));
    const fam1 = K.RELATIONSHIPS_27.filter(r => r.family === 'distinta');
    const fam2 = K.RELATIONSHIPS_27.filter(r => r.family === 'reiteracion');
    const fam3 = K.RELATIONSHIPS_27.filter(r => r.family === 'contraria');
    const coords = K.COORDINATE_3 || [];

    return `
      <select class="st-sel ${compact ? 'st-sel-compact' : ''}" onchange="PhrasingStudio.setLineField('${esc(ln.id)}', 'rel', this.value)">
        <option value="">${compact ? '🟨 27 Relaciones' : '🟨 -- 27 Relaciones Subordinadas --'}</option>
        ${recommended.length ? `<optgroup label="⭐ Recomendadas (${esc(pt.es)})">
          ${recommended.map(r => `<option value="${r.id}" ${ln.rel === r.id ? 'selected' : ''}>${esc(formatRelOptionLabel(r, recSet))}</option>`).join('')}
        </optgroup>` : ''}
        <optgroup label="1. Declaración Distinta (11)">
          ${fam1.map(r => `<option value="${r.id}" ${ln.rel === r.id ? 'selected' : ''}>${esc(formatRelOptionLabel(r))}</option>`).join('')}
        </optgroup>
        <optgroup label="2. Reiteración (15)">
          ${fam2.map(r => `<option value="${r.id}" ${ln.rel === r.id ? 'selected' : ''}>${esc(formatRelOptionLabel(r))}</option>`).join('')}
        </optgroup>
        <optgroup label="3. Declaración Contraria (1)">
          ${fam3.map(r => `<option value="${r.id}" ${ln.rel === r.id ? 'selected' : ''}>${esc(formatRelOptionLabel(r))}</option>`).join('')}
        </optgroup>
        ${coords.length ? `<optgroup label="4. Coordinadas — Puente a Arqueo / Paso 3 (3)">
          ${coords.map(c => `<option value="${c.id}" ${ln.rel === c.id ? 'selected' : ''}>🔗 ${esc(c.es)}</option>`).join('')}
        </optgroup>` : ''}
      </select>
    `;
  }

  function renderPass5Savor() {
    const mainLines = state.lines.filter(l => (l.indent || 0) === 0);
    return `
      <div class="st-card" style="margin-bottom:16px;">
        <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px;">
          <h4 style="margin:0;">📊 Diagrama Completo, Cromatismo y Bosquejo (${esc(state.passageRef)})</h4>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" class="st-btn primary st-sm" onclick="PhrasingStudio.exportDocument('png')">📸 Exportar PNG</button>
            <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.exportDocument('pdf-portrait')">📄 PDF Vertical</button>
            <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.copyPlainDiagram()">📋 Copiar texto</button>
            <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.exportJson()">⬇ JSON</button>
            <button type="button" class="st-btn success st-sm" onclick="PhrasingStudio.saveCurrentStudyToList()">💾 Guardar</button>
          </div>
        </div>

        <div class="st-canvas-box" id="studio-canvas-rows" style="margin-bottom:14px;">
          <svg id="studio-arrows-svg" class="st-arrows-svg"></svg>
          ${state.lines.map(ln => {
            const effIndent = (!state.lenses || state.lenses.structure) ? (ln.indent || 0) : 0;
            const dotCls = ln.type === 'Genitive' ? 'blue' : (ln.type === 'Relative' ? 'green' : (effIndent > 0 ? 'yellow' : ''));
            return `
              ${(ln.indent || 0) === 0 ? `
                <div class="st-outline-row">
                  <input type="text" value="${esc(ln.outline || '')}" placeholder="+ Encabezado de bosquejo para esta proposición principal (opcional)..."
                    onchange="PhrasingStudio.setLineField('${esc(ln.id)}', 'outline', this.value)" />
                </div>
              ` : ''}
              <div class="st-row ${state.selectedLineId === ln.id ? 'selected' : ''}" data-id="${esc(ln.id)}" onclick="PhrasingStudio.selectLine('${esc(ln.id)}')">
                <div class="st-row-main" style="padding-left:${34 + effIndent * 28}px;">
                  <span class="st-node-dot ${dotCls} ${effIndent === 0 ? 'main-dot' : ''}"></span>
                  <span class="st-v-tag">v.${esc(ln.verse)}</span>
                  <div class="st-phrase-text">${renderPhraseWords(ln, false, false)}</div>
                  ${(!state.lenses || state.lenses.structure) ? renderInlineBadges(ln) : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
          <label class="st-lbl" style="margin:0;">🎯 Idea Exegética Central del Pasaje (${mainLines.length} proposición${mainLines.length === 1 ? '' : 'es'} principal${mainLines.length === 1 ? '' : 'es'} en margen izquierdo)</label>
          ${collectWordNotesForSavor().length ? `<button type="button" class="st-btn secondary st-xs" onclick="PhrasingStudio.sendWordNotesToSavor('mainIdea')" title="Insertar tus notas de palabras sin duplicar">📥 Insertar notas (${collectWordNotesForSavor().length})</button>` : ''}
        </div>
        <textarea class="st-input" rows="2" placeholder="Resume en una sola oración el argumento central del autor..."
          onchange="PhrasingStudio.setSavorField('mainIdea', this.value)">${esc(state.savor.mainIdea || '')}</textarea>
      </div>

      <div class="st-card">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
          <h4 style="margin:0;">🍽️ Saborear la Palabra: Cabeza, Corazón y Manos (Sincronizado con Paso 5.2)</h4>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            ${collectWordNotesForSavor().length ? `<button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.sendWordNotesToSavor('head')" title="Insertar notas de palabras en Cabeza (La Mente) sin duplicar">📥 Insertar notas en Cabeza (${collectWordNotesForSavor().length})</button>` : ''}
            <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.runOfflineReview()">✅ Revisar Aplicación</button>
            ${hasAiReady() ? `<button type="button" class="st-btn primary st-sm" onclick="PhrasingStudio.askAiCoach('review')" ${aiBusy ? 'disabled' : ''}>🧑‍🏫 Retroalimentación Pastoral IA</button>` : ''}
          </div>
        </div>
        <div class="st-hhh-grid">
          <div class="st-hhh-box">
            <h5>🧠 Cabeza (La Mente)</h5>
            <p class="st-hhh-q">¿Qué verdades o doctrinas enseña este pasaje sobre Dios, Cristo, el evangelio o nosotros?</p>
            <textarea class="st-input" rows="4" placeholder="Escribe lo que Dios enseña a tu mente..."
              onchange="PhrasingStudio.setSavorField('head', this.value)">${esc(state.savor.head || '')}</textarea>
          </div>
          <div class="st-hhh-box">
            <h5>❤️ Corazón (Los Afectos)</h5>
            <p class="st-hhh-q">¿Qué afectos despierta este texto (gratitud, asombro, gozo, quebrantamiento, confianza)?</p>
            <textarea class="st-input" rows="4" placeholder="Escribe tu respuesta de adoración u oración..."
              onchange="PhrasingStudio.setSavorField('heart', this.value)">${esc(state.savor.heart || '')}</textarea>
          </div>
          <div class="st-hhh-box">
            <h5>🤲 Manos (La Voluntad)</h5>
            <p class="st-hhh-q">¿Qué paso concreto de obediencia practicaré hoy por el poder del Espíritu?</p>
            <textarea class="st-input" rows="4" placeholder="Escribe aplicaciones concretas en primera persona..."
              onchange="PhrasingStudio.setSavorField('hands', this.value)">${esc(state.savor.hands || '')}</textarea>
          </div>
        </div>
      </div>
    `;
  }

  function renderWordContextMenu() {
    if (!ctxState) return '';
    const isOT = state.bibleMeta && state.bibleMeta.testament === 'AT';
    const ctxLn = state.lines.find(l => l.id === ctxState.lineId);
    return `
      <div class="st-ctx-backdrop" onclick="PhrasingStudio.closeCtxMenu()">
        <div class="st-ctx-menu" style="left:${ctxState.x}px; top:${ctxState.y}px;" onclick="event.stopPropagation()">
          <div class="st-ctx-head">«${esc(ctxState.cleanWord)}»</div>
          <div style="font-size:0.68rem;font-weight:700;opacity:0.7;padding:2px 8px 4px;">Tipo de esta Frase (9 Tipos DIALS):</div>
          <div class="st-ctx-colors">
            ${(K.PHRASE_TYPES || []).map(pt => `<button type="button" class="st-ctx-dot" style="background:${pt.color};${ctxLn && ctxLn.type === pt.id ? 'outline:2px solid #0f172a;outline-offset:1px;' : ''}" title="${esc(pt.es)}" onclick="PhrasingStudio.setLineField('${esc(ctxState.lineId)}', 'type', '${pt.id}'); PhrasingStudio.closeCtxMenu();"></button>`).join('')}
            <button type="button" class="st-ctx-dot eraser" title="Quitar Tipo de Frase" onclick="PhrasingStudio.setLineField('${esc(ctxState.lineId)}', 'type', ''); PhrasingStudio.closeCtxMenu();">✕</button>
          </div>
          <button type="button" class="st-ctx-item" onclick="PhrasingStudio.openConcordanceInLexicon('${esc(ctxState.cleanWord)}', '${esc(ctxState.lineId)}')">📖 Concordancia &amp; Strong aquí (Léxico)</button>
          <button type="button" class="st-ctx-item" onclick="PhrasingStudio.openWordStrong('${esc(ctxState.cleanWord)}')">🔍 Buscar ${isOT ? 'Hebreo' : 'Griego'} Strong (LogosKlogos)</button>
          <button type="button" class="st-ctx-item" onclick="PhrasingStudio.openChapterInterlinear()">📖 Ver capítulo en Interlineal</button>
          <button type="button" class="st-ctx-item" onclick="PhrasingStudio.analyzeWordInGrammarTab('${esc(ctxState.cleanWord)}')">🔎 Analizar en Búsqueda Gramatical</button>
          <div class="st-ctx-sep"></div>
          <button type="button" class="st-ctx-item" onclick="PhrasingStudio.openNoteEditorFromCtx()">📝 Nota exegética en esta palabra</button>
          ${(window.EBILinguisticsHybrid && typeof window.EBILinguisticsHybrid.isAdmin === 'function' && window.EBILinguisticsHybrid.isAdmin()) ? `
            <button type="button" class="st-ctx-item ebi-ctx-admin-item" onclick="PhrasingStudio.closeCtxMenu(); EBILinguisticsHybrid.openQuickTeachModal('${esc(ctxState.cleanWord)}', 'sustantivo', '${esc(state.passageRef || '')} v.${esc(ctxLn ? ctxLn.verse : '')}')">🧠 Enseñar «${esc(ctxState.cleanWord)}» al motor offline…</button>
          ` : ''}
        </div>
      </div>
    `;
  }

  function renderWordNoteModal() {
    if (!noteEditorState) return '';
    return `
      <div class="st-modal-backdrop" onclick="PhrasingStudio.closeNoteModal()">
        <div class="st-modal" style="max-width:440px;" onclick="event.stopPropagation()">
          <h4 style="margin-top:0;">📝 Nota Exegética sobre «${esc(noteEditorState.cleanWord)}»</h4>
          <textarea id="st-note-textarea" class="st-input" rows="4" placeholder="Ej.: Aoristo indicativo, Genitivo subjetivo, alusión al AT, observación teológica...">${esc(noteEditorState.text)}</textarea>
          <div style="display:flex;justify-content:space-between;gap:8px;margin-top:12px;">
            ${noteEditorState.text ? `<button type="button" class="st-btn secondary st-sm" style="color:#dc2626;" onclick="PhrasingStudio.saveWordNote(true)">🗑️ Eliminar nota</button>` : '<span></span>'}
            <div style="display:flex;gap:8px;">
              <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.closeNoteModal()">Cancelar</button>
              <button type="button" class="st-btn primary st-sm" onclick="PhrasingStudio.saveWordNote(false)">Guardar nota</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderRightPanel(passInfo) {
    const selLn = state.lines.find(l => l.id === state.selectedLineId) || state.lines[0] || null;
    const selIdx = selLn ? state.lines.indexOf(selLn) : -1;
    const prevLn = selIdx > 0 ? state.lines[selIdx - 1] : null;
    const nextLn = (selIdx >= 0 && selIdx + 1 < state.lines.length) ? state.lines[selIdx + 1] : null;
    const deep = selLn ? getDeepDiagnosis(selLn) : null;
    const liveHint = deep || (selLn ? Engine.detectPhraseHint(selLn.text, prevLn, nextLn, selLn) : null);

    let body = '';
    if (state.rightTab === 'learn') {
      if (selLn && state.currentPass >= 1) {
        const pt = K.getPhraseType(selLn.type);
        const sugPt = liveHint ? K.getPhraseType(liveHint.suggestedType) : null;
        const sugRelObj = (liveHint && liveHint.suggestedRel) ? K.getRelationship(liveHint.suggestedRel) : null;
        const sugGenObj = (liveHint && liveHint.suggestedGen) ? K.getGenitive(liveHint.suggestedGen) : null;
        const rel = K.getRelationship(selLn.rel);
        const gen = K.getGenitive(selLn.genRel);
        const canApplySug = !!(liveHint && liveHint.suggestedType && (
          selLn.type !== liveHint.suggestedType ||
          (liveHint.suggestedType === 'Genitive' && liveHint.suggestedGen && !selLn.genRel) ||
          (liveHint.suggestedType !== 'Genitive' && liveHint.suggestedType !== 'Relative' && liveHint.suggestedRel && !selLn.rel)
        ));

        body += `
          <div class="st-side-box highlight st-diag-card">
            <div class="st-diag-head">
              <span class="st-diag-kicker">Frase Seleccionada · v.${esc(selLn.verse)}</span>
              ${liveHint && liveHint.greekHint ? `<span class="st-greek-pill" title="Equivalente aproximado en Griego Koiné">🏛️ ${esc(liveHint.greekHint)}</span>` : ''}
            </div>
            <div class="st-diag-quote">«${esc(selLn.text)}»</div>

            ${deep && deep.mismatchAlert ? `
              <div class="st-alert-box danger">
                <div class="st-alert-title">⚠️ Discrepancia gramatical detectada</div>
                <div class="st-alert-body">${esc(deep.mismatchAlert.message)}</div>
                <button type="button" class="st-btn primary st-xs" style="margin-top:6px;" onclick="PhrasingStudio.applyOfflineSuggestion('${esc(selLn.id)}')">
                  ✓ Corregir a ${esc(sugPt ? sugPt.es : liveHint.suggestedType)}
                </button>
              </div>
            ` : ''}

            ${deep && deep.goldenRuleAlert ? `
              <div class="st-alert-box warn">
                <div class="st-alert-title">📏 Alerta Regla de Oro (L1.6)</div>
                <div class="st-alert-body">${esc(deep.goldenRuleAlert.message)}</div>
                <button type="button" class="st-btn primary st-xs" style="margin-top:6px;" onclick="PhrasingStudio.mergeGoldenRule('${esc(selLn.id)}')">
                  ⤴ Reunir Sujeto y Verbo («${esc(deep.goldenRuleAlert.verbFound)}»)
                </button>
              </div>
            ` : ''}

            ${deep && deep.frontedAlert ? `
              <div class="st-alert-box warn">
                <div class="st-alert-title">📐 Frase Preposicional Antepuesta</div>
                <div class="st-alert-body">${esc(deep.frontedAlert.message)}</div>
                <button type="button" class="st-btn primary st-xs" style="margin-top:6px;" onclick="PhrasingStudio.applyOfflineSplitPlan('${esc(selLn.id)}')">
                  ✂️ Separar frase antepuesta y proposición principal
                </button>
              </div>
            ` : ''}

            ${liveHint ? `
              <div class="st-diag-summary">
                <div class="st-diag-badges">
                  ${sugPt ? `<span class="st-diag-badge" style="border-color:${sugPt.color};color:${sugPt.color};">Sugerido: <strong>${esc(sugPt.es)}</strong></span>` : ''}
                  ${sugRelObj ? `<span class="st-diag-badge rel">🟨 ${esc(sugRelObj.es)}</span>` : ''}
                  ${sugGenObj ? `<span class="st-diag-badge gen">🟦 Gen. ${esc(sugGenObj.es.replace(/^\d+\.\s*/, ''))}</span>` : ''}
                  ${deep && deep.finiteVerbs && deep.finiteVerbs.length ? `<span class="st-diag-badge verb">🟢 Verbo: ${esc(deep.finiteVerbs.join(', '))}</span>` : ''}
                </div>
                <div class="st-diag-reason">${esc(deep ? deep.reason : liveHint.reason)}</div>
                ${canApplySug && !(deep && deep.mismatchAlert) ? `
                  <button type="button" class="st-btn secondary st-xs" style="margin-top:6px;" onclick="PhrasingStudio.applyOfflineSuggestion('${esc(selLn.id)}')">
                    ✓ Aplicar sugerencia offline${sugPt ? ` (${esc(sugPt.es)})` : ''}
                  </button>
                ` : ''}
              </div>
            ` : ''}

            ${deep && deep.interlinearInsight ? `
              <div class="st-inl-diag-box">
                <div class="st-inl-diag-head">
                  <span>🏛️ Evidencia Interlineal (${esc(deep.interlinearInsight.bibleShort)})</span>
                  <span class="st-inl-verdict ${deep.interlinearInsight.hasFiniteVerb ? 'main' : 'sub'}">
                    ${deep.interlinearInsight.hasFiniteVerb ? '● Con Verbo Principal' : (deep.interlinearInsight.hasParticipleOnly ? '↳ Solo Participio (Subord.)' : (deep.interlinearInsight.hasInfinitiveOnly ? '↳ Solo Infinitivo (Subord.)' : '↳ Sin Verbo Finito'))}
                  </span>
                </div>
                ${deep.interlinearInsight.badges && deep.interlinearInsight.badges.length ? `
                  <div class="st-inl-role-list">
                    ${deep.interlinearInsight.badges.map(b => `
                      <span class="st-inl-role-chip role-${esc(b.role)}" title="${esc(b.summary)}${b.strong ? ' · ' + b.strong : ''}">
                        <span>${b.icon}</span>
                        <strong>${esc(b.word)}</strong>
                        <code>${esc(b.code)}</code>
                      </span>
                    `).join('')}
                  </div>
                ` : ''}
                ${deep.interlinearInsight.reason ? `<div class="st-inl-diag-reason">${esc(deep.interlinearInsight.reason)}</div>` : ''}
              </div>
            ` : ''}

            ${deep && deep.genitiveTest ? `
              <div class="st-live-test-box">
                <strong>🧪 Prueba Diagnóstica en Vivo:</strong>
                <div>${esc(deep.genitiveTest)}</div>
              </div>
            ` : ''}

            ${deep && deep.splitPlan && deep.splitPlan.segments && deep.splitPlan.segments.length > 1 && !deep.frontedAlert ? `
              <div class="st-split-card">
                <div class="st-split-head">
                  <strong>✂️ ${deep.splitPlan.segments.length} sub-frases detectadas en esta línea</strong>
                </div>
                <ol class="st-split-list">
                  ${deep.splitPlan.segments.map(seg => `<li><span>${esc(seg.text)}</span></li>`).join('')}
                </ol>
                <button type="button" class="st-btn primary st-xs" onclick="PhrasingStudio.applyOfflineSplitPlan('${esc(selLn.id)}')">
                  ✂️ Dividir en ${deep.splitPlan.segments.length} frases sugeridas
                </button>
              </div>
            ` : ''}

            ${deep && deep.tokens && deep.tokens.length ? `
              <details class="st-morph-details">
                <summary>
                  <span>🔎 Desglose Morfológico (${deep.tokens.filter(t => t.catId).length} palabras)</span>
                  <button type="button" class="st-link-btn" onclick="event.preventDefault(); event.stopPropagation(); if(window.EBIWorkspaceBridge) EBIWorkspaceBridge.sendPassage('mesa-morfologia', 'phrasing')" title="Abrir este pasaje en el Paso 1 · Morfología (9 Colores)">🎨 Ver en Paso 1 →</button>
                </summary>
                <div class="st-morph-chips">
                  ${deep.tokens.filter(t => t.catId).map(t => {
                    const darkTxt = (t.hex && (t.hex.toLowerCase() === '#eab308' || t.hex.toLowerCase() === '#ffc107'));
                    return `<span class="st-morph-chip" title="${esc(t.detail)}" style="border-color:${t.hex};"><span class="st-morph-w" style="background:${t.hex};color:${darkTxt ? '#0f172a' : '#fff'};">${esc(t.clean)}</span><small>${esc(t.catLabel)}</small></span>`;
                  }).join('')}
                </div>
              </details>
            ` : ''}

            ${selLn.note ? `<div class="st-note-chip">👨‍🏫 <strong>Nota:</strong> ${esc(selLn.note)}</div>` : ''}
            ${(() => {
              const mkCtx = window.EBICrossContext?.getMarkupHintsForLine?.(selLn.verse, selLn.text, state.passageRef, state.rawText);
              if (!mkCtx || !mkCtx.hits || !mkCtx.hits.length) return '';
              return `
                <div class="st-side-box" style="margin:8px 0;padding:8px 10px;border-left:3px solid #2563eb;">
                  <div style="font-size:0.76rem;font-weight:800;color:#1d4ed8;margin-bottom:5px;">🔭 Hallazgos de 2. Markup en esta frase (${mkCtx.hits.length})</div>
                  ${mkCtx.hits.slice(0, 4).map(h => `
                    <div style="font-size:0.77rem;margin-bottom:4px;line-height:1.4;">
                      <span style="color:${esc(h.color)};font-weight:700;">${h.icon} ${esc(h.label)}:</span> «${esc(h.text)}»${h.note ? ` — <em>${esc(h.note)}</em>` : ''}
                      ${h.suggestedRel && selLn.type !== 'Genitive' && selLn.type !== 'Relative' && selLn.rel !== h.suggestedRel.id ? `
                        <button type="button" class="st-link-btn" style="margin-left:4px;" onclick="PhrasingStudio.assignRelationFromPanel('${esc(selLn.id)}', 'core', '${esc(h.suggestedRel.id)}')">→ ${esc(h.suggestedRel.es)}</button>
                      ` : ''}
                    </div>
                  `).join('')}
                </div>
              `;
            })()}
            ${pt ? `
              <div class="st-diag-ref">
                <strong>Tipo actual: ${esc(pt.es)}</strong> — ${esc(pt.shortDesc)}<br>
                <button type="button" class="st-link-btn" onclick="PhrasingStudio.jumpToCourseStep(${pt.lessonLink.lessonId}, '${pt.lessonLink.stepNum}')">📖 Ir a ${esc(pt.lessonLink.label)} →</button>
              </div>
            ` : ''}
            ${rel && state.currentPass >= 4 ? `
              <div class="st-diag-ref">
                <strong>🟨 Relación: ${esc(rel.es)} (${esc(rel.en)})</strong><br>
                ${esc(rel.summary)}<br>
                <em>🧪 Prueba:</em> ${esc(rel.testQuestion)}
              </div>
            ` : ''}
            ${gen && state.currentPass >= 4 ? `
              <div class="st-diag-ref">
                <strong>🟦 Genitivo: ${esc(gen.es)}</strong><br>
                ${esc(gen.summary)}<br>
                <em>🧪 Prueba diagnóstica:</em> ${esc(gen.diagnosticTest)}
              </div>
            ` : ''}
          </div>
          ${renderSideRelationMatrixCard(selLn, liveHint)}
        `;
      }

      body += `
        <div class="st-side-box">
          <h4 style="margin:0 0 6px;">${esc(passInfo.title)}</h4>
          <p style="font-size:0.83rem; margin:0 0 10px;">${esc(passInfo.goal)}</p>
          <div style="font-size:0.8rem; font-weight:700; margin-bottom:4px;">📏 Reglas clave:</div>
          <ul style="margin:0 0 10px; padding-left:18px; font-size:0.81rem;">
            ${passInfo.goldenRules.map(r => `<li style="margin-bottom:5px;">${esc(r)}</li>`).join('')}
          </ul>
          <div style="font-size:0.8rem; font-weight:700; margin-bottom:5px;">🔗 Repasar en Curso EQUIP (Paso 2.1):</div>
          <div style="display:flex; flex-wrap:wrap; gap:5px;">
            ${passInfo.lessonLinks.map(lk => `
              <button type="button" class="st-chip-link" onclick="PhrasingStudio.jumpToCourseStep(${lk.lessonId}, '${lk.stepNum}')">📖 ${esc(lk.label)}</button>
            `).join('')}
          </div>
        </div>
      `;

      if (state.instructorRefText) {
        body += `
          <details class="st-side-box">
            <summary style="cursor:pointer; font-weight:700; font-size:0.84rem;">👨‍🏫 Ver Modelo Oficial ESV del Instructor</summary>
            <pre class="st-instructor-pre">${esc(state.instructorRefText)}</pre>
          </details>
        `;
      }
    } else if (state.rightTab === 'grammar') {
      const gramAnalysis = (selLn && window.ExegesisGrammarDB)
        ? window.ExegesisGrammarDB.analyzePhrase(selLn.text)
        : { greekPreps: [], discourseRels: [], expressions: [], morphology: [] };

      const selVerse = selLn ? selLn.verse : (state.activeVerse !== 'all' ? state.activeVerse : (state.verses[0] ? state.verses[0].verse : '1'));
      const quickHits = (inlineGrammarQuery.trim() && window.ExegesisGrammarDB)
        ? window.ExegesisGrammarDB.search(inlineGrammarQuery).slice(0, 5)
        : [];
      const accOpen = (k, def) => (window.EBIConcordance && window.EBIConcordance.isAccOpen) ? window.EBIConcordance.isAccOpen(k, def) : (def ? 'open' : '');
      const xrayCount = (selLn && (gramAnalysis.greekPreps.length + gramAnalysis.discourseRels.length + gramAnalysis.expressions.length)) || 0;
      const words = selLn ? selLn.text.split(/\s+/).map(w => w.replace(/^[,.;:!?«"“‘'(\[]+|[,.;:!?»"”’')\]]+$/g, '')).filter(w => w && w !== '…') : [];

      body += `<div id="ebi-side-acc-root-phrasing" class="ebi-side-acc-root">`;
      body += window.EBIConcordance && window.EBIConcordance.renderSideToolbar ? window.EBIConcordance.renderSideToolbar('phrasing') : '';

      // 1. Búsqueda Gramatical (+ Rayos X Gramatical de la frase)
      body += `
        <details class="ebi-acc-panel" data-acc-key="grammar" ${accOpen('grammar', false)} ontoggle="window.EBIConcordance && EBIConcordance.onAccToggle(this,'grammar')">
          <summary class="ebi-acc-summary">
            <span class="ebi-acc-title">🔎 1. Búsqueda Gramatical${xrayCount ? ' &amp; Rayos X' : ''}</span>
            ${(quickHits.length || xrayCount) ? `<span class="ebi-acc-badge accent">${quickHits.length || xrayCount}</span>` : ''}
          </summary>
          <div class="ebi-acc-body">
            <div style="display:flex;justify-content:flex-end;margin-bottom:5px;">
              <button type="button" class="st-link-btn" onclick="window.openGrammarSearchWithQuery('${esc(inlineGrammarQuery)}')">↗ Catálogo completo</button>
            </div>
            <input type="text" id="st-inline-gram-inp" class="st-input" style="font-size:0.81rem;padding:6px 8px;"
              value="${esc(inlineGrammarQuery)}"
              placeholder="Ej: porque, para que, διά, según, plenario..."
              oninput="PhrasingStudio.onInlineGrammarSearch(this.value)" />
            ${quickHits.length ? `
              <div style="margin-top:8px;max-height:190px;overflow-y:auto;">
                ${quickHits.map(h => `
                  <div class="st-gram-hit">
                    <strong>${esc(h.title)}</strong>
                    <div>${esc(h.description || h.basicMeaning || '')}</div>
                    ${h.connectors || h.indicators ? `<small style="opacity:0.82;">${esc(h.connectors || h.indicators)}</small>` : ''}
                  </div>
                `).join('')}
              </div>
            ` : (inlineGrammarQuery.trim() ? `<div style="font-size:0.78rem;opacity:0.75;margin-top:6px;">Sin resultados para «${esc(inlineGrammarQuery)}».</div>` : '')}
            ${(selLn && xrayCount) ? `
              <div style="margin-top:8px;padding-top:8px;border-top:1px dashed var(--fs-border, #cbd5e1);">
                <strong style="font-size:0.8rem;display:block;margin-bottom:5px;">🧬 Rayos X Gramatical en esta frase</strong>
                ${gramAnalysis.greekPreps.map(gp => `
                  <div class="st-gram-hit">
                    <strong>🏛️ ${esc(gp.title)}:</strong> ${esc(gp.basicMeaning)} (${esc(gp.function)})
                    ${gp.withGenitive && !/no se usa/i.test(gp.withGenitive) ? `<br><small>+ Gen.: ${esc(gp.withGenitive)}</small>` : ''}
                    ${gp.withDative && !/no se usa/i.test(gp.withDative) ? `<br><small>+ Dat.: ${esc(gp.withDative)}</small>` : ''}
                    ${gp.withAccusative && !/no se usa/i.test(gp.withAccusative) ? `<br><small>+ Acus.: ${esc(gp.withAccusative)}</small>` : ''}
                  </div>
                `).join('')}
                ${gramAnalysis.discourseRels.map(dr => `
                  <div class="st-gram-hit">
                    <strong>🔗 Discurso (Paso 3): ${esc(dr.title)}</strong> — ${esc(dr.description)}
                    ${dr.greekConnectors ? `<br><small>🏛️ Griego: <code>${esc(dr.greekConnectors)}</code></small>` : ''}
                  </div>
                `).join('')}
                ${gramAnalysis.expressions.map(ex => `
                  <div class="st-gram-hit">
                    <strong>📌 Locución «${esc(ex.title)}»:</strong> ${esc(ex.morphology)} ${esc(ex.function)}
                  </div>
                `).join('')}
              </div>
            ` : ''}
          </div>
        </details>
      `;

      // 2. Comparación dinámica de Biblias
      body += window.EBIConcordance && window.EBIConcordance.renderComparePlaceholder
        ? window.EBIConcordance.renderComparePlaceholder('phrasing', state.bibleMeta ? state.bibleMeta.bookName : '', state.bibleMeta ? state.bibleMeta.chapter : '', selVerse)
        : '';

      // 3. Strong e Interlineal (LogosKlogos)
      body += `
        <details class="ebi-acc-panel" data-acc-key="logos" ${accOpen('logos', false)} ontoggle="window.EBIConcordance && EBIConcordance.onAccToggle(this,'logos')">
          <summary class="ebi-acc-summary">
            <span class="ebi-acc-title">🌐 3. Strong e Interlineal (LogosKlogos · v.${esc(selVerse)})</span>
            ${words.length ? `<span class="ebi-acc-badge">${words.length}</span>` : ''}
          </summary>
          <div class="ebi-acc-body">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;">
              <span style="font-size:0.75rem;opacity:0.8;">Strong externo (${state.bibleMeta && state.bibleMeta.testament === 'AT' ? 'Hebreo' : 'Griego'}):</span>
              <button type="button" class="st-link-btn" onclick="PhrasingStudio.openChapterInterlinear()">📖 Interlineal Cap.</button>
            </div>
            ${words.length ? `
              <div style="display:flex;flex-wrap:wrap;gap:4px;">
                ${words.map(w => `<button type="button" class="st-chip-link" onclick="PhrasingStudio.openWordStrong('${esc(w)}')">🔍 ${esc(w)}</button>`).join('')}
              </div>
            ` : `<div style="font-size:0.77rem;opacity:0.75;">Selecciona una línea del pasaje para ver sus palabras.</div>`}
          </div>
        </details>
      `;

      // 4. Concordancia, Strong y Morfología local
      body += `${window.EBIConcordance ? window.EBIConcordance.renderInlinePlaceholder('phrasing') : ''}`;
      body += `</div>`;
    } else {
      body += `<div class="st-side-box">`;
      if (state.feedback) {
        const badgeTxt = state.feedback.source === 'ai' ? '🤖 Tutor IA' : '🧭 Revisor Local Offline';
        body += `
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:6px;">
            <strong style="font-size:0.84rem;">${badgeTxt}</strong>
            <div style="display:flex;align-items:center;gap:6px;">
              ${Object.keys(reviewWarnLines).length ? `<button type="button" class="st-btn secondary st-xs" onclick="PhrasingStudio.clearReviewHighlights()">✕ Quitar avisos</button>` : ''}
              <span style="font-size:0.75rem; color:${state.feedback.ok ? '#16a34a' : '#d97706'}; font-weight:700;">${state.feedback.ok ? '✓ Listo' : 'Observaciones'}</span>
            </div>
          </div>
          <p style="font-size:0.83rem; margin:0 0 8px;">${esc(state.feedback.summary)}</p>
          ${(state.feedback.items || []).map(it => `
            <div class="st-fb-item ${esc(it.level || 'tip')}" ${it.lineId ? `onclick="PhrasingStudio.selectLine('${esc(it.lineId)}')" style="cursor:pointer;"` : ''}>
              <div>${it.level === 'ok' ? '✅' : (it.level === 'warn' ? '⚠️' : '💡')} ${esc(it.message)}</div>
              ${it.lessonLink ? `<button type="button" class="st-link-btn" onclick="event.stopPropagation(); PhrasingStudio.jumpToCourseStep(${it.lessonLink.lessonId}, '${it.lessonLink.stepNum}')">📖 ${esc(it.lessonLink.label)}</button>` : ''}
            </div>
          `).join('')}
        `;
      } else {
        body += `
          <p style="font-size:0.83rem; opacity:0.85; margin:0;">
            Pulsa <strong>«✅ Revisar (Offline)»</strong>${hasAiReady() ? ' o <strong>«🧑‍🏫 Evaluar IA»</strong>' : ''} para recibir retroalimentación detallada.
          </p>
        `;
      }
      body += `</div>`;

      body += `
        <div class="st-side-box">
          <h4 style="margin:0 0 6px; font-size:0.88rem;">💬 Preguntar al Tutor sobre este versículo</h4>
          <div class="st-chat-list">
            ${state.tutorChat.length === 0 ? `<div style="font-size:0.79rem; opacity:0.78;">Ej.: «¿Por qué esta frase es Genitivo Subjetivo y no Objetivo?»</div>` : ''}
            ${state.tutorChat.slice(-6).map(m => `
              <div class="st-chat-msg ${m.role === 'user' ? 'usr' : 'bot'}">
                <strong>${m.role === 'user' ? 'Tú:' : 'Tutor:'}</strong> ${esc(m.text)}
              </div>
            `).join('')}
          </div>
          <div style="display:flex; gap:6px; margin-top:8px;">
            <input type="text" id="st-tutor-q" class="st-input" placeholder="Escribe tu duda gramatical o exegética..." style="flex:1; font-size:0.82rem;"
              onkeydown="if(event.key==='Enter') PhrasingStudio.sendTutorQuestion()" />
            <button type="button" class="st-btn primary st-sm" onclick="PhrasingStudio.sendTutorQuestion()" ${aiBusy ? 'disabled' : ''}>Enviar</button>
          </div>
        </div>
      `;
    }

    return `
      <div class="st-side-tabs">
        <button type="button" class="st-side-tab ${state.rightTab === 'learn' ? 'active' : ''}" onclick="PhrasingStudio.setRightTab('learn')">🧠 Diagnóstico</button>
        <button type="button" class="st-side-tab ${state.rightTab === 'grammar' ? 'active' : ''}" onclick="PhrasingStudio.setRightTab('grammar')">🔎 Léxico</button>
        <button type="button" class="st-side-tab ${state.rightTab === 'tutor' ? 'active' : ''}" onclick="PhrasingStudio.setRightTab('tutor')">🧑‍🏫 Tutor</button>
      </div>
      ${body}
    `;
  }

  function renderStepFooter() {
    if (state.currentPass === 0) return '';
    if (state.currentPass === 6) {
      return `
        <div class="st-footer-nav">
          <button type="button" class="st-btn secondary" onclick="PhrasingStudio.goToPass(1)">🧭 Ir a Modo Paso a Paso (Pases 1–5)</button>
          <button type="button" class="st-btn primary" onclick="PhrasingStudio.goToPass(5)">🔥 Ir a Bosquejo y Saborear (Pase 5) →</button>
        </div>
      `;
    }

    const vIdx = state.verses.findIndex(v => v.verse === state.activeVerse);
    const hasNextVerse = state.activeVerse !== 'all' && vIdx >= 0 && vIdx + 1 < state.verses.length && state.currentPass <= 4;

    let nextBtnLabel = 'Siguiente Pase →';
    if (state.currentPass === 5) nextBtnLabel = '🔄 Cambiar / Nuevo Pasaje';

    return `
      <div class="st-footer-nav">
        <button type="button" class="st-btn secondary" onclick="PhrasingStudio.stepPrev()">← Etapa anterior</button>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          ${hasNextVerse ? `
            <button type="button" class="st-btn secondary" onclick="PhrasingStudio.setActiveVerse('${esc(state.verses[vIdx + 1].verse)}')">
              Siguiente versículo (v. ${esc(state.verses[vIdx + 1].verse)}) →
            </button>
          ` : ''}
          ${state.currentPass === 4 ? `
            <button type="button" class="st-btn success" onclick="PhrasingStudio.sendToArcingStudio()" title="Continuar el flujo EBI hacia 4. Arqueo / Arcing trayendo tus cláusulas y dejando Saborear para 6. Compendio">
              🏹 Pasar a 4. Arcing (dejar Saborear para Compendio) →
            </button>
          ` : ''}
          <button type="button" class="st-btn primary" onclick="PhrasingStudio.stepNext()">${nextBtnLabel}</button>
        </div>
      </div>
    `;
  }

  function renderAiModal() {
    const glob = getGlobalGeminiSettings();
    return `
      <div class="st-modal-backdrop" onclick="PhrasingStudio.closeAiModal()">
        <div class="st-modal" onclick="event.stopPropagation()">
          <h3 style="margin-top:0;">⚙️ Conexión de Inteligencia Artificial</h3>
          <div class="st-side-box highlight" style="margin-bottom:12px;">
            <label style="display:flex;align-items:center;gap:8px;font-weight:700;cursor:pointer;">
              <input type="checkbox" id="ai-use-global-chk" ${aiConfig.useGlobalAppKeys !== false ? 'checked' : ''} onchange="PhrasingStudio.syncModalProvider()" />
              Usar automáticamente mis API Keys de «⚙️ Configuración Global»
            </label>
            <div style="font-size:0.82rem;margin-top:6px;">
              Estado actual:
              ${glob.ready
                ? `<strong style="color:#16a34a;">✅ ${esc(glob.label)} lista</strong>`
                : `<strong style="color:#d97706;">⚠️ Sin clave guardada aún en Configuración Global</strong>`
              }
            </div>
            <div style="margin-top:8px;">
              <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.closeAiModal(); if(window.selectMainSection) window.selectMainSection('configGeneral');">⚙️ Abrir Configuración Global de IA</button>
            </div>
          </div>

          <details ${aiConfig.useGlobalAppKeys === false ? 'open' : ''}>
            <summary style="cursor:pointer;font-size:0.84rem;font-weight:600;margin-bottom:8px;">Opciones avanzadas: Usar otro endpoint (OpenAI, Ollama, Groq…)</summary>
            <label style="display:flex; align-items:center; gap:8px; font-weight:600; margin:8px 0; cursor:pointer; font-size:0.84rem;">
              <input type="checkbox" id="ai-enabled-chk" ${aiConfig.enabled ? 'checked' : ''} onchange="PhrasingStudio.syncModalProvider()" />
              Habilitar clave independiente
            </label>
            <div style="margin-bottom:8px;">
              <label class="st-lbl">Proveedor</label>
              <select id="ai-provider-sel" class="st-input" onchange="PhrasingStudio.syncModalProvider()">
                <option value="gemini" ${aiConfig.provider === 'gemini' ? 'selected' : ''}>Google Gemini API</option>
                <option value="openai" ${aiConfig.provider === 'openai' ? 'selected' : ''}>OpenAI / Compatible</option>
              </select>
            </div>
            <div style="margin-bottom:8px;">
              <label class="st-lbl">API Key</label>
              <input type="password" id="ai-key-inp" class="st-input" value="${esc(aiConfig.apiKey)}" placeholder="AIza... o sk-..." />
            </div>
            <div style="display:grid; grid-template-columns: 1fr 1fr; gap:8px; margin-bottom:10px;">
              <div>
                <label class="st-lbl">Modelo</label>
                <input type="text" id="ai-model-inp" class="st-input" value="${esc(aiConfig.model)}" />
              </div>
              <div>
                <label class="st-lbl">Endpoint Base</label>
                <input type="text" id="ai-baseurl-inp" class="st-input" value="${esc(aiConfig.baseUrl)}" />
              </div>
            </div>
          </details>

          ${aiConfig.lastStatus ? `<div class="st-side-box" style="margin:10px 0; font-size:0.83rem;">${esc(aiConfig.lastStatus)}</div>` : ''}

          <div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-top:14px;">
            <button type="button" class="st-btn secondary" onclick="PhrasingStudio.testAiConnection()">🔌 Probar conexión</button>
            <div style="display:flex; gap:8px;">
              <button type="button" class="st-btn secondary" onclick="PhrasingStudio.closeAiModal()">Cerrar</button>
              <button type="button" class="st-btn success" onclick="PhrasingStudio.saveAndCloseAiModal()">Guardar</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderSavedModal() {
    const list = getSavedStudies();
    return `
      <div class="st-modal-backdrop" onclick="PhrasingStudio.closeSavedModal()">
        <div class="st-modal" onclick="event.stopPropagation()">
          <h3 style="margin-top:0;">📂 Mis Estudios de Fraseo Guardados</h3>
          ${list.length === 0
            ? `<p style="font-size:0.9rem; opacity:0.8;">Aún no has guardado estudios en esta lista.</p>`
            : `<div style="max-height:320px; overflow-y:auto;">
                ${list.map(it => `
                  <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:10px; border-bottom:1px solid rgba(148,163,184,0.25);">
                    <div>
                      <strong>${esc(it.passageRef)}</strong>
                      <div style="font-size:0.78rem; opacity:0.75;">${esc(it.date)} • ${(it.lines || []).length} frases</div>
                    </div>
                    <div style="display:flex; gap:6px;">
                      <button type="button" class="st-btn primary st-xs" onclick="PhrasingStudio.loadSavedStudy('${esc(it.id)}')">Abrir</button>
                      <button type="button" class="st-btn secondary st-xs" onclick="PhrasingStudio.deleteSavedStudy('${esc(it.id)}')">✕</button>
                    </div>
                  </div>
                `).join('')}
              </div>`
          }
          <div style="display:flex; justify-content:space-between; margin-top:14px;">
            <button type="button" class="st-btn success st-sm" onclick="PhrasingStudio.saveCurrentStudyToList()">💾 Guardar estudio actual</button>
            <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.closeSavedModal()">Cerrar</button>
          </div>
        </div>
      </div>
    `;
  }

  function setMode(m) {
    state.mode = m;
    if ((m === 'copilot' || m === 'autopilot') && !hasAiReady()) aiConfig.showModal = true;
    if (m === 'autopilot' && state.currentPass !== 0) state.rightTab = 'tutor';
    saveStorage();
    render();
  }

  function goToPass(n) {
    pickingAnchorForId = null;
    pickingTargetWordForId = null;
    groupArrowMode = null;
    groupArrowMode = null;
    extractState = null;
    editingTextLineId = null;
    state.currentPass = n;
    if (n === 4) state.subStage4 = 'all';
    state.feedback = null;
    saveStorage();
    render();
  }

  function stepNext() {
    if (state.currentPass < 5) {
      state.currentPass++;
      if (state.currentPass === 4) state.subStage4 = 'all';
      if (state.pacing === 'verse' && state.verses.length > 1 && state.currentPass <= 4) {
        state.activeVerse = state.verses[0].verse;
      }
      state.feedback = null;
      saveStorage();
      render();
    } else {
      state.currentPass = 0;
      saveStorage();
      render();
    }
  }

  function stepPrev() {
    if (state.currentPass > 0) {
      state.currentPass--;
      if (state.currentPass === 4) state.subStage4 = 'all';
      saveStorage();
      render();
    }
  }

  function onInlineGrammarSearch(val) {
    inlineGrammarQuery = val || '';
    render();
    const inp = document.getElementById('st-inline-gram-inp');
    if (inp) {
      inp.focus();
      const len = inp.value.length;
      try { inp.setSelectionRange(len, len); } catch (e) {}
    }
  }

  window.addEventListener('resize', () => requestAnimationFrame(drawSvgArrows));
  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape' && (ctxState || noteEditorState)) {
      ctxState = null;
      noteEditorState = null;
      render();
    }
  });

  loadStorage();
  document.addEventListener('DOMContentLoaded', () => {
    render();
    if (typeof window.syncSavorSummaryBox === 'function') {
      window.syncSavorSummaryBox(state.passageRef, state.savor);
    }
    if (state.verses && state.verses.length) {
      setTimeout(() => warmInterlinearInBackground(), 260);
    }
  });

  function resetModule() {
    undoStack = [];
    pickingAnchorForId = null;
    pickingTargetWordForId = null;
    groupArrowMode = null;
    extractState = null;
    editingTextLineId = null;
    ctxState = null;
    noteEditorState = null;
    exportMenuOpen = false;
    state.currentPass = 0;
    state.passageRef = 'Sin pasaje cargado';
    state.bibleMeta = null;
    state.rawText = '';
    state.verses = [];
    state.lines = [];
    state.wordColors = {};
    state.wordNotes = {};
    state.selectedLineId = null;
    state.savor = { mainIdea: '', head: '', heart: '', hands: '' };
    state.feedback = null;
    state.tutorChat = [];
    saveStorage();
    render();
  }

  return {
    init: render,
    render,
    resetModule,
    redrawArrows: () => requestAnimationFrame(drawSvgArrows),
    refreshPalette: render,
    undo,
    hasReturnContext,
    clearReturnContext: () => { returnToStudioFlag = false; },
    jumpToCourseStep,
    loadCourseAssignment,
    loadFromLocalBible,
    pullFromTopPassageBar,
    loadExternalPassage,
    loadPreset,
    startFromCustomText,
    setMode,
    setPacing: p => { state.pacing = p; saveStorage(); render(); },
    setActiveVerse: v => { state.activeVerse = v; pickingAnchorForId = null; saveStorage(); render(); },
    togglePrevContext: val => { state.showPrevContext = !!val; saveStorage(); render(); },
    goToPass,
    setSubStage4: s => { state.subStage4 = s; state.feedback = null; saveStorage(); render(); },
    setRightTab: t => { state.rightTab = t; saveStorage(); render(); },
    selectLine: id => { if (state.selectedLineId !== id) relPanelTabOverride = null; state.selectedLineId = id; render(); },
    setRelPanelTab: t => { relPanelTabOverride = t; render(); },
    previewRelDetail,
    assignRelationFromPanel,
    clearLineRelation,
    stepSelectedLine,
    splitLineAtWord,
    mergeWithPrev,
    addBlankOrSplitLineAfter,
    startEditLine: id => { editingTextLineId = id; render(); setTimeout(() => document.getElementById('st-edit-ln-inp')?.focus(), 20); },
    cancelEditLine: () => { editingTextLineId = null; render(); },
    saveInlineLineText,
    toggleExtractMode,
    clickExtractWord,
    confirmExtract,
    setLineField,
    changeIndent,
    toggleListMember,
    startPickAnchor,
    selectAnchorTarget,
    startGroupArrow,
    toggleGroupArrowLine,
    proceedGroupArrowAnchor,
    confirmGroupArrowAnchor,
    cancelGroupArrow,
    pickWordFor: id => { pickingTargetWordForId = id; render(); },
    selectTargetWord,
    skipTargetWord: () => { pickingTargetWordForId = null; render(); },
    clearAnchor,
    applyOfflineSuggestion,
    applyOfflineSplitPlan,
    mergeGoldenRule,
    assignTypeToSelectedLine,
    autoIdentifyPhraseTypes,
    autoSplitAndIdentifyAll,
    clearAllPhraseTypes,
    dismissAutoNotice,
    syncFromMorphology,
    autoColorLines,
    toggleExportMenu: () => { exportMenuOpen = !exportMenuOpen; render(); },
    closeExportMenu: () => { if (exportMenuOpen) { exportMenuOpen = false; render(); } },
    toggleColorBar: () => { showColorBar = !showColorBar; render(); },
    selectBrush,
    clearAllColorsAndNotes,
    toggleLens,
    applyWordColor,
    onWordClick,
    onWordContextMenu,
    closeCtxMenu,
    openNoteEditorFromCtx,
    closeNoteModal: () => { noteEditorState = null; render(); },
    saveWordNote,
    showHoverNote,
    hideHoverNote,
    analyzeWordInGrammarTab,
    setSavorField: (k, v) => { state.savor[k] = v; saveStorage(); },
    sendWordNotesToSavor,
    runOfflineReview,
    completeCurrentPassOffline,
    clearReviewHighlights,
    runFullAiAutopilot,
    askAiCoach,
    sendTutorQuestion,
    onInlineGrammarSearch,
    exportDocument,
    sendStudyToMainAiAssistant,
    openWordStrong,
    openConcordanceInLexicon,
    openChapterInterlinear,
    getActiveWordTarget,
    findWordTarget,
    appendNoteToWord,
    appendLineToNotebook,
    sendToArcingStudio: () => {
      saveStorage();
      if (window.EBIWorkspaceBridge && typeof window.EBIWorkspaceBridge.sendPassage === 'function') {
        window.EBIWorkspaceBridge.sendPassage('mesa-arcing', 'phrasing');
      } else if (typeof window.goToShortcut === 'function') {
        window.goToShortcut('mesaInteractiva', 'mesa-arcing');
      }
    },
    openAiModal: () => {
      if (window.EBIAuthGate && typeof window.EBIAuthGate.isAdminUnlocked === 'function' && !window.EBIAuthGate.isAdminUnlocked()) {
        window.EBIAuthGate.openAdminUnlockModal(() => { aiConfig.showModal = true; render(); });
        return;
      }
      aiConfig.showModal = true;
      render();
    },
    closeAiModal: () => { aiConfig.showModal = false; render(); },
    syncModalProvider: () => {
      readModalInputs();
      if (aiConfig.provider === 'gemini' && !/gemini/i.test(aiConfig.model)) aiConfig.model = 'gemini-2.5-flash';
      if (aiConfig.provider === 'openai' && /gemini/i.test(aiConfig.model)) aiConfig.model = 'gpt-4o-mini';
      render();
    },
    testAiConnection,
    saveAndCloseAiModal: () => {
      readModalInputs();
      if (aiConfig.apiKey && !aiConfig.useGlobalAppKeys) aiConfig.enabled = true;
      aiConfig.showModal = false;
      saveAiConfig();
      render();
    },
    openSavedModal: () => { state.savedModalOpen = true; render(); },
    closeSavedModal: () => { state.savedModalOpen = false; render(); },
    saveCurrentStudyToList,
    loadSavedStudy,
    deleteSavedStudy,
    exportJson,
    importJsonFile,
    copyPlainDiagram,
    stepNext,
    stepPrev,
    getState: () => state
  };
})();
