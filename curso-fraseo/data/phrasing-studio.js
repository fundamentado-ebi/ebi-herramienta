// ============================================================================
// ESTUDIO GUIADO DE FRASEO BÍBLICO (DIALS) — HÍBRIDO 100% OFFLINE + IA GLOBAL
// Integrado con: 9 Biblias Locales (ExegesisBibleStore), Búsqueda Gramatical
// (ExegesisGrammarDB), Strong/Interlineal, Lienzo Libre, Pizarra y Asistente IA
// ============================================================================
window.PhrasingStudio = (function () {
  const STUDIO_KEY = 'biblearc_phrasing_studio_v2';
  const AI_CONF_KEY = 'biblearc_phrasing_ai_conf_v1';
  const SAVED_STUDIES_KEY = 'biblearc_phrasing_saved_list_v1';

  const K = window.PHRASING_KNOWLEDGE;
  const Engine = window.PhrasingOfflineEngine;

  let returnToStudioFlag = false;
  let undoStack = [];
  let pickingAnchorForId = null;
  let pickingTargetWordForId = null;
  let extractState = null;
  let aiBusy = false;
  let inlineGrammarQuery = '';
  let bibleCompareCache = { key: '', rows: [], loading: false };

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
    currentPass: 0,           // 0..5
    subStage4: 'rels',        // 'rels' | 'genitives'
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

  function loadStorage() {
    try {
      const rawS = localStorage.getItem(STUDIO_KEY);
      if (rawS) {
        const parsed = JSON.parse(rawS);
        state = Object.assign(state, parsed);
        if (!state.bibleMeta) {
          state.bibleMeta = { bookName: 'Juan', testament: 'NT', abbrev: 'Jn', chapter: 3, vStart: 16, vEnd: 16, version: 'LBLA' };
        }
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
    if (undoStack.length > 30) undoStack.shift();
  }

  function undo() {
    if (!undoStack.length) return;
    const snap = JSON.parse(undoStack.pop());
    state.lines = snap.lines;
    state.savor = snap.savor;
    extractState = null;
    pickingAnchorForId = null;
    pickingTargetWordForId = null;
    saveStorage();
    render();
  }

  // ==========================================================================
  // CONEXIÓN AUTOMÁTICA CON LA API KEY GLOBAL DE CONFIGURACIÓN (GEMINI FREE/PAID)
  // ==========================================================================
  function getGlobalGeminiSettings() {
    const keyFree = (localStorage.getItem('geminiExtApiKeyFree') || '').trim();
    const keyPaid = (localStorage.getItem('geminiExtApiKeyPaid') || '').trim();
    const modelFree = (localStorage.getItem('geminiModelFree') || 'gemini-2.5-flash').trim();
    const modelPaid = (localStorage.getItem('geminiModelPaid') || 'gemini-2.5-flash').trim();
    const apiMode = (localStorage.getItem('geminiApiMode') || 'auto').trim();

    let primaryKey = '';
    let primaryModel = 'gemini-2.5-flash';
    let fallbackKey = '';
    let fallbackModel = '';
    let label = '';

    if (apiMode === 'free') {
      primaryKey = keyFree;
      primaryModel = modelFree;
      label = keyFree ? `Global Gratuita (${modelFree})` : '';
    } else if (apiMode === 'paid') {
      primaryKey = keyPaid;
      primaryModel = modelPaid;
      label = keyPaid ? `Global Pago (${modelPaid})` : '';
    } else {
      if (keyFree) {
        primaryKey = keyFree;
        primaryModel = modelFree;
        if (keyPaid) {
          fallbackKey = keyPaid;
          fallbackModel = modelPaid;
          label = `Global Auto (${modelFree} + respaldo Pago)`;
        } else {
          label = `Global Auto (${modelFree})`;
        }
      } else if (keyPaid) {
        primaryKey = keyPaid;
        primaryModel = modelPaid;
        label = `Global Auto (${modelPaid})`;
      }
    }

    return {
      ready: !!primaryKey,
      primaryKey,
      primaryModel,
      fallbackKey,
      fallbackModel,
      apiMode,
      label
    };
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
  // INTEGRACIÓN CON LAS 9 BIBLIAS LOCALES (ExegesisBibleStore) Y BARRA SUPERIOR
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
      alert(`No se pudo leer ${bookName} ${ch}:${s}-${e} (${ver}) desde ./biblias/. Si abriste el archivo mediante file:// sin servidor local, puedes cargarlo desde Pizarra (📚 Biblia Local .json) o pegar el texto directamente.`);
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
      // Disparar el botón superior estándar que tiene fallback online bolls.life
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
    state.savor = { mainIdea: '', head: '', heart: '', hands: '' };
    state.walkthroughNotes = null;
    state.feedback = null;
    state.currentPass = opts.autoStartPass1 === false ? 0 : 1;
    state.activeVerse = (state.pacing === 'verse' && state.verses.length > 1) ? state.verses[0].verse : 'all';
    state.selectedLineId = state.lines[0] ? state.lines[0].id : null;
    bibleCompareCache = { key: '', rows: [], loading: false };
    saveStorage();
    render();
  }

  // Comparador en vivo de las Biblias locales (Lección 3.4: Literal vs Dinámica)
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
          pass1: 'Observa cómo cada frase conserva el orden exacto de palabras, extrae frases incrustadas con «…» cuando interrumpen sujeto–verbo y recibe uno de los 9 tipos.',
          pass2: 'Las proposiciones principales quedan en el margen izquierdo (nivel 0), mientras las subordinadas, relativas y genitivas se sangran a la derecha de su ancla.',
          pass3: 'Cada frase subordinada dispara una flecha hacia su frase ancla: 🟦 Azul para Genitivas, 🟩 Verde para Relativas y 🟨 Amarilla para las demás subordinadas.',
          pass4a: 'Se etiquetan las relaciones subordinadas según las 3 familias de la Lección 4 y las tablas de compatibilidad de las Lecciones 7–9.',
          pass4b: 'Las frases con «de / del» que modifican sustantivos reciben su etiqueta precisa entre los 19 Genitivos de la Lección 5.',
          pass5: 'Los puntos en margen izquierdo articulan el bosquejo, culminando en adoración y obediencia (Cabeza, Corazón y Manos).'
        };
        state.currentPass = 1;
      } else {
        state.lines = state.verses.map((v, i) => Engine.makeLine('v_' + (i + 1), v.verse, v.text));
        state.savor = { mainIdea: '', head: '', heart: '', hands: '' };
        state.walkthroughNotes = null;
        state.currentPass = 1;
      }
      state.activeVerse = state.pacing === 'verse' && state.verses.length > 1 ? state.verses[0].verse : 'all';
      state.selectedLineId = state.lines[0] ? state.lines[0].id : null;
      state.feedback = null;
      bibleCompareCache = { key: '', rows: [], loading: false };
      saveStorage();
      render();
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

  function startFromCustomText(useHeuristicDraft) {
    const refInput = document.getElementById('st-ref-input');
    const txtInput = document.getElementById('st-raw-input');
    const raw = txtInput ? txtInput.value.trim() : state.rawText.trim();
    if (!raw) {
      alert('Por favor ingresa o carga desde las 9 Biblias locales uno o varios versículos bíblicos.');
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
    state.savor = { mainIdea: '', head: '', heart: '', hands: '' };
    state.walkthroughNotes = null;
    state.feedback = null;
    state.currentPass = 1;
    state.activeVerse = (state.pacing === 'verse' && state.verses.length > 1) ? state.verses[0].verse : 'all';
    state.selectedLineId = state.lines[0] ? state.lines[0].id : null;
    saveStorage();
    render();
  }

  // ==========================================================================
  // OPERACIONES DEL ESTUDIANTE EN LOS 5 PASES DIALS
  // ==========================================================================
  function splitLineAtWord(lineId, wordIndex) {
    const idx = state.lines.findIndex(l => l.id === lineId);
    if (idx < 0) return;
    const ln = state.lines[idx];
    const words = ln.text.trim().split(/\s+/);
    if (wordIndex <= 0 || wordIndex >= words.length) return;
    pushUndo();
    const leftText = words.slice(0, wordIndex).join(' ');
    const rightText = words.slice(wordIndex).join(' ');
    ln.text = leftText;
    const newLn = Engine.makeLine(uid(), ln.verse, rightText);
    newLn.indent = ln.indent || 0;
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
    if (cur.isExtracted && prev.text.includes('…')) {
      prev.text = prev.text.replace('…', cur.text).replace(/\s+/g, ' ').trim();
    } else {
      prev.text = (prev.text + ' ' + cur.text).replace(/\s+/g, ' ').trim();
    }
    state.lines.forEach(l => {
      if (l.anchorId === cur.id) l.anchorId = prev.id;
    });
    state.lines.splice(idx, 1);
    state.selectedLineId = prev.id;
    saveStorage();
    render();
  }

  function toggleExtractMode(lineId) {
    if (extractState && extractState.lineId === lineId) {
      extractState = null;
    } else {
      extractState = { lineId, startIdx: null, endIdx: null };
    }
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
      alert('Selecciona solo las palabras intermedias incrustadas, dejando al menos parte de la frase madre.');
      return;
    }
    pushUndo();
    const extractedText = words.slice(s, e + 1).join(' ');
    const remaining = words.slice(0, s).concat(['…'], words.slice(e + 1)).join(' ');
    ln.text = remaining;
    const extLn = Engine.makeLine(uid(), ln.verse, extractedText);
    extLn.isExtracted = true;
    extLn.indent = Math.min(7, (ln.indent || 0) + 1);
    extLn.anchorId = ln.id;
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
      if (value === 'Genitive') {
        ln.rel = '';
      } else {
        ln.genRel = '';
      }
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
    const finishedId = pickingAnchorForId;
    pickingAnchorForId = null;
    if (src.type === 'Genitive' || src.type === 'Relative') {
      pickingTargetWordForId = finishedId;
    }
    saveStorage();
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
    saveStorage();
    render();
  }

  // ==========================================================================
  // PUENTES A OTROS MÓDULOS DE LA HERRAMIENTA (LIENZO LIBRE, STRONG, IA, PIZARRA)
  // ==========================================================================
  function sendDiagramToFreeCanvas() {
    if (typeof window.exportStudioDiagramToFreeCanvas === 'function') {
      window.exportStudioDiagramToFreeCanvas({
        passageRef: state.passageRef,
        bibleMeta: state.bibleMeta,
        lines: state.lines,
        savor: state.savor
      });
    }
  }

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

  function openWordStrong(word) {
    const clean = String(word || '').replace(/^[,.;:!?«"“‘'(\[]+|[,.;:!?»"”’')\]]+$/g, '').trim();
    if (!clean) return;
    const isOT = state.bibleMeta && state.bibleMeta.testament === 'AT';
    const base = isOT
      ? 'https://logosklogos.com/strong_hebrew?search='
      : 'https://logosklogos.com/strongcodes?search=';
    const url = base + encodeURIComponent(clean);
    if (typeof window.openURL === 'function') window.openURL(url);
    else window.open(url, '_blank', 'noopener');
  }

  function openChapterInterlinear() {
    if (!state.bibleMeta || !state.bibleMeta.abbrev) {
      alert('Carga primero el pasaje desde el selector de Biblias locales para conocer el libro y capítulo del interlineal.');
      return;
    }
    const url = `https://logosklogos.com/interlinears/${state.bibleMeta.testament || 'NT'}/${state.bibleMeta.abbrev}/${state.bibleMeta.chapter || 1}`;
    if (typeof window.openURL === 'function') window.openURL(url);
    else window.open(url, '_blank', 'noopener');
  }

  // ==========================================================================
  // LLAMADAS A IA (CONECTADAS A LA CLAVE GLOBAL DE CONFIGURACIÓN + RESPALDO AUTO)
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
      if (first >= 0 && last > first) {
        return JSON.parse(cleaned.slice(first, last + 1));
      }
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
        note: String(item.note || '')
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
    if (refInput && refInput.value.trim()) {
      state.passageRef = refInput.value.trim();
    }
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
        'Devuelve ESTRICTAMENTE un único objeto JSON con esta estructura exacta (sin texto adicional fuera del JSON):',
        '{',
        '  "lines": [',
        '    {',
        '      "id": "a1",',
        '      "verse": "1",',
        '      "text": "texto exacto de la frase (con … si se extrajo algo en medio)",',
        '      "type": "Unmarked|Conjunction|Participle|Infinitive|Relative|Prepositional|Appositional|Substantival|Genitive",',
        '      "indent": 0,',
        '      "isExtracted": false,',
        '      "isList": false,',
        '      "anchorId": null,',
        '      "targetWord": "",',
        '      "rel": "",',
        '      "genRel": "",',
        '      "outline": "Encabezado estructural si indent===0 y abre sección",',
        '      "note": "Explicación pedagógica breve de por qué se dividió, sangró, conectó y etiquetó así según el curso"',
        '    }',
        '  ],',
        '  "walkthroughNotes": {',
        '    "pass1": "Explicación didáctica de las decisiones del Pase 1 (Dividir, extracciones y tipos de frases) en este pasaje.",',
        '    "pass2": "Explicación didáctica del Pase 2 (cuáles son las proposiciones principales en margen 0, listas y subordinadas).",',
        '    "pass3": "Explicación didáctica del Pase 3 (conexiones de flechas hacia sus anclas: azules para genitivos, verdes para relativas, amarillas para subordinadas).",',
        '    "pass4a": "Explicación didáctica del Pase 4A (las relaciones de las 27 categorías elegidas y su valor exegético).",',
        '    "pass4b": "Explicación didáctica del Pase 4B (análisis de los genitivos presentes con su prueba diagnóstica).",',
        '    "pass5": "Síntesis teológica y pastoral del flujo del argumento."',
        '  },',
        '  "savor": {',
        '    "mainIdea": "Resumen de la idea exegética central del pasaje en una oración.",',
        '    "head": "Aplicación a la Cabeza (verdades doctrinales sobre Dios, Cristo y el evangelio).",',
        '    "heart": "Aplicación al Corazón (afectos, adoración, gratitud o arrepentimiento).",',
        '    "hands": "Aplicación a las Manos (acciones concretas de obediencia hoy)."',
        '  }',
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
        summary: '¡Fraseo completo generado con IA! Recorre del Pase 1 al 5 para estudiar cada etapa, o envíalo con un clic al Lienzo de Colores/Strong/PDF.',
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
      const passObj = K.PASSES[state.currentPass] || K.PASSES[1];
      const scopeDesc = state.activeVerse !== 'all' ? `enfocándote especialmente en el Versículo ${state.activeVerse}` : 'en todo el pasaje';
      const studentState = JSON.stringify({
        passageRef: state.passageRef,
        currentPass: state.currentPass,
        subStage4: state.currentPass === 4 ? state.subStage4 : null,
        lines: state.lines,
        savor: state.currentPass === 5 ? state.savor : undefined
      }, null, 2);

      const userPrompt = modeType === 'hint'
        ? [
            `El estudiante está trabajando en "${passObj.title}" ${scopeDesc}.`,
            'NO le des la solución completa todavía. Dale 2 o 3 pistas socráticas breves y precisas (con preguntas guía y referencias a L1–L10):',
            studentState,
            'Devuelve JSON exacto: { "summary": "Resumen alentador", "items": [ { "level": "tip", "lineId": "id_opcional_o_null", "message": "Pista socrática concreta..." } ] }'
          ].join('\n')
        : [
            `Evalúa el trabajo actual del estudiante en "${passObj.title}" ${state.currentPass === 4 ? '(Sub-etapa: ' + state.subStage4 + ')' : ''} ${scopeDesc}.`,
            'Revisa ÚNICAMENTE lo que corresponde a este pase. Felicita aciertos y señala ajustes citando la regla del curso:',
            studentState,
            'Devuelve JSON exacto: { "ok": true, "summary": "Veredicto pedagógico general", "items": [ { "level": "ok|warn|tip", "lineId": "id_de_linea_o_null", "message": "Explicación clara y específica..." } ] }'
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
      state.feedback = {
        source: 'ai',
        ok: false,
        summary: 'Error al consultar IA (' + (err.message || err) + '). Revisión local Offline aplicada:',
        items: Engine.reviewCurrentPass(state.currentPass, state.subStage4, state.lines, state.savor, state.activeVerse).items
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
      state.tutorChat.push({ role: 'tutor', text: 'Estás en Modo Offline sin API Key activa. Puedes agregar tu clave Gemini en ⚙️ Configuración → Inteligencia Artificial, o revisar la pestaña «🔎 Gramática & Griego» para consultar conectores, preposiciones griegas y las 9 Biblias sin internet.' });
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
        `Pase actual: ${state.currentPass} (${(K.PASSES[state.currentPass] || {}).title || ''})`,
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
      aiConfig.lastStatus = '✅ ' + (res.trim().slice(0, 90) || 'Conexión verificada correctamente.');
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

  function runOfflineReview() {
    const res = Engine.reviewCurrentPass(state.currentPass, state.subStage4, state.lines, state.savor, state.activeVerse);
    state.feedback = {
      source: 'offline',
      ok: res.ok,
      summary: res.summary,
      items: res.items
    };
    state.rightTab = 'tutor';
    saveStorage();
    render();
  }

  // ==========================================================================
  // GUARDAR / CARGAR ESTUDIOS Y EXPORTAR
  // ==========================================================================
  function getSavedStudies() {
    try {
      return JSON.parse(localStorage.getItem(SAVED_STUDIES_KEY) || '[]');
    } catch (e) {
      return [];
    }
  }

  function saveCurrentStudyToList() {
    const list = getSavedStudies();
    const entry = {
      id: 'st_' + Date.now(),
      date: new Date().toLocaleString('es'),
      passageRef: state.passageRef,
      bibleMeta: state.bibleMeta,
      rawText: state.rawText,
      verses: state.verses,
      lines: state.lines,
      savor: state.savor,
      walkthroughNotes: state.walkthroughNotes
    };
    list.unshift(entry);
    try {
      localStorage.setItem(SAVED_STUDIES_KEY, JSON.stringify(list.slice(0, 30)));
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
    state.savor = item.savor || { mainIdea: '', head: '', heart: '', hands: '' };
    state.walkthroughNotes = item.walkthroughNotes || null;
    state.currentPass = 5;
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
      app: 'EBI Phrasing Studio DIALS',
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
            rel: d.rel || ''
          }));
        } else if (data && Array.isArray(data.lines)) {
          state.passageRef = data.passageRef || 'Estudio Importado';
          if (data.bibleMeta) state.bibleMeta = data.bibleMeta;
          state.rawText = data.rawText || data.lines.map(l => l.text).join(' ');
          state.verses = Engine.parseVerses(state.rawText);
          state.lines = data.lines;
          state.savor = data.savor || { mainIdea: '', head: '', heart: '', hands: '' };
          state.walkthroughNotes = data.walkthroughNotes || null;
          state.currentPass = 5;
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
  // DIBUJO DE FLECHAS SVG EN TIEMPO REAL — SISTEMA EBI 3 COLORES (🟦 / 🟩 / 🟨)
  // ==========================================================================
  function drawSvgArrows() {
    const svg = document.getElementById('studio-arrows-svg');
    const wrap = document.getElementById('studio-canvas-rows');
    if (!svg || !wrap || state.currentPass < 3) {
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

    state.lines.forEach(ln => {
      if (!ln.anchorId || ln.isList || (ln.indent || 0) === 0) return;
      const srcRow = wrap.querySelector(`.st-row[data-id="${ln.id}"] .st-node-dot`);
      const dstRow = wrap.querySelector(`.st-row[data-id="${ln.anchorId}"] .st-node-dot`);
      if (!srcRow || !dstRow) return;

      const r1 = srcRow.getBoundingClientRect();
      const r2 = dstRow.getBoundingClientRect();
      const x1 = r1.left - wrapRect.left + r1.width / 2;
      const y1 = r1.top - wrapRect.top + r1.height / 2;
      const x2 = r2.left - wrapRect.left + r2.width / 2;
      const y2 = r2.top - wrapRect.top + r2.height / 2;

      let stroke = '#ca8a04';
      let marker = 'url(#st-arrow-yellow)';
      if (ln.type === 'Genitive') {
        stroke = '#2563eb';
        marker = 'url(#st-arrow-blue)';
      } else if (ln.type === 'Relative') {
        stroke = '#16a34a';
        marker = 'url(#st-arrow-green)';
      }

      const curveLeft = Math.max(10, Math.min(x1, x2) - (16 + Math.min(24, Math.abs(y2 - y1) * 0.12)));
      const dash = ln.isExtracted ? 'stroke-dasharray="4,3"' : '';
      const isSelected = state.selectedLineId === ln.id;
      const sw = isSelected ? '2.6' : '1.9';
      const op = isSelected ? '1' : '0.84';

      pathsHtml += `<path d="M ${x1} ${y1} C ${curveLeft} ${y1}, ${curveLeft} ${y2}, ${x2} ${y2}" fill="none" stroke="${stroke}" stroke-width="${sw}" opacity="${op}" ${dash} marker-end="${marker}"></path>`;
    });

    svg.innerHTML = pathsHtml;
  }

  function getVisibleLines() {
    if (state.activeVerse === 'all' || state.verses.length <= 1) {
      return state.lines.map(l => ({ line: l, isContext: false }));
    }
    const activeIdx = state.verses.findIndex(v => v.verse === state.activeVerse);
    const prevVerses = new Set(state.verses.slice(0, Math.max(0, activeIdx)).map(v => v.verse));
    const result = [];
    state.lines.forEach(l => {
      if (l.verse === state.activeVerse) {
        result.push({ line: l, isContext: false });
      } else if (state.showPrevContext && state.currentPass >= 2 && prevVerses.has(l.verse)) {
        result.push({ line: l, isContext: true });
      }
    });
    return result;
  }

  // ==========================================================================
  // RENDERIZADO INTEGRAL DEL ESTUDIO GUIADO DIALS
  // ==========================================================================
  function render() {
    const root = getRootEl();
    if (!root) return;

    const aiReady = hasAiReady();
    const passInfo = K.PASSES[state.currentPass] || K.PASSES[0];

    let html = `
      <div class="st-shell">
        <div class="st-header">
          <div>
            <div class="st-kicker">Método Oficial DIALS • Conectado a 9 Biblias Locales, Búsqueda Gramatical e IA</div>
            <h3 class="st-main-title">🧭 Estudio Guiado de Fraseo Bíblico (Pases 1 al 5)</h3>
            <div class="st-sub-meta">Pasaje activo: <strong>${esc(state.passageRef)}</strong> (${state.verses.length} versículo${state.verses.length === 1 ? '' : 's'} • ${state.lines.length} frase${state.lines.length === 1 ? '' : 's'})</div>
          </div>
          <div class="st-top-controls">
            <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.undo()" ${undoStack.length ? '' : 'disabled'} title="Deshacer último cambio">↶ Deshacer</button>
            <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.sendDiagramToFreeCanvas()" title="Volcar este diagrama al Lienzo Libre para colorear las 9 categorías, abrir Strong/Notas y exportar PDF/PNG">🎨 Pasar a Lienzo/Colores/PDF</button>
            <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.sendStudyToMainAiAssistant()" title="Enviar diagrama al Asistente Exegético IA de 5 Etapas">🧠 Enviar a IA 5 Etapas</button>
            <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.openSavedModal()">📂 Mis Estudios (${getSavedStudies().length})</button>
            <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.openAiModal()">
              ⚙️ IA: <span style="color:${aiReady ? '#16a34a' : 'inherit'};font-weight:700;">${esc(getAiStatusBadgeText())}</span>
            </button>
          </div>
        </div>

        <div class="st-mode-bar">
          <button type="button" class="st-mode-btn ${state.mode === 'offline' ? 'active' : ''}" onclick="PhrasingStudio.setMode('offline')">
            <strong>🧭 Modo A: 100% Offline Guiado</strong>
            <span>Práctica con motor gramatical local, 9 Biblias y reglas del curso</span>
          </button>
          <button type="button" class="st-mode-btn ${state.mode === 'copilot' ? 'active' : ''}" onclick="PhrasingStudio.setMode('copilot')">
            <strong>🤝 Modo B1: Co-piloto Estudiante + IA</strong>
            <span>Tú fraseas cada versículo y el Tutor IA te da pistas y evalúa</span>
          </button>
          <button type="button" class="st-mode-btn ${state.mode === 'autopilot' ? 'active' : ''}" onclick="PhrasingStudio.setMode('autopilot')">
            <strong>🤖 Modo B2: Demostración Completa por IA</strong>
            <span>La IA ejecuta los 5 pases y te explica cada decisión paso a paso</span>
          </button>
        </div>

        <div class="st-stepper">
          ${K.PASSES.map(p => `
            <button type="button" class="st-step-tab ${state.currentPass === p.num ? 'active' : ''} ${state.currentPass > p.num ? 'done' : ''}"
              onclick="PhrasingStudio.goToPass(${p.num})">
              <span>${esc(p.shortTitle)}</span>
            </button>
          `).join('')}
        </div>
    `;

    if (state.currentPass >= 1 && state.currentPass <= 4 && state.verses.length > 1) {
      html += `
        <div class="st-verse-bar">
          <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            <span style="font-size:0.8rem; font-weight:700;">Versículos:</span>
            <button type="button" class="st-v-pill ${state.activeVerse === 'all' ? 'active' : ''}" onclick="PhrasingStudio.setActiveVerse('all')">Todos (${esc(state.verses[0].verse)}–${esc(state.verses[state.verses.length - 1].verse)})</button>
            ${state.verses.map(v => `
              <button type="button" class="st-v-pill ${state.activeVerse === v.verse ? 'active' : ''}" onclick="PhrasingStudio.setActiveVerse('${esc(v.verse)}')">v. ${esc(v.verse)}</button>
            `).join('')}
          </div>
          ${state.activeVerse !== 'all' && state.currentPass >= 2 ? `
            <label style="font-size:0.79rem; cursor:pointer; display:flex; align-items:center; gap:5px;">
              <input type="checkbox" ${state.showPrevContext ? 'checked' : ''} onchange="PhrasingStudio.togglePrevContext(this.checked)" />
              Ver versículos previos como contexto de anclaje
            </label>
          ` : ''}
        </div>
      `;
    }

    if (state.currentPass === 4) {
      const genCount = state.lines.filter(l => l.type === 'Genitive').length;
      html += `
        <div class="st-subtabs">
          <button type="button" class="st-btn ${state.subStage4 === 'rels' ? 'primary' : 'secondary'} st-sm" onclick="PhrasingStudio.setSubStage4('rels')">
            🟨 Parte 4A: Las 27 Relaciones Subordinadas (Lección 4)
          </button>
          <button type="button" class="st-btn ${state.subStage4 === 'genitives' ? 'primary' : 'secondary'} st-sm" onclick="PhrasingStudio.setSubStage4('genitives')">
            🟦 Parte 4B: Las 19 Relaciones de Genitivo (${genCount} frase${genCount === 1 ? '' : 's'} «de/of» — Lección 5)
          </button>
        </div>
      `;
    }

    html += `<div class="st-workspace">`;
    html += `<div class="st-main-col">`;

    if (state.currentPass === 0) {
      html += renderPass0Setup();
    } else if (state.currentPass >= 1 && state.currentPass <= 4) {
      html += renderInteractiveCanvas();
    } else if (state.currentPass === 5) {
      html += renderPass5Savor();
    }

    html += renderStepFooter();
    html += `</div>`;
    html += `<aside class="st-side-col">${renderRightPanel(passInfo)}</aside>`;
    html += `</div>`;

    if (aiConfig.showModal) html += renderAiModal();
    if (state.savedModalOpen) html += renderSavedModal();
    html += `</div>`;

    root.innerHTML = html;
    requestAnimationFrame(drawSvgArrows);
  }

  function renderPass0Setup() {
    const courseTasks = K.getCourseAssignments();
    return `
      <div class="st-card">
        <div class="st-local-bible-banner">
          <div>
            <strong>📚 Conectado con tus 9 Biblias Locales (barra superior <code>📖 PASAJE</code>):</strong>
            <div style="font-size:0.82rem;opacity:0.88;margin-top:2px;">Elige arriba Versión (LBLA, NBLA, RVR1960, NVI, NTV…), Libro, Capítulo y Versículos, y pulsa uno de estos botones para traerlo aquí al instante:</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="st-btn primary st-sm" onclick="PhrasingStudio.pullFromTopPassageBar(false)">📥 Traer Pasaje de Arriba (Paso a Paso)</button>
            <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.pullFromTopPassageBar(true)">⚡ Traer con Pre-división Offline</button>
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
              <label style="font-size:0.74rem;cursor:pointer;" title="Si está marcado, carga el pasaje en Español desde nuestras 9 Biblias locales en vez del inglés ESV">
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
            <strong style="font-size:0.85rem;">Ritmo de estudio:</strong>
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
          <button type="button" class="st-btn primary" onclick="PhrasingStudio.startFromCustomText(false)">
            ✍️ Comenzar Pase 1 Yo Mismo (Paso a Paso)
          </button>
          <button type="button" class="st-btn secondary" onclick="PhrasingStudio.startFromCustomText(true)" title="Pre-divide con el motor gramatical local sin internet">
            ⚡ Iniciar con Borrador Heurístico (100% Offline)
          </button>
          <button type="button" class="st-btn success" onclick="PhrasingStudio.runFullAiAutopilot()" ${aiBusy ? 'disabled' : ''}>
            ${aiBusy ? '⏳ Analizando pasaje con IA…' : '🤖 Hacer Todo el Proceso con IA (Paso a Paso)'}
          </button>
          <label class="st-btn secondary" style="cursor:pointer;">
            ⬆ Importar JSON
            <input type="file" accept=".json" style="display:none;" onchange="PhrasingStudio.importJsonFile(this.files[0])" />
          </label>
        </div>

        <div class="st-demo-links">
          <strong>🎓 Modelos completos resueltos 100% Offline (sin API Key):</strong>
          <button type="button" class="st-link-btn" onclick="PhrasingStudio.loadPreset('jn316_es', true)">Juan 3:16 resuelto</button> •
          <button type="button" class="st-link-btn" onclick="PhrasingStudio.loadPreset('2ti27_es', true)">2 Timoteo 2:7 resuelto</button> •
          <button type="button" class="st-link-btn" onclick="PhrasingStudio.loadPreset('2ts1_es', true)">2 Tesalonicenses 1:1–4 resuelto</button>
        </div>
      </div>
    `;
  }

  function renderInteractiveCanvas() {
    const visible = getVisibleLines();
    let banner = '';

    if (pickingAnchorForId) {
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
          <span>🤖 <strong>Demostración Completa por IA:</strong> Genera o regenera automáticamente los 5 pases para <strong>${esc(state.passageRef)}</strong>.</span>
          <div style="display:flex; gap:6px;">
            <button type="button" class="st-btn success st-sm" onclick="PhrasingStudio.runFullAiAutopilot()" ${aiBusy ? 'disabled' : ''}>
              ${aiBusy ? '⏳ Procesando…' : '▶ Ejecutar Proceso Completo con IA'}
            </button>
            <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.goToPass(0)">Cambiar pasaje</button>
          </div>
        </div>
      `;
    }
    if (state.walkthroughNotes) {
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

    const coachBtns = `
      <div class="st-canvas-toolbar">
        <div style="font-size:0.82rem; opacity:0.88;">
          ${state.currentPass === 1 ? '💡 Pasa el cursor entre dos palabras y haz clic en la barra roja <strong>|</strong> para dividir.' : ''}
          ${state.currentPass === 2 ? '💡 Usa <strong>◀ / ▶</strong> para sangrar subordinadas y <strong>☰</strong> para alinear miembros de una lista.' : ''}
          ${state.currentPass === 3 ? '💡 Conecta cada frase sangrada: 🟦 Genitiva (azul), 🟩 Relativa (verde) y 🟨 Subordinada (amarilla).' : ''}
          ${state.currentPass === 4 ? (state.subStage4 === 'genitives' ? '💡 Asigna una de las <strong>19 Relaciones de Genitivo (🟦)</strong> con ayuda de su prueba diagnóstica.' : '💡 Etiqueta cada subordinada (🟨); arriba del menú verás las <strong>⭐ Recomendadas</strong> para ese tipo de frase.') : ''}
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.runOfflineReview()">✅ Revisar Pase (Offline)</button>
          ${(state.mode !== 'offline' || hasAiReady()) ? `
            <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.askAiCoach('hint')" ${aiBusy ? 'disabled' : ''}>💡 Pista IA</button>
            <button type="button" class="st-btn primary st-sm" onclick="PhrasingStudio.askAiCoach('review')" ${aiBusy ? 'disabled' : ''}>${aiBusy ? '⏳…' : '🧑‍🏫 Evaluar con IA'}</button>
          ` : ''}
        </div>
      </div>
    `;

    let rowsHtml = '';
    visible.forEach(({ line: ln, isContext }) => {
      const globalIdx = state.lines.indexOf(ln);
      const isSelected = state.selectedLineId === ln.id;
      const effIndent = state.currentPass >= 2 ? (ln.indent || 0) : 0;
      const isAnchorCandidate = pickingAnchorForId && pickingAnchorForId !== ln.id;
      const isWordTargetRow = pickingTargetWordForId && (() => {
        const src = state.lines.find(x => x.id === pickingTargetWordForId);
        return src && src.anchorId === ln.id;
      })();

      const dotCls = ln.type === 'Genitive' ? 'blue' : (ln.type === 'Relative' ? 'green' : (effIndent > 0 ? 'yellow' : ''));

      rowsHtml += `
        <div class="st-row ${isSelected ? 'selected' : ''} ${isContext ? 'is-context' : ''}" data-id="${esc(ln.id)}"
          onclick="PhrasingStudio.selectLine('${esc(ln.id)}')">
          <div class="st-row-main" style="padding-left:${34 + effIndent * 28}px;">
            <span class="st-node-dot ${dotCls} ${effIndent === 0 && state.currentPass >= 2 ? 'main-dot' : ''}"
              title="${effIndent === 0 && state.currentPass >= 2 ? 'Proposición principal (nivel 0)' : 'Nodo de frase'}"></span>
            <span class="st-v-tag">v.${esc(ln.verse)}</span>
            ${ln.isExtracted ? '<span class="st-badge extracted" title="Frase extraída dejando «…» (L1.6)">Extraída</span>' : ''}
            ${state.currentPass >= 2 && ln.isList ? '<span class="st-badge list-b" title="Miembro coordinado de una lista (L2.5)">☰ Lista</span>' : ''}
            <div class="st-phrase-text">${renderPhraseWords(ln, isContext, isWordTargetRow)}</div>
            ${renderInlineBadges(ln)}
          </div>
          ${!isContext ? `<div class="st-row-controls" onclick="event.stopPropagation()">${renderRowControls(ln, globalIdx, isAnchorCandidate)}</div>` : (
            isAnchorCandidate ? `<div class="st-row-controls" onclick="event.stopPropagation()"><button type="button" class="st-btn success st-xs" onclick="PhrasingStudio.selectAnchorTarget('${esc(ln.id)}')">⚓ Anclar aquí (v.${esc(ln.verse)})</button></div>` : ''
          )}
        </div>
      `;
    });

    return `
      ${walkNote}
      ${banner}
      ${coachBtns}
      <div class="st-canvas-box" id="studio-canvas-rows">
        <svg id="studio-arrows-svg" class="st-arrows-svg"></svg>
        ${rowsHtml}
      </div>
    `;
  }

  function renderPhraseWords(ln, isContext, isWordTargetRow) {
    const words = (ln.text || '').trim().split(/\s+/).filter(Boolean);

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

    if (state.currentPass === 1 && !isContext) {
      return words.map((w, i) => {
        const splitBtn = i > 0
          ? `<span class="st-split-gap" title="Clic para dividir nueva frase aquí" onclick="event.stopPropagation(); PhrasingStudio.splitLineAtWord('${esc(ln.id)}', ${i})"><span class="st-split-bar"></span></span>`
          : '';
        return `${splitBtn}<span class="st-word">${esc(w)}</span>`;
      }).join('');
    }

    const targetedWords = new Set(
      state.lines
        .filter(other => other.anchorId === ln.id && other.targetWord)
        .map(other => other.targetWord.toLowerCase())
    );
    if (state.currentPass >= 3 && targetedWords.size > 0) {
      return words.map(w => {
        const clean = w.replace(/^[,.;:!?«"“‘'(\[]+|[,.;:!?»"”’')\]]+$/g, '').toLowerCase();
        if (targetedWords.has(clean)) {
          return `<span class="st-target-noun" title="Sustantivo núcleo/antecedente modificado">${esc(w)}</span>`;
        }
        return esc(w);
      }).join(' ');
    }

    return esc(ln.text);
  }

  function renderInlineBadges(ln) {
    let b = '';
    const pt = K.getPhraseType(ln.type);
    if (pt) {
      b += `<span class="st-type-pill" style="border-color:${pt.color}; color:${pt.color};">${esc(pt.es)}</span>`;
    }
    if (state.currentPass >= 3 && ln.targetWord && (ln.type === 'Genitive' || ln.type === 'Relative')) {
      const cls = ln.type === 'Relative' ? 'green' : 'blue';
      b += `<span class="st-rel-pill ${cls}">→ «${esc(ln.targetWord)}»</span>`;
    }
    if (state.currentPass >= 4) {
      if (ln.type === 'Genitive' && ln.genRel) {
        const g = K.getGenitive(ln.genRel);
        b += `<span class="st-rel-pill gen">🟦 Gen: ${esc(g ? g.es.replace(/^\d+\.\s*/, '') : ln.genRel)}</span>`;
      } else if (ln.rel) {
        const r = K.getRelationship(ln.rel);
        b += `<span class="st-rel-pill">🟨 ${esc(r ? r.es : ln.rel)}</span>`;
      }
    }
    return b;
  }

  function renderRowControls(ln, globalIdx, isAnchorCandidate) {
    if (isAnchorCandidate) {
      return `<button type="button" class="st-btn success st-xs" onclick="PhrasingStudio.selectAnchorTarget('${esc(ln.id)}')">⚓ Anclar aquí</button>`;
    }

    if (state.currentPass === 1) {
      const opts = K.PHRASE_TYPES.map(t => `<option value="${t.id}" ${ln.type === t.id ? 'selected' : ''}>${esc(t.es)} (${t.en})</option>`).join('');
      return `
        <select class="st-sel" onchange="PhrasingStudio.setLineField('${esc(ln.id)}', 'type', this.value)">
          <option value="">-- 9 Tipos de Frases --</option>
          ${opts}
        </select>
        <button type="button" class="st-btn secondary st-xs" onclick="PhrasingStudio.toggleExtractMode('${esc(ln.id)}')" title="Extraer frase incrustada dejando «…» (Regla de Oro L1.6)">📤 Extraer</button>
        ${globalIdx > 0 ? `<button type="button" class="st-btn secondary st-xs" onclick="PhrasingStudio.mergeWithPrev('${esc(ln.id)}')" title="Unir con la frase superior">⤴ Unir</button>` : ''}
      `;
    }

    if (state.currentPass === 2) {
      return `
        <button type="button" class="st-btn secondary st-xs" onclick="PhrasingStudio.changeIndent('${esc(ln.id)}', -1)" ${(ln.indent || 0) <= 0 ? 'disabled' : ''} title="Reducir sangría">◀</button>
        <span style="font-size:0.76rem; min-width:38px; text-align:center;">Niv. ${ln.indent || 0}</span>
        <button type="button" class="st-btn secondary st-xs" onclick="PhrasingStudio.changeIndent('${esc(ln.id)}', 1)" title="Aumentar sangría">▶</button>
        ${(ln.indent || 0) > 0 ? `<button type="button" class="st-btn ${ln.isList ? 'primary' : 'secondary'} st-xs" onclick="PhrasingStudio.toggleListMember('${esc(ln.id)}')" title="Marcar como 2.º+ miembro coordinado de una lista (L2.5)">☰ Lista</button>` : '<span class="st-main-tag">Principal</span>'}
      `;
    }

    if (state.currentPass === 3) {
      if ((ln.indent || 0) === 0) return `<span class="st-main-tag">Frase Principal (sin flecha)</span>`;
      if (ln.isList) {
        return `
          <span style="font-size:0.76rem; opacity:0.8;">☰ Miembro de lista (L2.5)</span>
          <button type="button" class="st-btn secondary st-xs" onclick="PhrasingStudio.toggleListMember('${esc(ln.id)}')">Quitar Lista</button>
        `;
      }
      const anchorIdx = ln.anchorId ? state.lines.findIndex(x => x.id === ln.anchorId) : -1;
      const anchorLabel = anchorIdx >= 0 ? `Ancla: #${anchorIdx + 1}` : 'Sin flecha';
      const arrowIcon = ln.type === 'Genitive' ? '🟦' : (ln.type === 'Relative' ? '🟩' : '🟨');
      return `
        <button type="button" class="st-btn ${ln.anchorId ? 'secondary' : 'primary'} st-xs" onclick="PhrasingStudio.startPickAnchor('${esc(ln.id)}')">
          ${arrowIcon} ${ln.anchorId ? esc(anchorLabel) + ' (cambiar)' : 'Conectar a Ancla'}
        </button>
        ${(ln.type === 'Genitive' || ln.type === 'Relative') && ln.anchorId ? `
          <button type="button" class="st-btn secondary st-xs" onclick="PhrasingStudio.pickWordFor('${esc(ln.id)}')" title="Elegir sustantivo cabeza/antecedente en la frase ancla">${ln.type === 'Relative' ? '🟩' : '🟦'} Sustantivo</button>
        ` : ''}
        ${ln.anchorId ? `<button type="button" class="st-btn secondary st-xs" onclick="PhrasingStudio.clearAnchor('${esc(ln.id)}')" title="Quitar flecha">✕</button>` : ''}
      `;
    }

    if (state.currentPass === 4) {
      if (state.subStage4 === 'genitives') {
        if (ln.type !== 'Genitive') return `<span style="font-size:0.75rem; opacity:0.7;">No es Genitiva</span>`;
        const gOpts = K.GENITIVES_19.map(g => `<option value="${g.id}" ${ln.genRel === g.id ? 'selected' : ''}>${esc(g.es)} (${g.en})</option>`).join('');
        return `
          <select class="st-sel" onchange="PhrasingStudio.setLineField('${esc(ln.id)}', 'genRel', this.value)">
            <option value="">-- Elegir relación de Genitivo (19) --</option>
            ${gOpts}
          </select>
        `;
      } else {
        if ((ln.indent || 0) === 0) return `<span class="st-main-tag">Principal</span>`;
        if (ln.type === 'Genitive') return `<span style="font-size:0.76rem; color:#2563eb; font-weight:600;">🟦 Se etiqueta en 4B (Genitivos) →</span>`;
        if (ln.type === 'Relative') return `<span style="font-size:0.76rem; color:#16a34a; font-weight:600;">🟩 Relativa → modifica antecedente (sin etiq.)</span>`;

        const pt = K.getPhraseType(ln.type);
        const recSet = new Set(pt ? pt.allowedRels : []);
        const recommended = K.RELATIONSHIPS_27.filter(r => recSet.has(r.id));
        const fam1 = K.RELATIONSHIPS_27.filter(r => r.family === 'distinta');
        const fam2 = K.RELATIONSHIPS_27.filter(r => r.family === 'reiteracion');
        const fam3 = K.RELATIONSHIPS_27.filter(r => r.family === 'contraria');

        return `
          <select class="st-sel" onchange="PhrasingStudio.setLineField('${esc(ln.id)}', 'rel', this.value)">
            <option value="">-- Elegir relación subordinada (27) --</option>
            ${recommended.length ? `<optgroup label="⭐ Recomendadas para ${esc(pt.es)} (L7–L9)">
              ${recommended.map(r => `<option value="${r.id}" ${ln.rel === r.id ? 'selected' : ''}>${esc(r.es)} (${r.en})</option>`).join('')}
            </optgroup>` : ''}
            <optgroup label="1. Apoyo por Declaración Distinta (11)">
              ${fam1.map(r => `<option value="${r.id}" ${ln.rel === r.id ? 'selected' : ''}>${esc(r.es)} (${r.en})</option>`).join('')}
            </optgroup>
            <optgroup label="2. Apoyo por Reiteración (15)">
              ${fam2.map(r => `<option value="${r.id}" ${ln.rel === r.id ? 'selected' : ''}>${esc(r.es)} (${r.en})</option>`).join('')}
            </optgroup>
            <optgroup label="3. Apoyo por Declaración Contraria (1)">
              ${fam3.map(r => `<option value="${r.id}" ${ln.rel === r.id ? 'selected' : ''}>${esc(r.es)} (${r.en})</option>`).join('')}
            </optgroup>
          </select>
        `;
      }
    }
    return '';
  }

  function renderPass5Savor() {
    const mainLines = state.lines.filter(l => (l.indent || 0) === 0);
    return `
      <div class="st-card" style="margin-bottom:16px;">
        <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px;">
          <h4 style="margin:0;">📊 Diagrama Completo y Bosquejo Estructural (${esc(state.passageRef)})</h4>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" class="st-btn primary st-sm" onclick="PhrasingStudio.sendDiagramToFreeCanvas()">🎨 Pasar a Lienzo (9 Colores / Strong / PDF)</button>
            <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.copyPlainDiagram()">📋 Copiar texto</button>
            <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.exportJson()">⬇ Exportar JSON</button>
            <button type="button" class="st-btn success st-sm" onclick="PhrasingStudio.saveCurrentStudyToList()">💾 Guardar en Mis Estudios</button>
          </div>
        </div>

        <div class="st-canvas-box" id="studio-canvas-rows" style="margin-bottom:14px;">
          <svg id="studio-arrows-svg" class="st-arrows-svg"></svg>
          ${state.lines.map(ln => {
            const effIndent = ln.indent || 0;
            const dotCls = ln.type === 'Genitive' ? 'blue' : (ln.type === 'Relative' ? 'green' : (effIndent > 0 ? 'yellow' : ''));
            return `
              ${effIndent === 0 ? `
                <div class="st-outline-row">
                  <input type="text" value="${esc(ln.outline || '')}" placeholder="+ Encabezado de bosquejo para esta proposición principal (opcional)..."
                    onchange="PhrasingStudio.setLineField('${esc(ln.id)}', 'outline', this.value)" />
                </div>
              ` : ''}
              <div class="st-row ${state.selectedLineId === ln.id ? 'selected' : ''}" data-id="${esc(ln.id)}" onclick="PhrasingStudio.selectLine('${esc(ln.id)}')">
                <div class="st-row-main" style="padding-left:${34 + effIndent * 28}px;">
                  <span class="st-node-dot ${dotCls} ${effIndent === 0 ? 'main-dot' : ''}"></span>
                  <span class="st-v-tag">v.${esc(ln.verse)}</span>
                  <div class="st-phrase-text">${renderPhraseWords(ln, true, false)}</div>
                  ${renderInlineBadges(ln)}
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <label class="st-lbl">🎯 Idea Exegética Central del Pasaje (${mainLines.length} proposición${mainLines.length === 1 ? '' : 'es'} principal${mainLines.length === 1 ? '' : 'es'} en margen izquierdo)</label>
        <textarea class="st-input" rows="2" placeholder="Resume en una sola oración el argumento central del autor..."
          onchange="PhrasingStudio.setSavorField('mainIdea', this.value)">${esc(state.savor.mainIdea || '')}</textarea>
      </div>

      <div class="st-card">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
          <h4 style="margin:0;">🍽️ Saborear la Palabra: Cabeza, Corazón y Manos (Lección 6.2 y Paso 5.2 EBI)</h4>
          <div style="display:flex; gap:6px;">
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

  // ==========================================================================
  // PANEL LATERAL DERECHO: 3 PESTAÑAS (AULA | GRAMÁTICA & GRIEGO | TUTOR)
  // ==========================================================================
  function renderRightPanel(passInfo) {
    const selLn = state.lines.find(l => l.id === state.selectedLineId) || state.lines[0] || null;
    const prevLn = selLn ? state.lines[state.lines.indexOf(selLn) - 1] : null;
    const liveHint = selLn ? Engine.detectPhraseHint(selLn.text, prevLn) : null;

    let body = '';
    if (state.rightTab === 'learn') {
      if (selLn && state.currentPass >= 1) {
        const pt = K.getPhraseType(selLn.type);
        const rel = K.getRelationship(selLn.rel);
        const gen = K.getGenitive(selLn.genRel);
        body += `
          <div class="st-side-box highlight">
            <div style="font-size:0.75rem; text-transform:uppercase; font-weight:700; color:#b45309;">Frase Seleccionada (v.${esc(selLn.verse)})</div>
            <div style="font-weight:700; margin:4px 0 8px;">«${esc(selLn.text)}»</div>
            ${selLn.note ? `<div class="st-note-chip">👨‍🏫 <strong>Nota:</strong> ${esc(selLn.note)}</div>` : ''}
            ${liveHint ? `<div style="font-size:0.81rem; opacity:0.86; margin-top:6px;">🔎 <strong>Análisis local:</strong> ${esc(liveHint.reason)}</div>` : ''}
            ${pt ? `
              <div style="margin-top:8px; padding-top:8px; border-top:1px dashed rgba(148,163,184,0.35); font-size:0.81rem;">
                <strong>Tipo: ${esc(pt.es)}</strong> — ${esc(pt.shortDesc)}<br>
                <button type="button" class="st-link-btn" onclick="PhrasingStudio.jumpToCourseStep(${pt.lessonLink.lessonId}, '${pt.lessonLink.stepNum}')">📖 Ir a ${esc(pt.lessonLink.label)} →</button>
              </div>
            ` : ''}
            ${rel && state.currentPass >= 4 ? `
              <div style="margin-top:8px; padding-top:8px; border-top:1px dashed rgba(148,163,184,0.35); font-size:0.81rem;">
                <strong>🟨 Relación: ${esc(rel.es)} (${esc(rel.en)})</strong><br>
                ${esc(rel.summary)}<br>
                <em>🧪 Prueba:</em> ${esc(rel.testQuestion)}
              </div>
            ` : ''}
            ${gen && state.currentPass >= 4 ? `
              <div style="margin-top:8px; padding-top:8px; border-top:1px dashed rgba(148,163,184,0.35); font-size:0.81rem;">
                <strong>🟦 Genitivo: ${esc(gen.es)}</strong><br>
                ${esc(gen.summary)}<br>
                <em>🧪 Prueba diagnóstica:</em> ${esc(gen.diagnosticTest)}
              </div>
            ` : ''}
          </div>
        `;
      }

      body += `
        <div class="st-side-box">
          <h4 style="margin:0 0 6px;">${esc(passInfo.title)}</h4>
          <p style="font-size:0.83rem; margin:0 0 10px;">${esc(passInfo.goal)}</p>
          <div style="font-size:0.8rem; font-weight:700; margin-bottom:4px;">📏 Reglas de oro del curso:</div>
          <ul style="margin:0 0 10px; padding-left:18px; font-size:0.81rem;">
            ${passInfo.goldenRules.map(r => `<li style="margin-bottom:5px;">${esc(r)}</li>`).join('')}
          </ul>
          <div style="font-size:0.8rem; font-weight:700; margin-bottom:5px;">🔗 Repasar en el Curso EQUIP (Paso 2.5):</div>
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
      // PESTAÑA 2 NUEVA: RAYOS X GRAMATICAL (ExegesisGrammarDB) + STRONG/INTERLINEAL + 9 BIBLIAS LOCALES
      const gramAnalysis = (selLn && window.ExegesisGrammarDB)
        ? window.ExegesisGrammarDB.analyzePhrase(selLn.text)
        : { greekPreps: [], discourseRels: [], expressions: [], morphology: [] };

      const selVerse = selLn ? selLn.verse : (state.activeVerse !== 'all' ? state.activeVerse : (state.verses[0] ? state.verses[0].verse : '1'));
      loadParallelLocalVersionsForVerse(selVerse);

      const quickHits = (inlineGrammarQuery.trim() && window.ExegesisGrammarDB)
        ? window.ExegesisGrammarDB.search(inlineGrammarQuery).slice(0, 5)
        : [];

      if (selLn) {
        const words = selLn.text.split(/\s+/).map(w => w.replace(/^[,.;:!?«"“‘'(\[]+|[,.;:!?»"”’')\]]+$/g, '')).filter(w => w && w !== '…');
        body += `
          <div class="st-side-box highlight">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
              <strong style="font-size:0.83rem;">🏛️ Léxico Strong e Interlineal (v.${esc(selLn.verse)})</strong>
              <button type="button" class="st-link-btn" onclick="PhrasingStudio.openChapterInterlinear()">📖 Interlineal Cap.</button>
            </div>
            <div style="font-size:0.76rem;opacity:0.8;margin:4px 0 6px;">Haz clic en cualquier palabra para abrir Strong (${state.bibleMeta && state.bibleMeta.testament === 'AT' ? 'Hebreo' : 'Griego'}):</div>
            <div style="display:flex;flex-wrap:wrap;gap:4px;">
              ${words.map(w => `<button type="button" class="st-chip-link" onclick="PhrasingStudio.openWordStrong('${esc(w)}')">🔍 ${esc(w)}</button>`).join('')}
            </div>
          </div>
        `;

        if (gramAnalysis.greekPreps.length || gramAnalysis.discourseRels.length || gramAnalysis.expressions.length) {
          body += `
            <div class="st-side-box">
              <strong style="font-size:0.84rem; display:block; margin-bottom:6px;">🧬 Rayos X de «Búsqueda Gramatical» en esta frase</strong>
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
                  ${dr.greekConnectors ? `<br><small>🏛️ Griego habitual: <code>${esc(dr.greekConnectors)}</code></small>` : ''}
                </div>
              `).join('')}
              ${gramAnalysis.expressions.map(ex => `
                <div class="st-gram-hit">
                  <strong>📌 Locución «${esc(ex.title)}»:</strong> ${esc(ex.morphology)} ${esc(ex.function)}
                </div>
              `).join('')}
            </div>
          `;
        }
      }

      body += `
        <div class="st-side-box">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <strong style="font-size:0.84rem;">🔎 Consulta Rápida en Búsqueda Gramatical</strong>
            <button type="button" class="st-link-btn" onclick="window.openGrammarSearchWithQuery('${esc(inlineGrammarQuery)}')">↗ Vista completa</button>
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
          ` : (inlineGrammarQuery.trim() ? `<div style="font-size:0.78rem;opacity:0.75;margin-top:6px;">Sin resultados exactos para «${esc(inlineGrammarQuery)}».</div>` : '')}
        </div>
      `;

      // Comparador Offline de nuestras 9 Biblias Locales (Lección 3.4)
      body += `
        <div class="st-side-box">
          <strong style="font-size:0.84rem;display:block;margin-bottom:4px;">📚 Comparar v.${esc(selVerse)} en nuestras Biblias Locales (L3.4)</strong>
          ${bibleCompareCache.rows.length ? `
            <div style="max-height:190px;overflow-y:auto;display:flex;flex-direction:column;gap:5px;margin-top:6px;">
              ${bibleCompareCache.rows.map(r => `
                <div class="st-gram-hit">
                  <strong style="color:#2563eb;">${esc(r.ver)}:</strong> ${esc(r.text)}
                </div>
              `).join('')}
            </div>
          ` : `<div style="font-size:0.78rem;opacity:0.78;">${bibleCompareCache.loading ? '⏳ Consultando ./biblias/…' : 'Carga un pasaje desde las Biblias locales para comparar LBLA, RVR1960, NBLA, NVI y NTV sin internet.'}</div>`}
        </div>
      `;
    } else {
      // PESTAÑA 3: TUTOR Y REVISIÓN (OFFLINE + IA)
      body += `<div class="st-side-box">`;
      if (state.feedback) {
        const badgeTxt = state.feedback.source === 'ai' ? '🤖 Tutor IA' : '🧭 Revisor Local Offline';
        body += `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
            <strong style="font-size:0.84rem;">${badgeTxt}</strong>
            <span style="font-size:0.75rem; color:${state.feedback.ok ? '#16a34a' : '#d97706'}; font-weight:700;">${state.feedback.ok ? '✓ Listo' : 'Observaciones'}</span>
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
            Pulsa <strong>«✅ Revisar Pase (Offline)»</strong>${hasAiReady() ? ' o <strong>«🧑‍🏫 Evaluar con IA»</strong>' : ''} para recibir retroalimentación detallada sobre este pase.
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
        <button type="button" class="st-side-tab ${state.rightTab === 'learn' ? 'active' : ''}" onclick="PhrasingStudio.setRightTab('learn')">📚 Aula</button>
        <button type="button" class="st-side-tab ${state.rightTab === 'grammar' ? 'active' : ''}" onclick="PhrasingStudio.setRightTab('grammar')">🔎 Gramática</button>
        <button type="button" class="st-side-tab ${state.rightTab === 'tutor' ? 'active' : ''}" onclick="PhrasingStudio.setRightTab('tutor')">🧑‍🏫 Tutor</button>
      </div>
      ${body}
    `;
  }

  function renderStepFooter() {
    if (state.currentPass === 0) return '';
    const vIdx = state.verses.findIndex(v => v.verse === state.activeVerse);
    const hasNextVerse = state.activeVerse !== 'all' && vIdx >= 0 && vIdx + 1 < state.verses.length && state.currentPass <= 4;

    let nextBtnLabel = 'Siguiente Pase →';
    if (state.currentPass === 4 && state.subStage4 === 'rels') {
      nextBtnLabel = 'Ir a Fase 4B: Genitivos (🟦) →';
    } else if (state.currentPass === 5) {
      nextBtnLabel = '🔄 Nuevo Pasaje';
    }

    return `
      <div class="st-footer-nav">
        <button type="button" class="st-btn secondary" onclick="PhrasingStudio.stepPrev()">← Etapa anterior</button>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          ${hasNextVerse ? `
            <button type="button" class="st-btn secondary" onclick="PhrasingStudio.setActiveVerse('${esc(state.verses[vIdx + 1].verse)}')">
              Siguiente versículo (v. ${esc(state.verses[vIdx + 1].verse)}) en este Pase →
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
          <h3 style="margin-top:0;">⚙️ Conexión de Inteligencia Artificial (Integrada)</h3>
          <div class="st-side-box highlight" style="margin-bottom:12px;">
            <label style="display:flex;align-items:center;gap:8px;font-weight:700;cursor:pointer;">
              <input type="checkbox" id="ai-use-global-chk" ${aiConfig.useGlobalAppKeys !== false ? 'checked' : ''} onchange="PhrasingStudio.syncModalProvider()" />
              Usar automáticamente mis API Keys de «⚙️ Configuración Global»
            </label>
            <div style="font-size:0.82rem;margin-top:6px;">
              Estado actual en Configuración Global:
              ${glob.ready
                ? `<strong style="color:#16a34a;">✅ ${esc(glob.label)} lista para usar</strong>`
                : `<strong style="color:#d97706;">⚠️ Aún no has guardado una API Key en Configuración Global</strong>`
              }
            </div>
            <div style="margin-top:8px;">
              <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.closeAiModal(); if(window.selectMainSection) window.selectMainSection('configGeneral');">⚙️ Ir a Configuración Global de IA</button>
            </div>
          </div>

          <details ${aiConfig.useGlobalAppKeys === false ? 'open' : ''}>
            <summary style="cursor:pointer;font-size:0.84rem;font-weight:600;margin-bottom:8px;">Opciones avanzadas: Usar un proveedor/endpoint personalizado (OpenAI, Ollama, Groq…)</summary>
            <label style="display:flex; align-items:center; gap:8px; font-weight:600; margin:8px 0; cursor:pointer; font-size:0.84rem;">
              <input type="checkbox" id="ai-enabled-chk" ${aiConfig.enabled ? 'checked' : ''} onchange="PhrasingStudio.syncModalProvider()" />
              Habilitar clave personalizada independiente
            </label>
            <div style="margin-bottom:8px;">
              <label class="st-lbl">Proveedor</label>
              <select id="ai-provider-sel" class="st-input" onchange="PhrasingStudio.syncModalProvider()">
                <option value="gemini" ${aiConfig.provider === 'gemini' ? 'selected' : ''}>Google Gemini API</option>
                <option value="openai" ${aiConfig.provider === 'openai' ? 'selected' : ''}>OpenAI / Compatible (OpenRouter, Groq, Ollama)</option>
              </select>
            </div>
            <div style="margin-bottom:8px;">
              <label class="st-lbl">API Key personalizada</label>
              <input type="password" id="ai-key-inp" class="st-input" value="${esc(aiConfig.apiKey)}" placeholder="AIza... o sk-..." />
            </div>
            <div style="display:grid; grid-template-columns: 1fr 1fr; gap:8px; margin-bottom:10px;">
              <div>
                <label class="st-lbl">Modelo</label>
                <input type="text" id="ai-model-inp" class="st-input" value="${esc(aiConfig.model)}" />
              </div>
              <div>
                <label class="st-lbl">Endpoint Base (OpenAI)</label>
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
            <button type="button" class="st-btn success st-sm" onclick="PhrasingStudio.saveCurrentStudyToList()">💾 Guardar estudio actual ahora</button>
            <button type="button" class="st-btn secondary st-sm" onclick="PhrasingStudio.closeSavedModal()">Cerrar</button>
          </div>
        </div>
      </div>
    `;
  }

  function setMode(m) {
    state.mode = m;
    if ((m === 'copilot' || m === 'autopilot') && !hasAiReady()) {
      aiConfig.showModal = true;
    }
    if (m === 'autopilot' && state.currentPass !== 0) {
      state.rightTab = 'tutor';
    }
    saveStorage();
    render();
  }

  function goToPass(n) {
    pickingAnchorForId = null;
    pickingTargetWordForId = null;
    extractState = null;
    state.currentPass = n;
    state.feedback = null;
    saveStorage();
    render();
  }

  function stepNext() {
    if (state.currentPass === 4 && state.subStage4 === 'rels') {
      state.subStage4 = 'genitives';
      state.feedback = null;
      saveStorage();
      render();
      return;
    }
    if (state.currentPass < 5) {
      state.currentPass++;
      if (state.currentPass === 4) state.subStage4 = 'rels';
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
    if (state.currentPass === 4 && state.subStage4 === 'genitives') {
      state.subStage4 = 'rels';
      saveStorage();
      render();
      return;
    }
    if (state.currentPass > 0) {
      state.currentPass--;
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

  window.addEventListener('resize', () => {
    requestAnimationFrame(drawSvgArrows);
  });

  loadStorage();
  document.addEventListener('DOMContentLoaded', () => {
    render();
  });

  return {
    init: render,
    render,
    redrawArrows: () => requestAnimationFrame(drawSvgArrows),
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
    selectLine: id => { state.selectedLineId = id; render(); },
    splitLineAtWord,
    mergeWithPrev,
    toggleExtractMode,
    clickExtractWord,
    confirmExtract,
    setLineField,
    changeIndent,
    toggleListMember,
    startPickAnchor,
    selectAnchorTarget,
    pickWordFor: id => { pickingTargetWordForId = id; render(); },
    selectTargetWord,
    skipTargetWord: () => { pickingTargetWordForId = null; render(); },
    clearAnchor,
    setSavorField: (k, v) => { state.savor[k] = v; saveStorage(); },
    runOfflineReview,
    runFullAiAutopilot,
    askAiCoach,
    sendTutorQuestion,
    onInlineGrammarSearch,
    sendDiagramToFreeCanvas,
    sendStudyToMainAiAssistant,
    openWordStrong,
    openChapterInterlinear,
    openAiModal: () => { aiConfig.showModal = true; render(); },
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
