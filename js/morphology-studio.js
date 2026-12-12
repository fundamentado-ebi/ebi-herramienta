// ============================================================================
// MÓDULO 1: GRAMÁTICA INICIAL — LOS 9 COLORES MORFOLÓGICOS (PASO 1 EN MESA)
// Espejo práctico 1:1 del Curso 01 «Morfología y 9 Colores» (antes de Markup):
//  - Paleta oficial de los 9 Colores Analíticos sincronizada con Configuración Global
//  - Coloreado manual (Clic / Shift+Clic) + 🪄 Auto-colorear Gramática 100% Offline
//  - Registro Vivo y Editable abajo agrupado por las 9 Categorías Morfológicas
//  - Menú Contextual (Clic Derecho): Strong Hebreo/Griego, Interlineal, Gramática y Notas
//  - Exportación PNG, PDF Vertical/Horizontal, Texto y JSON + Puente a Markup y DIALS
// ============================================================================
window.MorphologyStudio = (function () {
  const STUDIO_KEY = 'ebi_morphology_studio_v1';
  const SAVED_KEY = 'ebi_morphology_saved_list_v1';

  const DEFAULT_CATEGORIES = [
    { id: 'sustantivo', label: 'Sustantivos', short: 'Sustantivos', defaultHex: '#dc3545', icon: '🔴', roleDesc: 'Personas, lugares, objetos y conceptos teológicos (ej. Dios, reino, redención, pecado).' },
    { id: 'verbo', label: 'Verbos', short: 'Verbos', defaultHex: '#28a745', icon: '🟢', roleDesc: 'Acciones, estados, imperativos, participios e infinitivos que mueven la oración.' },
    { id: 'pronombre', label: 'Pronombres', short: 'Pronombres', defaultHex: '#6f42c1', icon: '🟣', roleDesc: 'Sustitutos nominales: personales, posesivos, relativos y demostrativos (Él, nos, quien, su).' },
    { id: 'determinante', label: 'Artículos / Det.', short: 'Artículos / Det.', defaultHex: '#fd7e14', icon: '🟠', roleDesc: 'Artículos definidos/indefinidos y determinantes cuantificadores (el, la, los, un, todo).' },
    { id: 'genitivo', label: 'Genitivos («de / del»)', short: 'Genitivos', defaultHex: '#007bff', icon: '🔵', roleDesc: 'Construcciones con «de / del» que modifican o especifican a un sustantivo antecedente.' },
    { id: 'preposicion', label: 'Preposiciones', short: 'Preposiciones', defaultHex: '#eab308', icon: '🟡', roleDesc: 'Palabras de relación espacial, temporal, instrumental o esférica (en, a, al, por, para, con).' },
    { id: 'adjetivo', label: 'Adjetivos', short: 'Adjetivos', defaultHex: '#e91e63', icon: '🌸', roleDesc: 'Cualidades, epítetos y atributos que califican al sustantivo (santo, amado, perfecto, eterno).' },
    { id: 'adverbio', label: 'Adverbios / Conj.', short: 'Adverbios / Conj.', defaultHex: '#6c757d', icon: '⚪', roleDesc: 'Conectores lógicos (porque, pero, sino, y) y modificadores circunstanciales (siempre, no, así).' },
    { id: 'secundario', label: 'Secundarios', short: 'Secundarios', defaultHex: '#b19cd9', icon: '🪻', roleDesc: 'Auxiliares, partículas enfáticas, interjecciones y elementos complementarios.' }
  ];

  const SAMPLE_PASSAGES = [
    {
      id: 'col1_13_14',
      title: 'Colosenses 1:13–14 (LBLA — Redención en el Hijo)',
      ref: 'Colosenses 1:13–14 (LBLA)',
      bookMeta: { bookName: 'Colosenses', testament: 'NT', abbrev: 'Col', chapter: 1, vStart: 13, vEnd: 14, version: 'LBLA' },
      rawText: '13 Porque Él nos libró del dominio de las tinieblas y nos trasladó al reino de su Hijo amado,\n14 en quien tenemos redención: el perdón de los pecados.'
    },
    {
      id: 'jn3_16',
      title: 'Juan 3:16 (LBLA — El Amor de Dios)',
      ref: 'Juan 3:16 (LBLA)',
      bookMeta: { bookName: 'Juan', testament: 'NT', abbrev: 'Jn', chapter: 3, vStart: 16, vEnd: 16, version: 'LBLA' },
      rawText: '16 Porque de tal manera amó Dios al mundo, que dio a su Hijo unigénito, para que todo aquel que cree en Él, no se pierda, mas tenga vida eterna.'
    },
    {
      id: 'sal19_7_9',
      title: 'Salmo 19:7–9 (LBLA — La Ley del Señor)',
      ref: 'Salmo 19:7–9 (LBLA)',
      bookMeta: { bookName: 'Salmos', testament: 'AT', abbrev: 'Sal', chapter: 19, vStart: 7, vEnd: 9, version: 'LBLA' },
      rawText: '7 La ley del Señor es perfecta, que restaura el alma; el testimonio del Señor es seguro, que hace sabio al sencillo.\n8 Los preceptos del Señor son rectos, que alegran el corazón; el mandamiento del Señor es puro, que alumbra los ojos.\n9 El temor del Señor es limpio, que permanece para siempre; los juicios del Señor son verdaderos, todos ellos justos.'
    },
    {
      id: 'ef2_8_10',
      title: 'Efesios 2:8–10 (LBLA — Salvos por Gracia)',
      ref: 'Efesios 2:8–10 (LBLA)',
      bookMeta: { bookName: 'Efesios', testament: 'NT', abbrev: 'Ef', chapter: 2, vStart: 8, vEnd: 10, version: 'LBLA' },
      rawText: '8 Porque por gracia habéis sido salvados por medio de la fe, y esto no de vosotros, sino que es don de Dios;\n9 no por obras, para que nadie se gloríe.\n10 Porque somos hechura suya, creados en Cristo Jesús para hacer buenas obras, las cuales Dios preparó de antemano para que anduviéramos en ellas.'
    }
  ];

  let undoStack = [];
  let activeBrushId = 'verbo'; // catId | 'eraser' | null
  let brushFilterMode = 'only'; // 'only' | 'all'
  let pinShowAll = false;       // true = mantiene "Ver todos" fijo aunque cambies de pincel
  let hideAllColors = false;    // true = oculta SOLO los colores en el texto (sin borrar ni ocultar flechas/notas)
  let filterCatId = 'all';
  let registryViewMode = 'original'; // 'original' (Strong) | 'exact' (Palabra+Strong) | 'linear' (Orden del texto)

  function getActiveFilterCat() {
    if (!pinShowAll && brushFilterMode === 'only' && activeBrushId && activeBrushId !== 'eraser') {
      return activeBrushId;
    }
    return filterCatId || 'all';
  }
  let exportMenuOpen = false;
  let exportBusy = false;
  let aiBusy = false;
  let ctxState = null;
  let noteModalState = null;
  let lastScanNotice = null;
  let reviewErrors = {}; // 'vIdx:wIdx' -> { expectedCatId, expectedLabel, detail, userCatId, userLabel, word, verse }
  let inlineGrammarQuery = '';
  let bibleCompareCache = { key: '', rows: [], loading: false };

  const ARROW_RELATIONS = [
    { id: 'antecedente',   label: 'Pronombre → Antecedente', color: '#9333ea' },
    { id: 'sujeto_verbo',  label: 'Sujeto → Verbo',          color: '#16a34a' },
    { id: 'modificador',   label: 'Modificador / Adjetivo',  color: '#db2777' },
    { id: 'genitivo',      label: 'Genitivo / Posesión',     color: '#2563eb' },
    { id: 'preposicion',   label: 'Preposición → Objeto',    color: '#d97706' },
    { id: 'paralelo',      label: 'Paralelo / Contraste',    color: '#dc2626' },
    { id: 'personalizada', label: 'Conexión Exegética',      color: '#0f766e' }
  ];

  function getArrowRelMeta(relId) {
    return ARROW_RELATIONS.find(r => r.id === relId) || ARROW_RELATIONS[0];
  }

  function getArrowBrushId(a) {
    if (!a) return '';
    if (a.brushId) return a.brushId;
    if (state.wordColors && state.wordColors[a.fromKey] && state.wordColors[a.fromKey].catId) return state.wordColors[a.fromKey].catId;
    if (state.wordColors && state.wordColors[a.toKey] && state.wordColors[a.toKey].catId) return state.wordColors[a.toKey].catId;
    return '';
  }

  function getVisibleMorphArrows() {
    const all = Array.isArray(state.arrows) ? state.arrows : [];
    const eff = getActiveFilterCat();
    if (eff === 'all') return all;
    return all.filter(a => getArrowBrushId(a) === eff);
  }

  function formatArrowForNotebook(a) {
    const rel = getArrowRelMeta(a.relId);
    const sym = a.bidir ? '⟷' : '⟶';
    const noteTxt = String(a.note || '').trim();
    return `• v.${a.fromVerse} «${a.fromWord}» ${sym} v.${a.toVerse} «${a.toWord}» (${rel.label})${noteTxt ? ': ' + noteTxt : ''}`;
  }

  let arrowMode = false;
  let arrowSource = null; // { key, vIdx, wIdx, verse, word }
  let showArrows = true;
  let selectedArrowId = null;

  let state = {
    mode: 'offline', // 'offline' | 'copilot'
    currentStep: 1,  // 0=Pasaje, 1=Taller 9 Colores
    rightTab: 'summary', // 'summary' | 'lexicon' | 'tutor'
    passageRef: SAMPLE_PASSAGES[0].ref,
    bibleMeta: Object.assign({}, SAMPLE_PASSAGES[0].bookMeta),
    rawText: SAMPLE_PASSAGES[0].rawText,
    verses: parseVerses(SAMPLE_PASSAGES[0].rawText),
    wordColors: {}, // "vIdx:wIdx" -> { catId, detail }
    wordNotes: {},  // "vIdx:wIdx" -> string
    manualNotes: [], // [{ id, verse, word, catId, note }]
    arrows: [],      // [{ id, fromKey, toKey, fromWord, toWord, fromVerse, toVerse, relId, note }]
    arrowsPanelCollapsed: false,
    summaryNote: '',
    selectedToken: null,
    feedback: null,
    tutorChat: [],
    savedModalOpen: false
  };

  function getRootEl() {
    return document.getElementById('morphologyGuidedStudioMount');
  }

  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function uid(p) {
    return (p || 'mp_') + Math.random().toString(36).slice(2, 9);
  }

  function cleanWord(w) {
    if (window.ExegesisLinguistics && window.ExegesisLinguistics.cleanToken) {
      return window.ExegesisLinguistics.cleanToken(w);
    }
    return String(w || '').replace(/^[«»"“”‘’'¿¡(\[{•\-–—]+/, '').replace(/[,.;:!?«»"“”‘’')\]}]+$/g, '').trim();
  }

  function parseVerses(rawText) {
    const clean = String(rawText || '').trim();
    if (!clean) return [];
    return clean.split(/\n+/).map((line, i) => {
      const m = line.trim().match(/^(\d{1,3})\s+(.+)$/);
      return m ? { verse: m[1], text: m[2].trim() } : { verse: String(i + 1), text: line.trim() };
    }).filter(v => v.text);
  }

  function getPalette() {
    let customSaved = null;
    try { customSaved = JSON.parse(localStorage.getItem('exegesisColorConfig') || 'null'); } catch (e) {}
    const customMap = (typeof window.getExegesisColorMap === 'function') ? window.getExegesisColorMap() : null;
    return DEFAULT_CATEGORIES.map(c => {
      let hex = c.defaultHex;
      if (customMap && customMap[c.id] && customMap[c.id].hex) hex = customMap[c.id].hex;
      else if (customSaved && customSaved[c.id]) hex = customSaved[c.id];
      return Object.assign({}, c, { hex });
    });
  }

  function getCatMeta(catId) {
    return getPalette().find(c => c.id === catId) || null;
  }

  function loadStorage() {
    try {
      const raw = localStorage.getItem(STUDIO_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p === 'object') {
          state = Object.assign(state, p);
          if (!state.wordColors) state.wordColors = {};
          if (!state.wordNotes) state.wordNotes = {};
          if (!Array.isArray(state.manualNotes)) state.manualNotes = [];
          if (!Array.isArray(state.arrows)) state.arrows = [];
          if (typeof state.summaryNote !== 'string') state.summaryNote = '';
          if (!Array.isArray(state.verses) || (!state.verses.length && state.rawText)) {
            state.verses = state.rawText ? parseVerses(state.rawText) : [];
          }
          backfillWordNotesIntoManualNotes();
        }
      }
    } catch (e) {}
  }

  function saveStorage() {
    try { localStorage.setItem(STUDIO_KEY, JSON.stringify(state)); } catch (e) {}
  }

  function pushUndo() {
    undoStack.push(JSON.stringify({
      wordColors: state.wordColors,
      wordNotes: state.wordNotes,
      manualNotes: state.manualNotes,
      arrows: state.arrows || [],
      summaryNote: state.summaryNote
    }));
    if (undoStack.length > 30) undoStack.shift();
  }

  function undo() {
    if (!undoStack.length) return;
    const snap = JSON.parse(undoStack.pop());
    state.wordColors = snap.wordColors || {};
    state.wordNotes = snap.wordNotes || {};
    state.manualNotes = snap.manualNotes || [];
    state.arrows = Array.isArray(snap.arrows) ? snap.arrows : [];
    state.summaryNote = snap.summaryNote || '';
    saveStorage();
    render();
  }

  function getGlobalAiSettings() {
    const keyFree = (localStorage.getItem('geminiExtApiKeyFree') || '').trim();
    const keyPaid = (localStorage.getItem('geminiExtApiKeyPaid') || '').trim();
    const modelFree = (localStorage.getItem('geminiModelFree') || 'gemini-2.5-flash').trim();
    const modelPaid = (localStorage.getItem('geminiModelPaid') || 'gemini-2.5-flash').trim();
    const apiMode = (localStorage.getItem('geminiApiMode') || 'auto').trim();
    let primaryKey = '', primaryModel = 'gemini-2.5-flash', fallbackKey = '', fallbackModel = '';
    if (apiMode === 'free') { primaryKey = keyFree; primaryModel = modelFree; }
    else if (apiMode === 'paid') { primaryKey = keyPaid; primaryModel = modelPaid; }
    else if (keyFree) { primaryKey = keyFree; primaryModel = modelFree; fallbackKey = keyPaid; fallbackModel = modelPaid; }
    else if (keyPaid) { primaryKey = keyPaid; primaryModel = modelPaid; }
    return { ready: !!primaryKey, primaryKey, primaryModel, fallbackKey, fallbackModel, apiMode };
  }

  async function callAi(promptText) {
    const g = getGlobalAiSettings();
    if (!g.ready) throw new Error('Configura tu API Key en «⚙️ Configuración → IA y APIs».');
    const execReq = async (key, model) => {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: promptText }] }] })
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const d = await resp.json();
      return d.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
    };
    try { return await execReq(g.primaryKey, g.primaryModel); }
    catch (e) { if (g.fallbackKey) return await execReq(g.fallbackKey, g.fallbackModel); throw e; }
  }

  // ==========================================================================
  // CARGA DE PASAJE Y AUTO-COLOREADO MORFOLÓGICO OFFLINE
  // ==========================================================================
  function resetAndLoad(ref, rawText, bibleMeta, autoColor) {
    pushUndo();
    state.passageRef = ref || 'Pasaje Bíblico';
    state.rawText = String(rawText || '').trim();
    state.verses = parseVerses(state.rawText);
    if (bibleMeta) state.bibleMeta = Object.assign({}, bibleMeta);
    state.wordColors = {};
    state.wordNotes = {};
    state.manualNotes = [];
    state.arrows = [];
    arrowSource = null;
    selectedArrowId = null;
    state.summaryNote = '';
    state.selectedToken = null;
    state.feedback = null;
    lastScanNotice = null;
    reviewErrors = {};
    bibleCompareCache = { key: '', rows: [], loading: false };
    state.currentStep = 1;
    if (autoColor) autoColorPassage(true, true);
    else {
      warmOriginalMatcher();
      if (window.EBILinguisticsHybrid && typeof window.EBILinguisticsHybrid.preparePassage === 'function') {
        window.EBILinguisticsHybrid.preparePassage(state.verses, state.bibleMeta, state.passageRef).catch(() => {});
      }
    }
    saveStorage();
    render();
  }

  function loadPreset(id, autoColor) {
    const p = SAMPLE_PASSAGES.find(x => x.id === id);
    if (!p) return;
    resetAndLoad(p.ref, p.rawText, p.bookMeta, !!autoColor);
  }

  function loadExternalPassage(opts) {
    if (!opts || !opts.rawText) return;
    resetAndLoad(opts.ref || 'Pasaje activo', opts.rawText, opts.bibleMeta || null, !!opts.autoColor);
  }

  async function pullFromPassageBar(autoColor) {
    const bookSel = document.getElementById('mp-bible-book') || document.getElementById('bibleBook');
    const verSel = document.getElementById('mp-bible-ver') || document.getElementById('phrasingBibleVersion');
    const chInp = document.getElementById('mp-bible-ch') || document.getElementById('bibleChapter');
    const vsInp = document.getElementById('mp-bible-vs') || document.getElementById('bibleVerseStart');
    const veInp = document.getElementById('mp-bible-ve') || document.getElementById('bibleVerseEnd');

    const parts = bookSel ? String(bookSel.value || 'Colosenses|NT|Col').split('|') : ['Colosenses', 'NT', 'Col'];
    const bookName = parts[0] || 'Colosenses';
    const testament = parts[1] || 'NT';
    const abbrev = parts[2] || 'Col';
    const verKey = verSel ? verSel.value : 'LBLA';
    const ch = parseInt(chInp ? chInp.value : '1', 10) || 1;
    const vs = parseInt(vsInp ? vsInp.value : '13', 10) || 1;
    const veRaw = parseInt(veInp ? veInp.value : String(vs), 10) || vs;
    const ve = veRaw >= vs ? veRaw : vs;

    if (!window.ExegesisBibleStore || typeof window.ExegesisBibleStore.getVersesForPassage !== 'function') {
      alert('No se pudo acceder al almacén de Biblias locales.');
      return;
    }
    const rows = await window.ExegesisBibleStore.getVersesForPassage(verKey, bookName, ch, vs, ve);
    if (!rows || !rows.length) {
      alert(`No se halló ${bookName} ${ch}:${vs}–${ve} en ${verKey}.`);
      return;
    }
    const raw = rows.map(r => `${r.verse} ${String(r.text || '').replace(/<[^>]*>/g, '').trim()}`).join('\n');
    const rangeStr = vs === ve ? `${vs}` : `${vs}–${ve}`;
    const bm = { bookName, testament, abbrev, chapter: ch, vStart: vs, vEnd: ve, version: verKey };
    if (window.EBIWorkspaceBridge?.saveShared) {
      window.EBIWorkspaceBridge.saveShared({ ref: `${bookName} ${ch}:${rangeStr} (${verKey})`, rawText: raw, bibleMeta: bm });
    }
    resetAndLoad(`${bookName} ${ch}:${rangeStr} (${verKey})`, raw, bm, !!autoColor);
  }

  function startFromCustomText(autoColor) {
    const refEl = document.getElementById('mp-ref-input');
    const rawEl = document.getElementById('mp-raw-input');
    const raw = rawEl ? rawEl.value.trim() : state.rawText;
    if (!raw) { alert('Pega un texto bíblico o cárgalo desde las 9 Biblias locales.'); return; }
    const ref = (refEl && refEl.value.trim()) || state.passageRef || 'Pasaje de Estudio';
    resetAndLoad(ref, raw, state.bibleMeta, !!autoColor);
  }

  function warmOriginalMatcher() {
    if (window.EBIOriginalMatcher && typeof window.EBIOriginalMatcher.preparePassage === 'function' && state.verses && state.verses.length) {
      window.EBIOriginalMatcher.preparePassage(state.verses, state.bibleMeta, state.passageRef, () => {
        render();
      }).catch(() => {});
    }
  }

  async function prepareHybridInterlinearIfReady() {
    warmOriginalMatcher();
    if (window.EBILinguisticsHybrid && typeof window.EBILinguisticsHybrid.preparePassage === 'function') {
      try {
        return await window.EBILinguisticsHybrid.preparePassage(state.verses, state.bibleMeta, state.passageRef);
      } catch (e) {}
    }
    return null;
  }

  async function autoColorPassage(overwrite, silent) {
    if (!window.ExegesisLinguistics || typeof window.ExegesisLinguistics.analyzeTokensOffline !== 'function') {
      alert('El motor morfológico offline no está disponible.');
      return 0;
    }
    if (!state.verses || !state.verses.length) {
      lastScanNotice = { tone: 'warn', text: 'Carga primero un pasaje bíblico para autocolorear su gramática.' };
      render();
      return 0;
    }
    if (!silent) {
      hideAllColors = false;
      pushUndo();
    }
    const prepInfo = await prepareHybridInterlinearIfReady();
    const validIds = new Set(DEFAULT_CATEGORIES.map(c => c.id));
    let count = 0;
    let srcInl = 0, srcCust = 0, srcHeur = 0;

    state.verses.forEach((v, vIdx) => {
      const toks = window.ExegesisLinguistics.analyzeTokensOffline(v.text, {
        bookName: state.bibleMeta && state.bibleMeta.bookName,
        chapter: state.bibleMeta && state.bibleMeta.chapter,
        verse: v.verse
      });
      toks.forEach((t, wIdx) => {
        if (!t || !t.catId || !validIds.has(t.catId)) return;
        const key = `${vIdx}:${wIdx}`;
        if (state.wordColors[key] && !overwrite) return;
        state.wordColors[key] = { catId: t.catId, detail: t.detail || '' };
        count++;
        if (t.ebiSource === 'interlinear') srcInl++;
        else if (t.ebiSource === 'custom' || t.ebiSource === 'custom_forced') srcCust++;
        else srcHeur++;
      });
    });

    if (!silent) {
      if (count > 0) {
        const srcParts = [];
        if (srcInl > 0) srcParts.push(`🏛️ ${srcInl} Interlineal${prepInfo && prepInfo.bibleShort ? ` (${prepInfo.bibleShort})` : ''}`);
        if (srcCust > 0) srcParts.push(`👤 ${srcCust} tu Diccionario`);
        if (srcHeur > 0) srcParts.push(`⚙️ ${srcHeur} motor base`);
        lastScanNotice = {
          tone: 'ok',
          text: `🪄 Auto-coloreado completado: ${count} palabra(s) clasificadas${srcParts.length ? ` (${srcParts.join(' · ')})` : ''}.`
        };
      } else {
        // Si todas las palabras ya tenían color y el usuario vuelve a pulsar, recolorear completo
        return await autoColorPassage(true, false);
      }
      saveStorage();
      render();
    } else if (count > 0) {
      saveStorage();
      render();
    }
    return count;
  }

  function findMorphPhraseRange(vIdx, wIdx) {
    const vObj = (state.verses || [])[vIdx];
    if (!vObj) return null;
    const wordsCount = String(vObj.text || '').trim().split(/\s+/).filter(Boolean).length;
    const hit = state.wordColors[`${vIdx}:${wIdx}`];
    if (!hit || !hit.groupId) return null;
    let startW = wIdx;
    let endW = wIdx;
    while (startW > 0) {
      const prev = state.wordColors[`${vIdx}:${startW - 1}`];
      if (prev && prev.groupId === hit.groupId && prev.catId === hit.catId) startW--;
      else break;
    }
    while (endW < wordsCount - 1) {
      const next = state.wordColors[`${vIdx}:${endW + 1}`];
      if (next && next.groupId === hit.groupId && next.catId === hit.catId) endW++;
      else break;
    }
    return { vIdx, startW, endW, catId: hit.catId, groupId: hit.groupId, isPhrase: endW > startW };
  }

  function toggleWordColor(vIdx, wIdx, catId, singleWordOnly) {
    const key = `${vIdx}:${wIdx}`;
    pushUndo();
    lastScanNotice = null;
    delete reviewErrors[key];

    const phrase = !singleWordOnly ? findMorphPhraseRange(vIdx, wIdx) : null;
    if (phrase && phrase.isPhrase) {
      if (catId === 'eraser' || phrase.catId === catId) {
        for (let wi = phrase.startW; wi <= phrase.endW; wi++) {
          const k = `${vIdx}:${wi}`;
          delete reviewErrors[k];
          delete state.wordColors[k];
        }
      } else {
        const meta = getCatMeta(catId);
        if (meta) {
          for (let wi = phrase.startW; wi <= phrase.endW; wi++) {
            const k = `${vIdx}:${wi}`;
            delete reviewErrors[k];
            state.wordColors[k] = { catId: meta.id, detail: meta.label, groupId: phrase.groupId };
          }
        }
      }
      saveStorage();
      render();
      return;
    }

    if (catId === 'eraser') {
      delete state.wordColors[key];
    } else if (state.wordColors[key] && state.wordColors[key].catId === catId) {
      delete state.wordColors[key];
    } else {
      const meta = getCatMeta(catId);
      if (meta) state.wordColors[key] = { catId: meta.id, detail: meta.label };
    }
    saveStorage();
    render();
  }

  function applyRangeWordColor(vIdx, startW, endW, catId) {
    const s = Math.min(startW, endW);
    const e = Math.max(startW, endW);
    const rangeGroupId = (catId === 'eraser' || s === e) ? null : uid('mpg_');
    pushUndo();
    lastScanNotice = null;
    for (let wi = s; wi <= e; wi++) {
      const key = `${vIdx}:${wi}`;
      delete reviewErrors[key];
      if (catId === 'eraser') delete state.wordColors[key];
      else {
        const meta = getCatMeta(catId);
        if (meta) {
          const entry = { catId: meta.id, detail: meta.label };
          if (rangeGroupId) entry.groupId = rangeGroupId;
          state.wordColors[key] = entry;
        }
      }
    }
    saveStorage();
    render();
  }

  function toggleArrowMode() {
    arrowMode = !arrowMode;
    arrowSource = null;
    if (arrowMode) {
      showArrows = true;
    }
    render();
  }

  function cancelArrowSource() {
    arrowSource = null;
    render();
  }

  function toggleShowArrows() {
    showArrows = !showArrows;
    if (!showArrows) selectedArrowId = null;
    render();
  }

  function startArrowFromContext(vIdx, wIdx, verse, word) {
    ctxState = null;
    arrowMode = true;
    showArrows = true;
    arrowSource = { key: `${vIdx}:${wIdx}`, vIdx, wIdx, verse: String(verse), word: cleanWord(word) };
    render();
  }

  function selectArrow(id) {
    selectedArrowId = (selectedArrowId === id) ? null : id;
    if (selectedArrowId && !showArrows) showArrows = true;
    render();
  }

  function isMorphReadOnly() {
    return Boolean(window.EBIBiblearcDesk && typeof window.EBIBiblearcDesk.isTabReadOnly === 'function' && window.EBIBiblearcDesk.isTabReadOnly('mesa-morfologia'));
  }

  function updateArrow(id, field, val) {
    if (isMorphReadOnly()) return;
    if (!Array.isArray(state.arrows)) state.arrows = [];
    const a = state.arrows.find(x => x.id === id);
    if (!a) return;
    a[field] = String(val || '');
    if (field === 'note' || field === 'relId') a.inNotebook = false;
    saveStorage();
    if (field === 'note') {
      const botInp = document.getElementById(`mp-arrow-note-${id}`);
      if (botInp && botInp !== document.activeElement && botInp.value !== a.note) botInp.value = a.note;
      const popInp = document.getElementById(`mp-arrow-pop-note-${id}`);
      if (popInp && popInp !== document.activeElement && popInp.value !== a.note) popInp.value = a.note;
    }
    if (field === 'relId') render();
  }

  function flipArrow(id) {
    if (!Array.isArray(state.arrows)) return;
    const a = state.arrows.find(x => x.id === id);
    if (!a) return;
    pushUndo();
    const tmpKey = a.fromKey, tmpWord = a.fromWord, tmpVerse = a.fromVerse;
    a.fromKey = a.toKey; a.fromWord = a.toWord; a.fromVerse = a.toVerse;
    a.toKey = tmpKey; a.toWord = tmpWord; a.toVerse = tmpVerse;
    saveStorage();
    render();
  }

  function toggleArrowBidir(id) {
    if (!Array.isArray(state.arrows)) return;
    const a = state.arrows.find(x => x.id === id);
    if (!a) return;
    pushUndo();
    a.bidir = !a.bidir;
    saveStorage();
    render();
  }

  function flipArrowCurve(id) {
    if (!Array.isArray(state.arrows)) return;
    const a = state.arrows.find(x => x.id === id);
    if (!a) return;
    pushUndo();
    a.curveDir = (a.curveDir === -1) ? 1 : -1;
    saveStorage();
    render();
  }

  function sendArrowToNotebook(id) {
    if (!Array.isArray(state.arrows)) return;
    const a = state.arrows.find(x => x.id === id);
    if (!a) return;
    const line = formatArrowForNotebook(a);
    const current = String(state.summaryNote || '');
    if (current.includes(line)) {
      a.inNotebook = true;
      saveStorage();
      render();
      return;
    }
    pushUndo();
    state.summaryNote = current.trim() ? `${current.trim()}\n${line}` : line;
    a.inNotebook = true;
    saveStorage();
    render();
  }

  function sendAllArrowsToNotebook() {
    const list = getVisibleMorphArrows();
    if (!list.length) return;
    const current = String(state.summaryNote || '');
    const toAdd = [];
    list.forEach(a => {
      const line = formatArrowForNotebook(a);
      if (!current.includes(line) && !toAdd.includes(line)) {
        toAdd.push(line);
      }
      a.inNotebook = true;
    });
    if (!toAdd.length) {
      lastScanNotice = { tone: 'info', text: 'Todas las flechas visibles ya estaban incluidas en tu Cuaderno de Síntesis.' };
      saveStorage();
      render();
      return;
    }
    pushUndo();
    state.summaryNote = current.trim() ? `${current.trim()}\n${toAdd.join('\n')}` : toAdd.join('\n');
    lastScanNotice = { tone: 'ok', text: `📥 Se insertaron ${toAdd.length} anotación(es) de flechas en tu Cuaderno de Síntesis (sin duplicados).` };
    saveStorage();
    render();
  }

  function deleteArrow(id) {
    if (isMorphReadOnly()) return;
    if (!Array.isArray(state.arrows)) return;
    pushUndo();
    state.arrows = state.arrows.filter(x => x.id !== id);
    if (selectedArrowId === id) selectedArrowId = null;
    saveStorage();
    render();
  }

  function deleteSelectedArrow() {
    if (isMorphReadOnly() || !selectedArrowId || !showArrows) return false;
    const vis = getVisibleMorphArrows();
    const target = vis.find(a => a.id === selectedArrowId);
    if (!target) return false;
    deleteArrow(target.id);
    return true;
  }

  function onWordClick(ev, vIdx, wIdx, verse, cleanW) {
    if (window.EBIBiblearcDesk && typeof window.EBIBiblearcDesk.isTabReadOnly === 'function' && window.EBIBiblearcDesk.isTabReadOnly('mesa-morfologia')) {
      return;
    }
    ev.stopPropagation();
    const prev = state.selectedToken;
    state.selectedToken = { vIdx, wIdx, verse, word: cleanW };
    if (arrowMode) {
      const key = `${vIdx}:${wIdx}`;
      if (!arrowSource) {
        arrowSource = { key, vIdx, wIdx, verse: String(verse), word: cleanW };
        render();
        return;
      }
      if (arrowSource.key === key) {
        arrowSource = null;
        render();
        return;
      }
      if (!Array.isArray(state.arrows)) state.arrows = [];
      pushUndo();
      const inheritedBrush = (activeBrushId && activeBrushId !== 'eraser')
        ? activeBrushId
        : ((state.wordColors[arrowSource.key] && state.wordColors[arrowSource.key].catId) || (state.wordColors[key] && state.wordColors[key].catId) || '');
      const newArrow = {
        id: uid('ar_'),
        brushId: inheritedBrush,
        fromKey: arrowSource.key,
        toKey: key,
        fromWord: arrowSource.word,
        toWord: cleanW,
        fromVerse: arrowSource.verse,
        toVerse: String(verse),
        relId: 'antecedente',
        bidir: false,
        curveDir: 1,
        inNotebook: false,
        note: ''
      };
      state.arrows.push(newArrow);
      selectedArrowId = newArrow.id;
      arrowSource = null;
      showArrows = true;
      saveStorage();
      render();
      setTimeout(() => {
        const popInp = document.getElementById(`mp-arrow-pop-note-${newArrow.id}`);
        if (popInp) { try { popInp.focus({ preventScroll: true }); } catch (e) { popInp.focus(); } }
      }, 45);
      return;
    }
    selectedArrowId = null;
    if (activeBrushId && !hideAllColors) {
      if (ev.shiftKey && prev && prev.vIdx === vIdx && prev.wIdx !== wIdx) {
        applyRangeWordColor(vIdx, prev.wIdx, wIdx, activeBrushId);
        return;
      }
      toggleWordColor(vIdx, wIdx, activeBrushId, Boolean(ev && ev.altKey));
      return;
    }
    saveStorage();
    render();
  }

  function onWordContextMenu(ev, vIdx, wIdx, verse, rawW) {
    ev.preventDefault();
    ev.stopPropagation();
    const cw = cleanWord(rawW);
    state.selectedToken = { vIdx, wIdx, verse, word: cw };
    ctxState = {
      x: Math.min(window.innerWidth - 270, Math.max(10, ev.clientX)),
      y: Math.min(window.innerHeight - 340, Math.max(10, ev.clientY)),
      vIdx, wIdx, verse, word: cw
    };
    render();
  }

  function clearAllColors() {
    if (!confirm('¿Limpiar todos los colores gramaticales de este pasaje?')) return;
    pushUndo();
    state.wordColors = {};
    reviewErrors = {};
    lastScanNotice = null;
    saveStorage();
    render();
  }

  function addManualEntry() {
    const verse = state.selectedToken ? state.selectedToken.verse : (state.verses[0] ? state.verses[0].verse : '1');
    const word = state.selectedToken ? state.selectedToken.word : '';
    const catId = (activeBrushId && activeBrushId !== 'eraser') ? activeBrushId : 'verbo';
    pushUndo();
    const item = { id: uid('mn_'), verse: String(verse), word, catId, note: '' };
    state.manualNotes.push(item);
    saveStorage();
    render();
    setTimeout(() => document.getElementById(`mp-mn-word-${item.id}`)?.focus(), 20);
  }

  function updateManualEntry(id, field, val) {
    const it = state.manualNotes.find(x => x.id === id);
    if (!it) return;
    it[field] = String(val || '');
    it.inNotebook = false;
    if (field === 'note' && it.wordKey) {
      const cleanTxt = it.note.trim();
      if (cleanTxt) state.wordNotes[it.wordKey] = cleanTxt;
      else delete state.wordNotes[it.wordKey];
    }
    saveStorage();
    if (field === 'catId' || (field === 'note' && it.wordKey)) render();
  }

  function formatManualEntryForNotebook(m) {
    const cat = getCatMeta(m.catId);
    const catLbl = cat ? cat.short : (m.catId || 'Nota');
    const w = String(m.word || '').trim();
    const n = String(m.note || '').trim();
    return `• [v.${m.verse || '?'} · ${catLbl}]${w ? ` «${w}»` : ''}${n ? ': ' + n : ''}`;
  }

  function sendManualEntryToNotebook(id) {
    const m = (state.manualNotes || []).find(x => x.id === id);
    if (!m) return;
    const line = formatManualEntryForNotebook(m);
    const current = String(state.summaryNote || '');
    if (current.includes(line)) {
      m.inNotebook = true;
      saveStorage();
      render();
      return;
    }
    pushUndo();
    state.summaryNote = current.trim() ? `${current.trim()}\n${line}` : line;
    m.inNotebook = true;
    saveStorage();
    render();
  }

  function sendAllRegistryNotesToNotebook() {
    const eff = getActiveFilterCat();
    const current = String(state.summaryNote || '');
    const toAdd = [];
    const visManual = eff !== 'all' ? (state.manualNotes || []).filter(m => m.catId === eff) : (state.manualNotes || []);
    visManual.forEach(m => {
      if (!String(m.word || '').trim() && !String(m.note || '').trim()) return;
      const line = formatManualEntryForNotebook(m);
      if (!current.includes(line) && !toAdd.includes(line)) toAdd.push(line);
      m.inNotebook = true;
    });
    const linkedKeys = new Set((state.manualNotes || []).map(m => m.wordKey).filter(Boolean));
    Object.entries(state.wordNotes || {}).forEach(([key, noteTxt]) => {
      if (linkedKeys.has(key)) return;
      const cleanNote = String(noteTxt || '').trim();
      if (!cleanNote) return;
      const mkObj = state.wordColors && state.wordColors[key];
      if (eff !== 'all' && (!mkObj || mkObj.catId !== eff)) return;
      const [vi, wi] = key.split(':').map(Number);
      const vObj = state.verses[vi];
      if (!vObj) return;
      const rawW = String(vObj.text || '').trim().split(/\s+/)[wi] || '';
      const cat = mkObj ? getCatMeta(mkObj.catId) : null;
      const line = `• [v.${vObj.verse}${cat ? ' · ' + cat.short : ''}] «${cleanWord(rawW)}»: ${cleanNote}`;
      if (!current.includes(line) && !toAdd.includes(line)) toAdd.push(line);
    });
    if (!toAdd.length) {
      lastScanNotice = { tone: 'info', text: 'No hay apuntes manuales ni notas de palabras pendientes por insertar en tu Cuaderno.' };
      saveStorage();
      render();
      return;
    }
    pushUndo();
    state.summaryNote = current.trim() ? `${current.trim()}\n${toAdd.join('\n')}` : toAdd.join('\n');
    lastScanNotice = { tone: 'ok', text: `📥 Se insertaron ${toAdd.length} apunte(s)/nota(s) en tu Cuaderno de Síntesis (sin duplicados).` };
    saveStorage();
    render();
  }

  function syncWordNoteToManualNotes(vIdx, wIdx, verse, word, txt) {
    const key = `${vIdx}:${wIdx}`;
    const cleanTxt = String(txt || '').trim();
    const mkObj = state.wordColors && state.wordColors[key];
    const catId = (mkObj && mkObj.catId) || (activeBrushId && activeBrushId !== 'eraser' ? activeBrushId : 'sustantivo');
    const wClean = cleanWord(word || '');
    const existing = (state.manualNotes || []).find(m =>
      m.wordKey === key ||
      (!m.wordKey && String(m.verse || '') === String(verse || '') && cleanWord(m.word || '').toLowerCase() === wClean.toLowerCase())
    );

    if (cleanTxt) {
      if (existing) {
        existing.wordKey = key;
        existing.note = cleanTxt;
        if (mkObj && mkObj.catId) existing.catId = mkObj.catId;
        existing.inNotebook = false;
      } else {
        state.manualNotes.push({
          id: uid('mn_'),
          wordKey: key,
          verse: String(verse || ''),
          word: wClean,
          catId,
          note: cleanTxt,
          inNotebook: false
        });
      }
    } else if (existing && existing.wordKey === key) {
      state.manualNotes = state.manualNotes.filter(m => m.id !== existing.id);
    }
  }

  function backfillWordNotesIntoManualNotes() {
    Object.entries(state.wordNotes || {}).forEach(([key, val]) => {
      const cleanTxt = String(val || '').trim();
      if (!cleanTxt) return;
      const [vi, wi] = key.split(':').map(Number);
      const vObj = (state.verses || [])[vi];
      if (!vObj) return;
      const rawW = String(vObj.text || '').trim().split(/\s+/)[wi] || '';
      const wClean = cleanWord(rawW);
      const already = (state.manualNotes || []).some(m =>
        m.wordKey === key ||
        (String(m.verse || '') === String(vObj.verse || '') && cleanWord(m.word || '').toLowerCase() === wClean.toLowerCase())
      );
      if (!already) {
        const mkObj = state.wordColors && state.wordColors[key];
        state.manualNotes.push({
          id: uid('mn_'),
          wordKey: key,
          verse: String(vObj.verse || ''),
          word: wClean,
          catId: (mkObj && mkObj.catId) || 'sustantivo',
          note: cleanTxt,
          inNotebook: false
        });
      }
    });
  }

  function deleteManualEntry(id) {
    const it = (state.manualNotes || []).find(x => x.id === id);
    pushUndo();
    if (it && it.wordKey) delete state.wordNotes[it.wordKey];
    state.manualNotes = state.manualNotes.filter(x => x.id !== id);
    saveStorage();
    render();
  }

  function openWordNoteModal(vIdx, wIdx, verse, word) {
    const key = `${vIdx}:${wIdx}`;
    let existingTxt = state.wordNotes[key] || '';
    if (!existingTxt) {
      const linked = (state.manualNotes || []).find(m => m.wordKey === key && m.note);
      if (linked) existingTxt = linked.note;
    }
    noteModalState = { vIdx, wIdx, verse, word, text: existingTxt };
    ctxState = null;
    render();
    setTimeout(() => document.getElementById('mp-word-note-inp')?.focus(), 20);
  }

  function saveWordNote(remove) {
    if (!noteModalState) return;
    const { vIdx, wIdx, verse, word } = noteModalState;
    const key = `${vIdx}:${wIdx}`;
    pushUndo();
    let finalTxt = '';
    if (remove) {
      delete state.wordNotes[key];
    } else {
      finalTxt = (document.getElementById('mp-word-note-inp')?.value || '').trim();
      if (finalTxt) state.wordNotes[key] = finalTxt;
      else delete state.wordNotes[key];
    }
    syncWordNoteToManualNotes(vIdx, wIdx, verse, word, finalTxt);
    noteModalState = null;
    saveStorage();
    render();
  }

  function getActiveWordTarget() {
    const src = ctxState || state.selectedToken;
    if (!src || src.vIdx == null || src.wIdx == null) return null;
    return { vIdx: src.vIdx, wIdx: src.wIdx, verse: String(src.verse || ''), word: String(src.word || ''), key: `${src.vIdx}:${src.wIdx}` };
  }

  function findWordTarget(verseHint, wordHint) {
    const wLow = cleanWord(wordHint || '').toLowerCase();
    if (!wLow || !Array.isArray(state.verses)) return null;
    for (let vi = 0; vi < state.verses.length; vi++) {
      const v = state.verses[vi];
      if (verseHint && String(v.verse) !== String(verseHint)) continue;
      const words = String(v.text || '').trim().split(/\s+/).filter(Boolean);
      for (let wi = 0; wi < words.length; wi++) {
        if (cleanWord(words[wi]).toLowerCase() === wLow) {
          return { studioId: 'morph', vIdx: vi, wIdx: wi, verse: String(v.verse), word: cleanWord(words[wi]), key: `${vi}:${wi}` };
        }
      }
    }
    return null;
  }

  function appendNoteToWord(vIdx, wIdx, verse, word, snippetText) {
    const addTxt = String(snippetText || '').trim();
    if (!addTxt) return;
    const key = `${vIdx}:${wIdx}`;
    pushUndo();
    const prev = String(state.wordNotes[key] || '').trim();
    const next = prev
      ? (prev.includes(addTxt) ? prev : `${prev} | ${addTxt}`)
      : addTxt;
    state.wordNotes[key] = next;
    syncWordNoteToManualNotes(vIdx, wIdx, verse, word, next);
    saveStorage();
    render();
  }

  function appendLineToNotebook(line) {
    const cleanLine = String(line || '').trim();
    if (!cleanLine) return;
    const cur = String(state.summaryNote || '').trim();
    if (cur.includes(cleanLine)) return;
    pushUndo();
    state.summaryNote = cur ? `${cur}
${cleanLine}` : cleanLine;
    saveStorage();
    render();
  }

  // ==========================================================================
  // PUENTES LÉXICOS, REVISOR OFFLINE / IA Y EXPORTACIONES
  // ==========================================================================
  function openConcordanceInLexicon(word, verse) {
    ctxState = null;
    const clean = cleanWord(word);
    state.rightTab = 'lexicon';
    saveStorage();
    render();
    if (window.EBIConcordance) {
      const bm = state.bibleMeta || {};
      window.EBIConcordance.lookupInStudio('morph', {
        word: clean,
        vIdx: state.selectedToken ? state.selectedToken.vIdx : null,
        wIdx: state.selectedToken ? state.selectedToken.wIdx : null,
        bookName: bm.bookName || '',
        chapter: bm.chapter || 1,
        verse: verse || (state.selectedToken ? state.selectedToken.verse : '1'),
        testament: bm.testament || 'NT',
        abbrev: bm.abbrev || ''
      });
    }
  }

  function openWordStrong(word) {
    ctxState = null;
    const clean = cleanWord(word);
    if (!clean) { render(); return; }
    const isOT = state.bibleMeta && state.bibleMeta.testament === 'AT';
    const base = isOT ? 'https://logosklogos.com/strong_hebrew?search=' : 'https://logosklogos.com/strongcodes?search=';
    const url = base + encodeURIComponent(clean);
    if (typeof window.openURL === 'function') window.openURL(url);
    else window.open(url, '_blank', 'noopener');
    render();
  }

  function openChapterInterlinear() {
    ctxState = null;
    if (!state.bibleMeta || !state.bibleMeta.abbrev) {
      alert('Carga primero el pasaje desde las 9 Biblias locales para conocer libro y capítulo.');
      render();
      return;
    }
    const url = `https://logosklogos.com/interlinears/${state.bibleMeta.testament || 'NT'}/${state.bibleMeta.abbrev}/${state.bibleMeta.chapter || 1}`;
    if (typeof window.openURL === 'function') window.openURL(url);
    else window.open(url, '_blank', 'noopener');
    render();
  }

  async function loadParallelVersions(verseNum) {
    const bm = state.bibleMeta;
    if (!bm || !bm.bookName || !window.ExegesisBibleStore) return;
    const key = `${bm.bookName}:${bm.chapter}:${verseNum}`;
    if (bibleCompareCache.key === key && (bibleCompareCache.rows.length || bibleCompareCache.loading)) return;
    bibleCompareCache = { key, rows: [], loading: true };
    const out = [];
    for (const v of ['LBLA', 'RVR1960', 'NBLA', 'NVI', 'NTV']) {
      try {
        const res = await window.ExegesisBibleStore.getVersesForPassage(v, bm.bookName, bm.chapter, Number(verseNum), Number(verseNum));
        if (res && res[0] && res[0].text) out.push({ ver: v, text: String(res[0].text).replace(/<[^>]*>/g, '').trim() });
      } catch (e) {}
    }
    bibleCompareCache = { key, rows: out, loading: false };
    render();
  }

  function collectGroupedTokens() {
    const pal = getPalette();
    const groups = new Map();
    pal.forEach(c => groups.set(c.id, []));
    const matcher = window.EBIOriginalMatcher || null;

    (state.verses || []).forEach((v, vIdx) => {
      const words = String(v.text || '').trim().split(/\s+/).filter(Boolean);
      const totalWords = words.length;
      words.forEach((rw, wIdx) => {
        const key = `${vIdx}:${wIdx}`;
        const mk = state.wordColors[key];
        if (mk && groups.has(mk.catId)) {
          const orig = matcher
            ? matcher.resolveWordSync(v.verse, wIdx, rw, totalWords, state.bibleMeta, state.passageRef, words)
            : { status: 'pending', strong: '', lemma: '', orig: '', translit: '', morph: '' };
          groups.get(mk.catId).push({
            key,
            vIdx,
            wIdx,
            verse: v.verse,
            word: cleanWord(rw) || rw,
            detail: mk.detail || '',
            note: state.wordNotes[key] || '',
            orig
          });
        }
      });
    });
    return groups;
  }

  function aggregateCategoryTokens(arr, mode) {
    if (mode === 'linear') {
      return arr.map(x => ({
        forms: [x.word],
        count: 1,
        verses: [String(x.verse)],
        strong: (x.orig && x.orig.strong) || '',
        lemma: (x.orig && x.orig.lemma) || '',
        translit: (x.orig && x.orig.translit) || '',
        origStatus: (x.orig && x.orig.status) || 'pending',
        items: [x]
      }));
    }
    const map = new Map();
    const order = [];
    const normEs = (w) => String(w || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

    arr.forEach(x => {
      const strong = (x.orig && x.orig.status === 'matched' && x.orig.strong) ? x.orig.strong : '';
      const esKey = normEs(x.word);
      // PRIORIDAD AL IDIOMA ORIGINAL:
      // - Modo 'original': agrupa por código Strong canónico (ej. toda/todas/todo -> G3956);
      //   si dos palabras tienen Strong distinto, NUNCA se mezclan aunque en español sean idénticas.
      // - Modo 'exact': agrupa solo cuando coincide palabra española Y el mismo Strong (separa si Strong difiere).
      // - Sin equivalencia directa en interlineal: se agrupa solo consigo misma por español sin mezclarse con Strong.
      const bucketKey = strong
        ? (mode === 'exact' ? `ES:${esKey}|S:${strong}` : `S:${strong}`)
        : `U:${esKey}`;

      if (!map.has(bucketKey)) {
        const entry = {
          bucketKey,
          forms: [],
          formsNorm: new Set(),
          count: 0,
          verses: [],
          strong,
          lemma: (x.orig && x.orig.lemma) || '',
          translit: (x.orig && x.orig.translit) || '',
          origStatus: strong ? 'matched' : ((x.orig && x.orig.status) || 'unmatched'),
          items: []
        };
        map.set(bucketKey, entry);
        order.push(entry);
      }
      const ent = map.get(bucketKey);
      ent.count++;
      ent.items.push(x);
      if (!ent.formsNorm.has(esKey)) {
        ent.formsNorm.add(esKey);
        ent.forms.push(x.word);
      }
      const vStr = String(x.verse || '').trim();
      if (vStr && !ent.verses.includes(vStr)) ent.verses.push(vStr);
    });

    return order.map(e => ({
      forms: e.forms,
      count: e.count,
      verses: e.verses,
      versesFormatted: window.EBIOriginalMatcher
        ? window.EBIOriginalMatcher.formatVerseList(e.verses)
        : e.verses.join(', '),
      strong: e.strong,
      lemma: e.lemma,
      translit: e.translit,
      origStatus: e.origStatus,
      items: e.items
    }));
  }

  function computeMorphologyAudit(scopeCatId) {
    const validIds = new Set(DEFAULT_CATEGORIES.map(c => c.id));
    const hasEngine = !!(window.ExegesisLinguistics && typeof window.ExegesisLinguistics.analyzeTokensOffline === 'function');
    const correct = [];
    const errors = [];
    const missing = [];
    const errorMap = {};

    if (!hasEngine) return { hasEngine: false, correct, errors, missing, errorMap };

    state.verses.forEach((v, vIdx) => {
      const toks = window.ExegesisLinguistics.analyzeTokensOffline(v.text, {
        bookName: state.bibleMeta && state.bibleMeta.bookName,
        chapter: state.bibleMeta && state.bibleMeta.chapter,
        verse: v.verse
      });
      const rawWords = String(v.text || '').trim().split(/\s+/).filter(Boolean);
      toks.forEach((t, wIdx) => {
        if (!t || !t.catId || !validIds.has(t.catId)) return;
        const key = `${vIdx}:${wIdx}`;
        const wordTxt = cleanWord(rawWords[wIdx] || t.clean || t.raw || '');
        const userMark = state.wordColors[key] || null;
        const expMeta = getCatMeta(t.catId);

        if (scopeCatId && scopeCatId !== 'all') {
          if (userMark && userMark.catId === scopeCatId) {
            if (t.catId === scopeCatId) {
              correct.push({ key, vIdx, wIdx, verse: v.verse, word: wordTxt, catId: t.catId });
            } else {
              const uMeta = getCatMeta(userMark.catId);
              const errObj = {
                key, vIdx, wIdx, verse: v.verse, word: wordTxt,
                userCatId: userMark.catId, userLabel: uMeta ? uMeta.short : userMark.catId,
                expectedCatId: t.catId, expectedLabel: expMeta ? expMeta.short : t.catId,
                detail: t.detail || ''
              };
              errors.push(errObj);
              errorMap[key] = errObj;
            }
          } else if (t.catId === scopeCatId) {
            missing.push({ key, vIdx, wIdx, verse: v.verse, word: wordTxt, catId: t.catId, detail: t.detail || '', alreadyOther: Boolean(userMark) });
          }
        } else {
          if (userMark) {
            if (userMark.catId === t.catId) {
              correct.push({ key, vIdx, wIdx, verse: v.verse, word: wordTxt, catId: t.catId });
            } else {
              const uMeta = getCatMeta(userMark.catId);
              const errObj = {
                key, vIdx, wIdx, verse: v.verse, word: wordTxt,
                userCatId: userMark.catId, userLabel: uMeta ? uMeta.short : userMark.catId,
                expectedCatId: t.catId, expectedLabel: expMeta ? expMeta.short : t.catId,
                detail: t.detail || ''
              };
              errors.push(errObj);
              errorMap[key] = errObj;
            }
          } else {
            missing.push({ key, vIdx, wIdx, verse: v.verse, word: wordTxt, catId: t.catId, detail: t.detail || '', alreadyOther: false });
          }
        }
      });
    });

    return { hasEngine: true, correct, errors, missing, errorMap };
  }

  function runOfflineReview(silentToast) {
    if (!silentToast && window.EBILinguisticsHybrid && typeof window.EBILinguisticsHybrid.preparePassage === 'function') {
      prepareHybridInterlinearIfReady().then(() => runOfflineReviewCore(false));
      return null;
    }
    return runOfflineReviewCore(Boolean(silentToast));
  }

  function runOfflineReviewCore(silentToast) {
    const scopeCatId = (!pinShowAll && activeBrushId && activeBrushId !== 'eraser' && brushFilterMode !== 'all') ? activeBrushId : 'all';
    const scopeMeta = scopeCatId !== 'all' ? getCatMeta(scopeCatId) : null;
    const totalColored = Object.keys(state.wordColors).length;
    const audit = computeMorphologyAudit(scopeCatId);
    reviewErrors = audit.errorMap || {};

    const items = [];
    const scopeTitle = scopeMeta ? `${scopeMeta.icon} ${scopeMeta.label}` : 'las 9 categorías';

    if (totalColored === 0) {
      items.push({ level: 'warn', message: 'Aún no has coloreado palabras. Selecciona un pincel (ej. 🔴 Sustantivos) y marca algunas palabras, o usa «🧩 Completar pincel».' });
    } else if (!audit.hasEngine) {
      items.push({ level: 'tip', message: `Tienes ${totalColored} palabra(s) clasificadas (motor morfológico offline no disponible).` });
    } else {
      const checkedCount = audit.correct.length + audit.errors.length;
      if (checkedCount === 0 && scopeMeta) {
        items.push({ level: 'warn', message: `Aún no has marcado palabras con ${scopeMeta.icon} ${scopeMeta.short} (se detectan ${audit.missing.length} en el pasaje).` });
      } else if (audit.errors.length === 0 && audit.missing.length === 0) {
        items.push({ level: 'ok', message: `¡Excelente precisión en ${scopeTitle}! ${audit.correct.length} acierto(s), 0 errores y 0 faltantes.` });
      } else {
        items.push({
          level: audit.errors.length > 0 ? 'warn' : 'ok',
          message: `Diagnóstico de ${scopeTitle}: ✅ ${audit.correct.length} acierto(s) · ⚠️ ${audit.errors.length} para revisar · 🧩 ${audit.missing.length} faltante(s).`
        });
      }

      if (audit.errors.length > 0) {
        audit.errors.slice(0, 10).forEach(err => {
          items.push({
            level: 'warn',
            message: `v.${err.verse} «${err.word}»: marcada como ${err.userLabel} → el motor sugiere ${err.expectedLabel}${err.detail && err.detail !== err.expectedLabel ? ` (${err.detail})` : ''}.`
          });
        });
        if (audit.errors.length > 10) {
          items.push({ level: 'warn', message: `…y ${audit.errors.length - 10} palabra(s) más resaltadas con borde naranja en el pasaje.` });
        }
        items.push({
          level: 'tip',
          message: 'Las palabras con borde punteado naranja son sugerencias de revisión: corrígelas si lo ves conveniente o continúa libremente al siguiente paso (nunca te bloquea).'
        });
      }

      if (audit.missing.length > 0) {
        const sampleMissing = audit.missing.slice(0, 8).map(m => `«${m.word}» (v.${m.verse})`).join(', ');
        items.push({
          level: 'tip',
          message: `Faltan ${audit.missing.length} palabra(s) en ${scopeTitle}: ${sampleMissing}${audit.missing.length > 8 ? '…' : ''}. Puedes marcarlas tú o pulsar «🧩 Completar ${scopeMeta ? scopeMeta.short : 'faltantes'}».`
        });
      }
    }

    state.feedback = {
      source: 'offline',
      ok: audit.errors.length === 0 && (audit.correct.length > 0 || totalColored > 0),
      summary: items[0] ? items[0].message : 'Revisión completada.',
      items
    };
    state.rightTab = 'tutor';
    if (!silentToast && audit.errors.length > 0) {
      lastScanNotice = {
        tone: 'warn',
        text: `⚠️ Revisión lista: ${audit.correct.length} acierto(s), ${audit.errors.length} palabra(s) resaltadas para revisar manualmente y ${audit.missing.length} faltante(s). Puedes corregirlas o avanzar libremente.`
      };
    }
    saveStorage();
    render();
    return audit;
  }

  async function completeCurrentBrushOffline() {
    if (!window.ExegesisLinguistics || typeof window.ExegesisLinguistics.analyzeTokensOffline !== 'function') {
      alert('El motor morfológico offline no está disponible.');
      return 0;
    }
    if (!state.verses || !state.verses.length) {
      lastScanNotice = { tone: 'warn', text: 'Carga primero un pasaje bíblico.' };
      render();
      return 0;
    }

    await prepareHybridInterlinearIfReady();
    const scopeCatId = (activeBrushId && activeBrushId !== 'eraser') ? activeBrushId : 'all';
    const scopeMeta = scopeCatId !== 'all' ? getCatMeta(scopeCatId) : null;
    const preAudit = computeMorphologyAudit(scopeCatId);

    hideAllColors = false;
    pushUndo();
    let added = 0;
    preAudit.missing.forEach(m => {
      if (!state.wordColors[m.key]) {
        state.wordColors[m.key] = { catId: m.catId, detail: m.detail || '' };
        added++;
      }
    });

    const postAudit = runOfflineReview(true);
    const labelTxt = scopeMeta ? `${scopeMeta.icon} ${scopeMeta.short}` : 'las 9 categorías';
    lastScanNotice = {
      tone: postAudit.errors.length > 0 ? 'warn' : 'ok',
      text: `🧩 Completado (${labelTxt}): se agregaron ${added} palabra(s) faltante(s) respetando tus marcas.${postAudit.errors.length > 0 ? ` Se resaltaron ${postAudit.errors.length} palabra(s) para que las revises y cambies manualmente si deseas.` : ' ¡Sin errores detectados!'} (Puedes continuar libremente o deshacer con ↶).`
    };
    saveStorage();
    render();
    return added;
  }

  function clearReviewHighlights() {
    reviewErrors = {};
    lastScanNotice = null;
    render();
  }

  async function askAiTutor() {
    aiBusy = true;
    state.rightTab = 'tutor';
    render();
    try {
      const groups = collectGroupedTokens();
      const summary = Array.from(groups.entries())
        .filter(([, arr]) => arr.length > 0)
        .map(([cid, arr]) => `${getCatMeta(cid)?.label}: ${arr.map(x => `${x.word} (v.${x.verse})`).join(', ')}`)
        .join('\n');
      const reply = await callAi([
        'Eres profesor experto de Gramática Bíblica y Exégesis Inductiva (Paso 1: Morfología y los 9 Colores).',
        `Pasaje: ${state.passageRef}\n${state.rawText}`,
        `Palabras clasificadas por el estudiante:\n${summary || '(ninguna aún)'}`,
        'Revisa con precisión pedagógica: 1) Cuáles son los verbos principales y verboides del pasaje, 2) Los sustantivos y genitivos clave, 3) Preposiciones y conectores decisivos para preparar el siguiente paso (Markup y Fraseo DIALS).'
      ].join('\n\n'));
      state.feedback = { source: 'ai', ok: true, summary: reply.trim(), items: [] };
    } catch (err) {
      state.feedback = { source: 'ai', ok: false, summary: 'Error IA: ' + err.message, items: [] };
    } finally {
      aiBusy = false;
      saveStorage();
      render();
    }
  }

  function buildPlainTextReport() {
    const out = [`=== ${state.passageRef} — PASO 1: GRAMÁTICA INICIAL (9 COLORES) ===`, ''];
    state.verses.forEach(v => out.push(`v.${v.verse} ${v.text}`));
    out.push('');
    const groups = collectGroupedTokens();
    getPalette().forEach(c => {
      const arr = groups.get(c.id) || [];
      if (arr.length) {
        if (registryViewMode === 'linear') {
          out.push(`${c.icon} ${c.label} (${arr.length}): ${arr.map(x => `«${x.word}»${x.orig && x.orig.strong ? ' [' + x.orig.strong + ']' : ''} (v.${x.verse}${x.note ? ' · ' + x.note : ''})`).join(', ')}`);
        } else {
          const agg = aggregateCategoryTokens(arr, registryViewMode);
          out.push(`${c.icon} ${c.label} (${agg.length} grupos · ${arr.length}×): ${agg.map(g => `«${g.forms.join(' / ')}»${g.count > 1 ? ` (${g.count}×)` : ''}${g.strong ? ` [${g.strong}${g.lemma ? ' ' + g.lemma : ''}]` : ''} v.${g.versesFormatted}`).join(' | ')}`);
        }
      }
    });
    if (Array.isArray(state.arrows) && state.arrows.length) {
      out.push('\nConexiones y Flechas Gramaticales:');
      state.arrows.forEach(a => {
        const rel = getArrowRelMeta(a.relId);
        out.push(`  • [v.${a.fromVerse} «${a.fromWord}» ⟶ v.${a.toVerse} «${a.toWord}» · ${rel.label}]${a.note ? ': ' + a.note : ''}`);
      });
    }
    if (state.manualNotes.length) {
      out.push('\nNotas Morfológicas Manuales:');
      state.manualNotes.forEach(m => out.push(`  • [v.${m.verse} · ${getCatMeta(m.catId)?.label || m.catId}] «${m.word}»: ${m.note}`));
    }
    if (window.EBIVerseNotes && typeof window.EBIVerseNotes.listNotesForPassage === 'function') {
      const bm = state.bibleMeta || {};
      const vns = window.EBIVerseNotes.listNotesForPassage(bm.bookName, bm.chapter, state.passageRef);
      if (vns.length) {
        out.push('\nAnotaciones por Versículo (Compartidas):');
        vns.forEach(vn => out.push(`  • [${vn.ref}]: ${vn.note}`));
      }
    }
    if (state.summaryNote.trim()) {
      out.push('\nSíntesis Gramatical:\n' + state.summaryNote.trim());
    }
    return out.join('\n');
  }

  function copyPlainReport() {
    navigator.clipboard.writeText(buildPlainTextReport()).then(
      () => alert('¡Reporte de Morfología (9 Colores) copiado al portapapeles!'),
      () => alert('No se pudo copiar automáticamente; usa Exportar JSON.')
    );
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `morfologia_${(state.passageRef || 'estudio').replace(/[^a-z0-9]+/gi, '_').toLowerCase()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function importJsonFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const d = JSON.parse(reader.result);
        if (d && Array.isArray(d.verses)) {
          state = Object.assign(state, d);
          if (!Array.isArray(state.arrows)) state.arrows = [];
          reviewErrors = {};
          warmOriginalMatcher();
          saveStorage();
          render();
        }
      } catch (e) { alert('Archivo JSON de Morfología no válido.'); }
    };
    reader.readAsText(file);
  }

  async function exportDocument(format) {
    if (exportBusy || typeof window.html2canvas !== 'function') return;
    exportBusy = true;
    render();
    const pal = getPalette();
    const byId = {};
    pal.forEach(c => { byId[c.id] = c; });
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-9999px;top:0;width:960px;background:#ffffff;color:#0f172a;padding:28px 34px;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;';

    const versesHtml = state.verses.map((v, vIdx) => {
      const words = String(v.text || '').trim().split(/\s+/).filter(Boolean);
      const wHtml = words.map((rw, wIdx) => {
        const mk = state.wordColors[`${vIdx}:${wIdx}`];
        const cat = mk ? byId[mk.catId] : null;
        if (!cat) return `<span>${esc(rw)}</span>`;
        const darkTxt = cat.hex.toLowerCase() === '#eab308' || cat.hex.toLowerCase() === '#ffc107';
        return `<span style="background:${cat.hex};color:${darkTxt ? '#0f172a' : '#fff'};padding:1px 5px;border-radius:4px;font-weight:700;">${esc(rw)}</span>`;
      }).join(' ');
      return `<div style="margin-bottom:10px;font-size:15px;line-height:2;"><strong style="color:#1e3c72;margin-right:6px;">${esc(v.verse)}</strong>${wHtml}</div>`;
    }).join('');

    const groups = collectGroupedTokens();
    const groupsHtml = pal.map(c => {
      const arr = groups.get(c.id) || [];
      if (!arr.length) return '';
      const agg = aggregateCategoryTokens(arr, registryViewMode);
      const bodyStr = registryViewMode === 'linear'
        ? arr.map(x => `«${esc(x.word)}»${x.orig && x.orig.strong ? ` <small style="color:#1d4ed8;">${esc(x.orig.strong)}</small>` : ''} <small>v.${esc(x.verse)}</small>`).join(', ')
        : agg.map(g => `«<strong>${esc(g.forms.join(' / '))}</strong>»${g.count > 1 ? ` (${g.count}×)` : ''}${g.strong ? ` <small style="color:#1d4ed8;">${esc(g.strong)}${g.lemma ? ' ' + esc(g.lemma) : ''}</small>` : ''} <small>v.${esc(g.versesFormatted)}</small>`).join(' · ');
      return `<div style="padding:7px 10px;border-left:4px solid ${c.hex};background:#f8fafc;border-radius:6px;font-size:12.5px;">
        <strong style="color:${c.hex};">${esc(c.label)} (${arr.length}):</strong> ${bodyStr}
      </div>`;
    }).filter(Boolean).join('');

    host.innerHTML = `
      <div style="border-bottom:2px solid #1e3c72;padding-bottom:10px;margin-bottom:14px;">
        <div style="font-size:11px;font-weight:800;text-transform:uppercase;color:#1d4ed8;">Estudio Bíblico Inductivo · Paso 1: Gramática Inicial (Los 9 Colores)</div>
        <h2 style="margin:4px 0 0;color:#1e3c72;">🎨 ${esc(state.passageRef)}</h2>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">
        ${pal.map(c => `<span style="font-size:11px;font-weight:700;padding:2px 8px;border-radius:99px;background:${c.hex};color:${c.hex.toLowerCase() === '#eab308' ? '#0f172a' : '#fff'};">${esc(c.label)}</span>`).join('')}
      </div>
      <div style="padding:14px 16px;border:1px solid #cbd5e1;border-radius:10px;margin-bottom:14px;">${versesHtml}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">${groupsHtml}</div>
      ${Array.isArray(state.arrows) && state.arrows.length ? `<div style="margin-top:12px;padding:10px 12px;border:1px solid #cbd5e1;border-radius:8px;font-size:12.5px;"><strong>🔗 Conexiones y Flechas (${state.arrows.length}):</strong>${state.arrows.map(a => { const rel = getArrowRelMeta(a.relId); return `<div style="margin-top:4px;border-left:3px solid ${rel.color};padding-left:8px;"><strong>v.${esc(a.fromVerse)} «${esc(a.fromWord)}» ⟶ v.${esc(a.toVerse)} «${esc(a.toWord)}»</strong> <span style="color:${rel.color};">(${esc(rel.label)})</span>${a.note ? ': ' + esc(a.note) : ''}</div>`; }).join('')}</div>` : ''}
      ${state.summaryNote.trim() ? `<div style="margin-top:12px;padding:10px 12px;border:1px solid #cbd5e1;border-radius:8px;font-size:13px;white-space:pre-line;"><strong>Síntesis Gramatical:</strong>\n${esc(state.summaryNote.trim())}</div>` : ''}
    `;
    document.body.appendChild(host);
    try {
      const canvas = await window.html2canvas(host, { scale: 2, backgroundColor: '#ffffff' });
      const fname = `morfologia_${(state.passageRef || 'estudio').replace(/[^a-z0-9]+/gi, '_').toLowerCase()}`;
      if (format === 'png') {
        const a = document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = fname + '.png';
        a.click();
      } else if (window.jspdf && window.jspdf.jsPDF) {
        const pdf = new window.jspdf.jsPDF({ orientation: format === 'pdf-landscape' ? 'l' : 'p', unit: 'mm', format: 'a4' });
        const pw = pdf.internal.pageSize.getWidth() - 16;
        const imgH = (canvas.height * pw) / canvas.width;
        pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 8, 8, pw, imgH);
        pdf.save(fname + '.pdf');
      }
    } finally {
      host.remove();
      exportBusy = false;
      render();
    }
  }

  function getSavedList() {
    try { return JSON.parse(localStorage.getItem(SAVED_KEY) || '[]') || []; } catch (e) { return []; }
  }
  function saveCurrentToList() {
    const list = getSavedList();
    list.unshift({ id: uid('mps_'), passageRef: state.passageRef, date: new Date().toLocaleDateString('es-ES'), data: JSON.parse(JSON.stringify(state)) });
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(list.slice(0, 30))); } catch (e) {}
    alert(`Estudio de Morfología «${state.passageRef}» guardado en el navegador.`);
    render();
  }
  function loadSavedStudy(id) {
    const found = getSavedList().find(x => x.id === id);
    if (!found || !found.data) return;
    state = Object.assign(state, found.data, { savedModalOpen: false });
    if (!Array.isArray(state.arrows)) state.arrows = [];
    reviewErrors = {};
    warmOriginalMatcher();
    saveStorage();
    render();
  }
  function deleteSavedStudy(id) {
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(getSavedList().filter(x => x.id !== id))); } catch (e) {}
    render();
  }

  function sendToMarkup() {
    if (window.EBIWorkspaceBridge) {
      window.EBIWorkspaceBridge.sendPassage('mesa-markup', 'morphology');
    }
  }

  function resetModule() {
    undoStack = [];
    ctxState = null;
    noteModalState = null;
    exportMenuOpen = false;
    lastScanNotice = null;
    filterCatId = 'all';
    state.currentStep = 0;
    state.passageRef = 'Sin pasaje cargado';
    state.bibleMeta = null;
    state.rawText = '';
    state.verses = [];
    state.wordColors = {};
    state.wordNotes = {};
    state.manualNotes = [];
    state.arrows = [];
    arrowSource = null;
    selectedArrowId = null;
    state.summaryNote = '';
    state.selectedToken = null;
    state.feedback = null;
    state.tutorChat = [];
    reviewErrors = {};
    saveStorage();
    render();
  }

  // ==========================================================================
  // RENDERIZADO EJECUTIVO DEL PASO 1: MORFOLOGÍA Y 9 COLORES
  // ==========================================================================
  function renderStep0Setup() {
    const srcBookEl = document.getElementById('bibleBook');
    const bm = state.bibleMeta || { bookName: 'Colosenses', version: 'LBLA', chapter: 1, vStart: 13, vEnd: 14 };
    let bookOptsHtml = srcBookEl
      ? srcBookEl.innerHTML.replace(/\s+selected(?:="[^"]*")?/gi, '')
      : '<option value="Colosenses|NT|Col">Colosenses</option><option value="Juan|NT|Jn">Juan</option><option value="Salmos|AT|Sal">Salmos</option><option value="Efesios|NT|Ef">Efesios</option>';
    if (bm.bookName) {
      const targetVal = `value="${bm.bookName}|`;
      bookOptsHtml = bookOptsHtml.replace(targetVal, `selected ${targetVal}`);
    }
    const versions = ['LBLA', 'NBLA', 'RVR1960', 'NVI', 'NTV', 'RVC', 'DHH94I', 'DHHS94', 'TLAI'];
    return `
      <div class="st-card">
        <div class="st-local-bible-banner" style="flex-direction:column;align-items:stretch;">
          <div>
            <strong>📚 Cargar desde tus 9 Biblias Locales (100% Offline):</strong>
            <div style="font-size:0.81rem;opacity:0.86;margin-top:2px;">Elige versión, libro, capítulo y rango de versículos para identificar sus 9 categorías morfológicas:</div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:6px;">
            <select id="mp-bible-ver" class="st-sel" style="font-weight:700;">
              ${versions.map(v => `<option value="${v}" ${bm.version === v ? 'selected' : ''}>${v}</option>`).join('')}
            </select>
            <select id="mp-bible-book" class="st-sel" style="min-width:150px;">${bookOptsHtml}</select>
            <span style="font-size:0.78rem;opacity:0.8;">Cap.</span>
            <input type="number" id="mp-bible-ch" class="st-input" style="width:66px;padding:4px 7px;" min="1" max="150" value="${bm.chapter || 1}" />
            <span style="font-size:0.78rem;opacity:0.8;">v.</span>
            <input type="number" id="mp-bible-vs" class="st-input" style="width:62px;padding:4px 7px;" min="1" max="200" value="${bm.vStart || 1}" />
            <span>—</span>
            <input type="number" id="mp-bible-ve" class="st-input" style="width:62px;padding:4px 7px;" min="1" max="200" value="${bm.vEnd || 10}" />
            <button type="button" class="st-btn primary st-sm" onclick="MorphologyStudio.pullFromPassageBar(false)">📥 Cargar Pasaje</button>
            <button type="button" class="st-btn secondary st-sm" onclick="MorphologyStudio.pullFromPassageBar(true)">🪄 Cargar + Auto-colorear</button>
          </div>
        </div>

        <h4 style="margin:14px 0 8px;">O elige un pasaje modelo para practicar los 9 Colores:</h4>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;margin-bottom:14px;">
          ${SAMPLE_PASSAGES.map(p => `
            <div class="mk-preset-card">
              <div style="font-weight:700;font-size:0.84rem;margin-bottom:6px;">📖 ${esc(p.title)}</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="st-btn primary st-xs" onclick="MorphologyStudio.loadPreset('${esc(p.id)}', false)">Practicar</button>
                <button type="button" class="st-btn secondary st-xs" onclick="MorphologyStudio.loadPreset('${esc(p.id)}', true)">🪄 Auto-colorear</button>
              </div>
            </div>
          `).join('')}
        </div>

        <div style="margin-bottom:10px;">
          <label class="st-lbl">Referencia del pasaje</label>
          <input type="text" id="mp-ref-input" class="st-input" value="${esc(state.passageRef)}" placeholder="Ej. Colosenses 1:13–14 (LBLA)" />
        </div>
        <div style="margin-bottom:12px;">
          <label class="st-lbl">Texto bíblico (conserva números de versículo al inicio de cada línea)</label>
          <textarea id="mp-raw-input" class="st-input" rows="5" style="line-height:1.65;">${esc(state.rawText)}</textarea>
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button type="button" class="st-btn primary" onclick="MorphologyStudio.startFromCustomText(false)">🎨 Iniciar Taller de 9 Colores</button>
          <button type="button" class="st-btn secondary" onclick="MorphologyStudio.startFromCustomText(true)">🪄 Iniciar con Auto-coloreado Offline</button>
          <label class="st-btn secondary" style="cursor:pointer;">
            ⬆ Importar JSON
            <input type="file" accept=".json" style="display:none;" onchange="MorphologyStudio.importJsonFile(this.files[0])" />
          </label>
        </div>
      </div>
    `;
  }

  function renderCanvasAndRegistry(sharedGroups) {
    const pal = getPalette();
    const byId = {};
    pal.forEach(c => { byId[c.id] = c; });
    const groups = sharedGroups || collectGroupedTokens();
    const aiReady = getGlobalAiSettings().ready;

    const effFilter = getActiveFilterCat();
    const effFilterMeta = effFilter !== 'all' ? byId[effFilter] : null;

    const visArrowListAll = showArrows ? getVisibleMorphArrows() : [];
    const arrowEndpointMap = new Map();
    visArrowListAll.forEach(a => {
      const rel = getArrowRelMeta(a.relId);
      const col = rel ? rel.color : '#9333ea';
      if (a.fromKey) {
        const cur = arrowEndpointMap.get(a.fromKey) || { color: col, isFrom: false, isTo: false };
        cur.isFrom = true; cur.color = col;
        arrowEndpointMap.set(a.fromKey, cur);
      }
      if (a.toKey) {
        const cur = arrowEndpointMap.get(a.toKey) || { color: col, isFrom: false, isTo: false };
        cur.isTo = true; cur.color = col;
        arrowEndpointMap.set(a.toKey, cur);
      }
    });
    const selArrowObjAll = selectedArrowId ? visArrowListAll.find(a => a.id === selectedArrowId) : null;

    const versesHtml = state.verses.map((v, vIdx) => {
      const words = String(v.text || '').trim().split(/\s+/).filter(Boolean);
      const tokensHtml = words.map((rawW, wIdx) => {
        const cw = cleanWord(rawW);
        const key = `${vIdx}:${wIdx}`;
        const mk = state.wordColors[key] || null;
        const cat = mk ? byId[mk.catId] : null;
        const visibleCat = (!hideAllColors && cat && (effFilter === 'all' || cat.id === effFilter)) ? cat : null;
        const note = state.wordNotes[key] || '';
        const isSel = state.selectedToken && state.selectedToken.vIdx === vIdx && state.selectedToken.wIdx === wIdx;

        let styleStr = '';
        let phraseGrpAttr = '';
        if (visibleCat) {
          const darkTxt = visibleCat.hex.toLowerCase() === '#eab308' || visibleCat.hex.toLowerCase() === '#ffc107';
          styleStr = `background:${visibleCat.hex};color:${darkTxt ? '#0f172a' : '#ffffff'};border-bottom-color:${visibleCat.hex};font-weight:700;`;
          if (mk && mk.groupId) {
            const prevMk = wIdx > 0 ? state.wordColors[`${vIdx}:${wIdx - 1}`] : null;
            const nextMk = wIdx < words.length - 1 ? state.wordColors[`${vIdx}:${wIdx + 1}`] : null;
            const hasPeer = (prevMk && prevMk.groupId === mk.groupId && prevMk.catId === mk.catId) ||
                            (nextMk && nextMk.groupId === mk.groupId && nextMk.catId === mk.catId);
            if (hasPeer) phraseGrpAttr = `data-ebi-pgrp="mp:${vIdx}:${mk.groupId}"`;
          }
        }
        const revErr = reviewErrors[key] || null;
        const tip = [
          visibleCat ? `${visibleCat.icon} ${visibleCat.label}${mk.detail && mk.detail !== visibleCat.label ? ' · ' + mk.detail : ''}` : '',
          revErr ? `⚠️ Revisar: marcada como ${revErr.userLabel} → el motor sugiere ${revErr.expectedLabel}${revErr.detail ? ' (' + revErr.detail + ')' : ''}` : '',
          note ? `📝 ${note}` : ''
        ].filter(Boolean).join(' | ');

        const isArrowSrc = !!(arrowSource && arrowSource.key === key);
        const isArrowHl = !!(selArrowObjAll && (selArrowObjAll.fromKey === key || selArrowObjAll.toKey === key));
        const epInfo = arrowEndpointMap.get(key) || null;
        const epCls = epInfo ? `mp-arrow-linked ${epInfo.isFrom ? 'mp-arrow-end-from' : ''} ${epInfo.isTo ? 'mp-arrow-end-to' : ''}` : '';
        const finalStyleStr = epInfo ? `${styleStr}--mp-ac:${epInfo.color};` : styleStr;
        return `<span class="mk-word ${visibleCat ? 'marked' : ''} ${revErr ? 'ebi-review-warn' : ''} ${isSel ? 'sel' : ''} ${(activeBrushId || arrowMode) ? 'brush-on' : ''} ${note ? 'has-note' : ''} ${epCls} ${isArrowSrc ? 'mp-arrow-src' : ''} ${isArrowHl ? 'mp-arrow-hl' : ''}"
          data-mp-key="${esc(key)}" ${phraseGrpAttr}
          style="${finalStyleStr}" title="${esc((tip ? (tip + (phraseGrpAttr ? ' · Clic: frase completa | Alt+Clic: 1 palabra' : '')) : '') || (arrowMode ? 'Modo Flecha: clic para elegir origen/destino' : 'Clic para colorear · Shift+Clic frase completa · Alt+Clic 1 palabra · Clic derecho Strong/Nota'))}"
          onclick="MorphologyStudio.onWordClick(event, ${vIdx}, ${wIdx}, '${esc(v.verse)}', '${esc(cw)}')"
          oncontextmenu="MorphologyStudio.onWordContextMenu(event, ${vIdx}, ${wIdx}, '${esc(v.verse)}', '${esc(rawW)}')">${esc(rawW)}${revErr ? `<sup class="ebi-warn-dot" title="${esc('Sugerido: ' + revErr.expectedLabel)}">!</sup>` : ''}${note ? '<sup class="st-note-dot">✦</sup>' : ''}</span>`;
      }).join(' ');

      const vNoteRec = (window.EBIVerseNotes && typeof window.EBIVerseNotes.getNoteForStudioVerse === 'function')
        ? window.EBIVerseNotes.getNoteForStudioVerse('morphology', v.verse)
        : null;
      const hasVNote = Boolean(vNoteRec && vNoteRec.note);
      const vTip = hasVNote
        ? `📝 Nota en v.${v.verse} · Clic izq.: sincronizar Biblia | Clic der.: nota, versiones e interlineal`
        : `📖 v.${v.verse} · Clic izq.: sincronizar Biblia | Clic der.: nota, versiones e interlineal`;
      return `
        <div class="mk-verse-row">
          <button type="button" class="st-v-tag mk-v-num ebi-v-pill ${hasVNote ? 'has-vnote' : ''}" data-ebi-verse="${esc(v.verse)}" data-ebi-studio="morphology" title="${esc(vTip)}" onclick="window.EBIVerseNotes && EBIVerseNotes.onVerseClick(event, { studioId: 'morphology', verse: '${esc(v.verse)}' })" oncontextmenu="window.EBIVerseNotes && EBIVerseNotes.onVerseContextMenu(event, { studioId: 'morphology', verse: '${esc(v.verse)}' })">v.${esc(v.verse)}${hasVNote ? '<span class="ebi-vn-dot" aria-hidden="true"></span>' : ''}</button>
          <div class="mk-verse-text">${tokensHtml}</div>
        </div>
      `;
    }).join('');

    const noticeHtml = lastScanNotice ? `
      <div class="mk-scan-toast ${esc(lastScanNotice.tone || 'info')}">
        <span>${esc(lastScanNotice.text)}</span>
        <button type="button" class="mk-scan-toast-close" onclick="MorphologyStudio.dismissNotice()">✕</button>
      </div>
    ` : '';

    const allActiveGroups = pal.filter(c => (groups.get(c.id) || []).length > 0);
    const activeGroups = effFilter !== 'all' ? allActiveGroups.filter(c => c.id === effFilter) : allActiveGroups;
    const totalMarkedWords = Object.keys(state.wordColors).length;
    const visibleMarkedWords = effFilter !== 'all' ? (groups.get(effFilter) || []).length : totalMarkedWords;

    const origStatusInfo = window.EBIOriginalMatcher
      ? window.EBIOriginalMatcher.getPassageStatusSync(state.verses, state.bibleMeta, state.passageRef)
      : { ready: false, taggedId: '' };

    const registryCardsHtml = activeGroups.length ? `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:8px;margin-bottom:10px;">
        ${activeGroups.map(c => {
          const arr = groups.get(c.id) || [];
          const aggregated = aggregateCategoryTokens(arr, registryViewMode);
          const isFilt = effFilter === c.id;
          return `
            <div class="mk-sum-item" style="border-left-color:${c.hex};${isFilt ? `box-shadow:0 0 0 2px ${c.hex}55;` : ''}"
              onclick="MorphologyStudio.setFilterCat('${isFilt ? 'all' : c.id}')" title="${isFilt ? 'Clic para ver los 9 colores juntos' : `Clic para ver solo ${esc(c.label)}`}">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                <strong style="color:${c.hex};">${c.icon} ${esc(c.label)}</strong>
                <span class="st-meta-chip" title="${arr.length} apariciones en ${aggregated.length} grupo(s)">${registryViewMode === 'linear' ? arr.length : `${aggregated.length} · ${arr.length}×`}</span>
              </div>
              ${registryViewMode === 'linear' ? `
                <div style="font-size:0.79rem;margin-top:5px;line-height:1.5;">
                  ${arr.map(x => `<span style="display:inline-block;margin-right:5px;">«<strong>${esc(x.word)}</strong>»${x.orig && x.orig.strong ? ` <button type="button" class="mp-str-badge" onclick="event.stopPropagation(); window.EBIOriginalMatcher && EBIOriginalMatcher.openStrongInLexicon('${esc(x.orig.strong)}')" title="${esc(x.orig.strong + (x.orig.lemma ? ' ' + x.orig.lemma : ''))}">${esc(x.orig.strong)}</button>` : ''} <small style="opacity:0.72;">v.${esc(x.verse)}</small></span>`).join('')}
                </div>
              ` : `
                <div class="mp-grp-list">
                  ${aggregated.map(g => {
                    const formsTxt = g.forms.join(' / ');
                    const tipParts = [
                      `«${formsTxt}» (${g.count}×) · v.${g.versesFormatted}`,
                      g.strong ? `Idioma original: ${g.strong}${g.lemma ? ' ' + g.lemma : ''}${g.translit ? ' (' + g.translit + ')' : ''}` : 'Sin equivalencia directa 1:1 en interlineal (traducción implícita en español)'
                    ];
                    return `
                      <span class="mp-grp-chip ${g.strong ? 'has-orig' : ''}" title="${esc(tipParts.join(' · '))}">
                        <strong>«${esc(formsTxt)}»</strong>
                        ${g.count > 1 ? `<span class="mp-grp-cnt">${g.count}×</span>` : ''}
                        ${g.strong ? `<button type="button" class="mp-str-badge" onclick="event.stopPropagation(); window.EBIOriginalMatcher && EBIOriginalMatcher.openStrongInLexicon('${esc(g.strong)}')" title="Abrir ${esc(g.strong)}${g.lemma ? ' (' + esc(g.lemma) + ')' : ''} en Léxico">${esc(g.strong)}${g.lemma ? ` <span class="mk-orig-lemma-txt">${esc(g.lemma)}</span>` : ''}</button>` : ''}
                        <span class="mp-grp-verses">v.${esc(g.versesFormatted)}</span>
                      </span>
                    `;
                  }).join('')}
                </div>
              `}
            </div>
          `;
        }).join('')}
      </div>
    ` : (allActiveGroups.length && effFilterMeta ? `
      <div class="mk-empty-registry" style="margin-bottom:10px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
        <span>Aún no hay palabras marcadas con <strong style="color:${effFilterMeta.hex};">${effFilterMeta.icon} ${esc(effFilterMeta.label)}</strong> (tienes <strong>${totalMarkedWords}</strong> en otros pinceles).</span>
        <button type="button" class="st-btn secondary st-xs" onclick="MorphologyStudio.showAllBrushes()">👁️ Ver todos (${totalMarkedWords})</button>
      </div>
    ` : `
      <div class="mk-empty-registry" style="margin-bottom:10px;">
        Pulsa <strong>🪄 Auto-colorear Gramática</strong> arriba a la derecha o haz clic en las palabras del pasaje con cualquiera de los <strong>9 Colores</strong> para ver aquí automáticamente todos los verbos, sustantivos, pronombres, genitivos y preposiciones clasificados.
      </div>
    `);

    const visibleManualNotes = effFilter !== 'all' ? state.manualNotes.filter(m => m.catId === effFilter) : state.manualNotes;
    const manualRowsHtml = visibleManualNotes.length ? `
      <div class="mk-findings-list" style="margin-top:8px;">
        ${visibleManualNotes.map(m => {
          const cat = byId[m.catId] || pal[0];
          return `
            <div class="mk-finding-row" style="border-left:4px solid ${cat.hex};">
              <div class="mk-fd-v-wrap"><span>v.</span><input type="text" class="mk-fd-v-inp" value="${esc(m.verse)}" onchange="MorphologyStudio.updateManualEntry('${esc(m.id)}', 'verse', this.value)" /></div>
              <select class="st-sel mk-fd-tag-sel" style="border-color:${cat.hex};color:${cat.hex};font-weight:700;" onchange="MorphologyStudio.updateManualEntry('${esc(m.id)}', 'catId', this.value)">
                ${pal.map(c => `<option value="${c.id}" ${m.catId === c.id ? 'selected' : ''}>${c.icon} ${esc(c.label)}</option>`).join('')}
              </select>
              <input type="text" id="mp-mn-word-${esc(m.id)}" class="st-input mk-fd-inp" style="max-width:180px;" value="${esc(m.word)}" placeholder="Palabra o giro…" onchange="MorphologyStudio.updateManualEntry('${esc(m.id)}', 'word', this.value)" />
              <input type="text" class="st-input mk-fd-note" value="${esc(m.note)}" placeholder="Anotación morfológica (ej. verbo aoristo, sustantivo clave, genitivo objetivo)…" onchange="MorphologyStudio.updateManualEntry('${esc(m.id)}', 'note', this.value)" />
              <button type="button" class="st-btn ${m.inNotebook ? 'success' : 'secondary'} st-xs" onclick="MorphologyStudio.sendManualEntryToNotebook('${esc(m.id)}')" title="${m.inNotebook ? 'Ya agregada al cuaderno' : 'Agregar este apunte al Cuaderno de Síntesis'}">${m.inNotebook ? '✓' : '↳ Cuaderno'}</button>
              <button type="button" class="st-btn secondary st-xs" onclick="MorphologyStudio.deleteManualEntry('${esc(m.id)}')">✕</button>
            </div>
          `;
        }).join('')}
      </div>
    ` : '';

    const totalArrowsCount = Array.isArray(state.arrows) ? state.arrows.length : 0;
    const arrowsList = getVisibleMorphArrows();
    const arrowTipHtml = arrowMode
      ? (arrowSource
          ? `↗ <strong>Modo Flecha${effFilterMeta ? ` (${effFilterMeta.icon} ${esc(effFilterMeta.short)})` : ''}:</strong> Origen <strong>«${esc(arrowSource.word)}»</strong> (v.${esc(arrowSource.verse)}) → haz clic en la palabra <strong>DESTINO</strong> <button type="button" class="st-btn secondary st-xs" style="margin-left:6px;" onclick="MorphologyStudio.cancelArrowSource()">Cancelar</button>`
          : `↗ <strong>Modo Flecha activo${effFilterMeta ? ` (${effFilterMeta.icon} ${esc(effFilterMeta.short)})` : ''}:</strong> haz clic en la palabra <strong>ORIGEN</strong> y luego en la palabra <strong>DESTINO</strong> para conectarlas con una flecha curva. <button type="button" class="st-btn secondary st-xs" style="margin-left:6px;" onclick="MorphologyStudio.toggleArrowMode()">Salir</button>`)
      : (hideAllColors
        ? `🙈 <strong>Solo texto (colores ocultos):</strong> tus <strong>${totalMarkedWords}</strong> marcas, flechas y notas siguen intactas. <button type="button" class="st-btn secondary st-xs" style="margin-left:6px;" onclick="MorphologyStudio.toggleHideAllColors()">🎨 Mostrar colores</button>`
        : `🎨 <strong>Paso 1 · Gramática Inicial (9 Colores):</strong> <strong>Clic</strong> = colorear palabra · <strong>Shift+Clic</strong> = rango · <strong>↗ Flecha</strong> = conectar palabras · <strong>Clic derecho</strong> → Strong/Nota.${pinShowAll ? ` <span class="st-meta-chip" style="margin-left:4px;border-color:#2563eb88;color:#3b82f6;">📌 Ver todos fijo</span>` : (effFilterMeta ? ` <span class="st-meta-chip" style="margin-left:4px;border-color:${effFilterMeta.hex}88;color:${effFilterMeta.hex};">🎯 Solo ${effFilterMeta.icon} ${esc(effFilterMeta.short)}</span> <button type="button" class="st-btn secondary st-xs" style="margin-left:4px;" onclick="MorphologyStudio.showAllBrushes()">👁️ Ver todos</button>` : '')}`);

    const arrowsCollapsed = Boolean(state.arrowsPanelCollapsed);
    const arrowsPanelHtml = `
      <div class="st-card mp-arrows-card ${arrowsCollapsed ? 'is-collapsed' : ''}">
        <div class="mp-arrows-card-head">
          <button type="button" class="mp-arrows-title-toggle" onclick="MorphologyStudio.toggleArrowsPanelCollapsed()" title="${arrowsCollapsed ? 'Desplegar panel de Conexiones y Flechas' : 'Ocultar panel de Conexiones y Flechas'}">
            <span class="mp-arrows-chevron" aria-hidden="true">${arrowsCollapsed ? '▸' : '▾'}</span>
            <h4 style="margin:0;">🔗 Conexiones y Flechas <span class="st-meta-chip">${arrowsList.length}${effFilter !== 'all' && totalArrowsCount !== arrowsList.length ? ` / ${totalArrowsCount}` : ''}</span>${effFilterMeta ? ` <span class="st-meta-chip" style="border-color:${effFilterMeta.hex}88;color:${effFilterMeta.hex};">${effFilterMeta.icon} ${esc(effFilterMeta.short)}</span>` : ''}</h4>
          </button>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            ${(!arrowsCollapsed && arrowsList.length) ? `<button type="button" class="st-btn secondary st-xs" onclick="MorphologyStudio.sendAllArrowsToNotebook()" title="Insertar las anotaciones de estas flechas en tu Cuaderno de Síntesis sin duplicar">📥 Al cuaderno</button>` : ''}
            ${arrowsList.length ? `<button type="button" class="st-btn secondary st-xs" onclick="MorphologyStudio.toggleShowArrows()">${showArrows ? '🙈 Ocultar trazos' : '👁️ Ver trazos'}</button>` : ''}
            <button type="button" class="st-btn ${arrowMode ? 'primary' : 'secondary'} st-xs" onclick="MorphologyStudio.toggleArrowMode()">${arrowMode ? '✓ Modo Flecha Activo' : '↗ Nueva flecha'}</button>
            <button type="button" class="st-btn secondary st-xs mp-arrows-toggle-btn" onclick="MorphologyStudio.toggleArrowsPanelCollapsed()" title="${arrowsCollapsed ? 'Desplegar Conexiones y Flechas' : 'Ocultar Conexiones y Flechas'}">${arrowsCollapsed ? '▸ Desplegar' : '▾ Ocultar'}</button>
          </div>
        </div>
        ${arrowsCollapsed ? '' : `
        <div class="mp-arrows-card-body">
        <div style="font-size:0.75rem;opacity:0.78;margin-bottom:8px;">Une palabras relacionadas y usa <strong>⇄</strong> (sentido), <strong>↔</strong> (doble punta), <strong>⤿</strong> (lado del arco) o <strong>↳ Cuaderno</strong> para añadir tu nota sin duplicar.</div>
        ${arrowsList.length ? `
          <div class="mk-findings-list">
            ${arrowsList.map(a => {
              const rel = getArrowRelMeta(a.relId);
              const isActA = selectedArrowId === a.id;
              const sym = a.bidir ? '⟷' : '⟶';
              return `
                <div class="mk-finding-row mp-arrow-row ${isActA ? 'active' : ''}" style="border-left:4px solid ${rel.color};">
                  <button type="button" class="mp-arrow-pair-btn" onclick="MorphologyStudio.selectArrow('${esc(a.id)}')" title="Resaltar esta flecha en el texto">
                    <span class="mp-arrow-v">v.${esc(a.fromVerse)}</span> «${esc(a.fromWord)}»
                    <span class="mp-arrow-sym" style="color:${rel.color};">${sym}</span>
                    <span class="mp-arrow-v">v.${esc(a.toVerse)}</span> «${esc(a.toWord)}»
                  </button>
                  <select class="st-sel mk-fd-tag-sel" style="border-color:${rel.color};color:${rel.color};font-weight:700;" onchange="MorphologyStudio.updateArrow('${esc(a.id)}', 'relId', this.value)">
                    ${ARROW_RELATIONS.map(r => `<option value="${r.id}" ${a.relId === r.id ? 'selected' : ''}>${esc(r.label)}</option>`).join('')}
                  </select>
                  <input type="text" id="mp-arrow-note-${esc(a.id)}" class="st-input mk-fd-note" value="${esc(a.note)}" placeholder="Anotación sobre esta conexión…" onchange="MorphologyStudio.updateArrow('${esc(a.id)}', 'note', this.value)" />
                  <button type="button" class="st-btn secondary st-xs" onclick="MorphologyStudio.flipArrow('${esc(a.id)}')" title="Invertir origen y destino (A ⟶ B ↔ B ⟶ A)">⇄</button>
                  <button type="button" class="st-btn ${a.bidir ? 'primary' : 'secondary'} st-xs" onclick="MorphologyStudio.toggleArrowBidir('${esc(a.id)}')" title="Alternar flecha simple (⟶) / doble punta (⟷)">↔</button>
                  <button type="button" class="st-btn secondary st-xs" onclick="MorphologyStudio.flipArrowCurve('${esc(a.id)}')" title="Cambiar lado de la curva (arriba/abajo o izq./der.)">⤿</button>
                  <button type="button" class="st-btn ${a.inNotebook ? 'success' : 'secondary'} st-xs" onclick="MorphologyStudio.sendArrowToNotebook('${esc(a.id)}')" title="${a.inNotebook ? 'Ya agregada al cuaderno (clic para verificar)' : 'Agregar esta anotación al Cuaderno de Síntesis'}">${a.inNotebook ? '✓' : '↳ Cuaderno'}</button>
                  <button type="button" class="st-btn secondary st-xs" onclick="MorphologyStudio.deleteArrow('${esc(a.id)}')" title="Eliminar flecha">✕</button>
                </div>
              `;
            }).join('')}
          </div>
        ` : `<div style="font-size:0.78rem;opacity:0.74;padding:4px 2px;">${effFilter !== 'all' && totalArrowsCount > 0 ? `No hay flechas para <strong>${esc(effFilterMeta ? effFilterMeta.short : effFilter)}</strong> (tienes ${totalArrowsCount} en otros pinceles). Pulsa <strong>👁️ Ver todos</strong> para verlas.` : 'Aún no hay flechas. Pulsa <strong>↗ Flecha</strong> arriba (o clic derecho sobre una palabra → <em>Conectar con otra palabra</em>).'}</div>`}
        </div>
        `}
      </div>
    `;

    return `
      ${noticeHtml}
      <div class="st-canvas-toolbar st-exec-canvas-bar">
        <div class="st-canvas-tip">${arrowTipHtml}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;flex-shrink:0;">
          <button type="button" class="st-btn secondary st-sm" onclick="MorphologyStudio.runOfflineReview()">✅ Revisar (Offline)</button>
          ${aiReady ? `<button type="button" class="st-btn primary st-sm" onclick="MorphologyStudio.askAiTutor()" ${aiBusy ? 'disabled' : ''}>${aiBusy ? '⏳…' : '🧑‍🏫 Evaluar IA'}</button>` : ''}
        </div>
      </div>

      <div id="mp-canvas-wrap" class="st-canvas-box mk-canvas mp-canvas-wrap ${arrowMode ? 'mp-arrow-mode' : ''}" onclick="MorphologyStudio.clearCanvasSelection()">
        <svg id="mp-arrows-svg" class="mp-arrows-svg" aria-hidden="true"></svg>
        <div class="mp-verses-layer">${versesHtml}</div>
      </div>

      <div class="st-card mk-registry-card">
        <div class="mk-registry-head">
          <div>
            <h4 style="margin:0;">📌 Registro Vivo de las 9 Categorías Gramaticales <span class="st-meta-chip">${visibleMarkedWords}${effFilter !== 'all' && totalMarkedWords !== visibleMarkedWords ? ` / ${totalMarkedWords}` : ''} palabra(s)</span>${effFilterMeta ? ` <span class="st-meta-chip" style="border-color:${effFilterMeta.hex}88;color:${effFilterMeta.hex};">${effFilterMeta.icon} ${esc(effFilterMeta.label)}</span>` : ''}${origStatusInfo.ready ? ` <span class="st-meta-chip ok" title="Agrupación verificada con el texto original (${esc(origStatusInfo.taggedId)})">🏛️ Original (${esc(origStatusInfo.taggedId.replace(/_SM$/i, '+'))})</span>` : (origStatusInfo.loading ? ` <span class="st-meta-chip" title="Cargando interlineal original…">⏳ Cargando original…</span>` : '')}</h4>
            <div style="font-size:0.76rem;opacity:0.78;margin-top:2px;">Prioridad al idioma original: palabras con distinto Strong permanecen separadas aunque se parezcan en español.</div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <div class="mp-reg-mode-bar" role="group" aria-label="Modo de agrupación">
              <button type="button" class="mp-reg-mode-btn ${registryViewMode === 'original' ? 'active' : ''}" onclick="MorphologyStudio.setRegistryViewMode('original')" title="Agrupa por lema original Strong (ej. toda/todas/todo → G3956; separa distintos lemas)">🏛️ Por Original</button>
              <button type="button" class="mp-reg-mode-btn ${registryViewMode === 'exact' ? 'active' : ''}" onclick="MorphologyStudio.setRegistryViewMode('exact')" title="Agrupa solo misma palabra española + mismo Strong">🔤 Palabra + Strong</button>
              <button type="button" class="mp-reg-mode-btn ${registryViewMode === 'linear' ? 'active' : ''}" onclick="MorphologyStudio.setRegistryViewMode('linear')" title="Muestra cada aparición en orden del texto">📋 Orden</button>
            </div>
            ${effFilter !== 'all' ? `<button type="button" class="st-btn secondary st-xs" onclick="MorphologyStudio.showAllBrushes()">👁️ Ver todos (${totalMarkedWords})</button>` : ''}
            <button type="button" class="st-btn primary st-xs" onclick="MorphologyStudio.addManualEntry()">+ Añadir apunte manual</button>
          </div>
        </div>
        ${registryCardsHtml}
        ${manualRowsHtml}
      </div>

      ${arrowsPanelHtml}

      <div class="st-card mk-notebook">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
          <h4 style="margin:0;">📝 Cuaderno de Síntesis Gramatical Inicial</h4>
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
            ${(visibleManualNotes.length || Object.keys(state.wordNotes || {}).length) ? `<button type="button" class="st-btn secondary st-xs" onclick="MorphologyStudio.sendAllRegistryNotesToNotebook()" title="Insertar apuntes manuales y notas de palabras al cuaderno sin duplicar">📥 Insertar apuntes/notas</button>` : ''}
            ${arrowsList.length ? `<button type="button" class="st-btn secondary st-xs" onclick="MorphologyStudio.sendAllArrowsToNotebook()" title="Añadir al cuaderno las anotaciones de tus flechas visibles sin duplicar">📥 Insertar flechas (${arrowsList.length})</button>` : ''}
            <button type="button" class="st-link-btn" onclick="if(window.goToShortcut) window.goToShortcut('paso1', 'paso1-colores')">📖 Ver Guía Curso 01 (9 Colores) →</button>
          </div>
        </div>
        <textarea class="st-input" rows="3" placeholder="Resume qué verbos gobiernan el pasaje, quién es el sujeto principal y qué sustantivos o preposiciones destacan antes de pasar a Markup (7 Lentes)…"
          onchange="MorphologyStudio.setSummaryNote(this.value)">${esc(state.summaryNote || '')}</textarea>
      </div>
    `;
  }

  function renderRightPanel(sharedGroups) {
    const pal = getPalette();
    const groups = sharedGroups || collectGroupedTokens();
    const selVerse = state.selectedToken ? state.selectedToken.verse : (state.verses[0] ? state.verses[0].verse : '1');
    const vObj = state.verses.find(x => x.verse === selVerse) || state.verses[0];

    let body = '';
    if (state.rightTab === 'summary') {
      body = `
        <div class="st-side-box highlight st-diag-card">
          <div class="st-diag-head">
            <span class="st-diag-kicker">Guía Rápida · Los 9 Colores</span>
            <button type="button" class="st-link-btn" onclick="if(window.goToShortcut) window.goToShortcut('configGeneral', 'config-colors')" title="Personalizar tonos">⚙️ Ajustar</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:5px;">
            ${pal.map(c => {
              const cnt = (groups.get(c.id) || []).length;
              return `
                <div class="st-gram-hit" style="cursor:pointer;border-left:4px solid ${c.hex};" onclick="MorphologyStudio.selectBrush('${c.id}')">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <strong style="color:${c.hex};font-size:0.8rem;">${c.icon} ${esc(c.label)}</strong>
                    <span class="st-meta-chip">${cnt}</span>
                  </div>
                  <div style="font-size:0.75rem;opacity:0.82;margin-top:2px;">${esc(c.roleDesc)}</div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    } else if (state.rightTab === 'lexicon') {
      const words = vObj ? String(vObj.text || '').split(/\s+/).map(cleanWord).filter(Boolean) : [];
      const quickHits = (inlineGrammarQuery.trim() && window.ExegesisGrammarDB)
        ? window.ExegesisGrammarDB.search(inlineGrammarQuery).slice(0, 5)
        : [];
      const accOpen = (k, def) => (window.EBIConcordance && window.EBIConcordance.isAccOpen) ? window.EBIConcordance.isAccOpen(k, def) : (def ? 'open' : '');
      body = `
        <div id="ebi-side-acc-root-morph" class="ebi-side-acc-root">
          ${window.EBIConcordance && window.EBIConcordance.renderSideToolbar ? window.EBIConcordance.renderSideToolbar('morph') : ''}
          <details class="ebi-acc-panel" data-acc-key="grammar" ${accOpen('grammar', false)} ontoggle="window.EBIConcordance && EBIConcordance.onAccToggle(this,'grammar')">
            <summary class="ebi-acc-summary">
              <span class="ebi-acc-title">🔎 1. Búsqueda Gramatical</span>
              ${quickHits.length ? `<span class="ebi-acc-badge accent">${quickHits.length}</span>` : ''}
            </summary>
            <div class="ebi-acc-body">
              <input type="text" id="mp-inline-gram-inp" class="st-input" style="font-size:0.8rem;padding:6px 8px;" value="${esc(inlineGrammarQuery)}"
                placeholder="Ej: sustantivo, aoristo, participio, genitivo, διά…" oninput="MorphologyStudio.onInlineGrammarSearch(this.value)" />
              ${quickHits.length ? `<div style="margin-top:8px;max-height:170px;overflow-y:auto;">
                ${quickHits.map(h => `<div class="st-gram-hit"><strong>${esc(h.title)}</strong><div>${esc(h.description || h.basicMeaning || '')}</div></div>`).join('')}
              </div>` : ''}
            </div>
          </details>
          ${window.EBIConcordance && window.EBIConcordance.renderComparePlaceholder
            ? window.EBIConcordance.renderComparePlaceholder('morph', state.bibleMeta ? state.bibleMeta.bookName : '', state.bibleMeta ? state.bibleMeta.chapter : '', selVerse)
            : ''}
          <details class="ebi-acc-panel" data-acc-key="logos" ${accOpen('logos', false)} ontoggle="window.EBIConcordance && EBIConcordance.onAccToggle(this,'logos')">
            <summary class="ebi-acc-summary">
              <span class="ebi-acc-title">🌐 3. Strong e Interlineal (LogosKlogos · v.${esc(selVerse)})</span>
              <span class="ebi-acc-badge">${Math.min(words.length, 24)}</span>
            </summary>
            <div class="ebi-acc-body">
              <div style="display:flex;justify-content:flex-end;margin-bottom:6px;">
                <button type="button" class="st-link-btn" onclick="MorphologyStudio.openChapterInterlinear()">📖 Interlineal Cap.</button>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:4px;">
                ${words.slice(0, 24).map(w => `<button type="button" class="st-chip-link" onclick="MorphologyStudio.openWordStrong('${esc(w)}')" title="Clic: Strong externo en LogosKlogos">🔍 ${esc(w)}</button>`).join('')}
              </div>
            </div>
          </details>
          ${window.EBIConcordance ? window.EBIConcordance.renderInlinePlaceholder('morph') : ''}
        </div>
      `;
    } else {
      body = `
        <div class="st-side-box">
          ${state.feedback ? `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;">
              <strong style="font-size:0.84rem;">${state.feedback.source === 'ai' ? '🤖 Tutor IA Gramatical' : '🧭 Revisor Morfológico Offline'}</strong>
              ${Object.keys(reviewErrors).length ? `<button type="button" class="st-btn secondary st-xs" onclick="MorphologyStudio.clearReviewHighlights()" title="Quitar borde de aviso sin cambiar tus marcas">✕ Quitar avisos</button>` : ''}
            </div>
            <div style="font-size:0.82rem;white-space:pre-line;margin-bottom:8px;">${esc(state.feedback.summary)}</div>
            ${(state.feedback.items || []).map(it => `<div class="st-fb-item ${esc(it.level || 'tip')}">${it.level === 'ok' ? '✅' : (it.level === 'warn' ? '⚠️' : '💡')} ${esc(it.message)}</div>`).join('')}
          ` : `<p style="font-size:0.82rem;opacity:0.85;margin:0;">Marca algunas palabras con el pincel elegido y pulsa <strong>«✅ Revisar (Offline)»</strong> o <strong>«🧩 Completar pincel»</strong> para detectar aciertos, faltantes y posibles errores.</p>`}
        </div>
      `;
    }

    return `
      <div class="st-side-tabs">
        <button type="button" class="st-side-tab ${state.rightTab === 'summary' ? 'active' : ''}" onclick="MorphologyStudio.setRightTab('summary')">🎨 9 Colores</button>
        <button type="button" class="st-side-tab ${state.rightTab === 'lexicon' ? 'active' : ''}" onclick="MorphologyStudio.setRightTab('lexicon')">🔎 Léxico</button>
        <button type="button" class="st-side-tab ${state.rightTab === 'tutor' ? 'active' : ''}" onclick="MorphologyStudio.setRightTab('tutor')">🧑‍🏫 Tutor</button>
      </div>
      ${body}
    `;
  }

  function renderCtxMenu() {
    if (!ctxState) return '';
    const pal = getPalette();
    return `
      <div class="st-ctx-backdrop" onclick="MorphologyStudio.closeCtxMenu()">
        <div class="st-ctx-menu" style="left:${ctxState.x}px;top:${ctxState.y}px;" onclick="event.stopPropagation()">
          <div class="st-ctx-head">«${esc(ctxState.word)}» · v.${esc(ctxState.verse)}</div>
          <div class="st-ctx-colors">
            ${pal.map(c => `<button type="button" class="st-ctx-dot" style="background:${c.hex};" title="${esc(c.label)}"
              onclick="MorphologyStudio.toggleWordColor(${ctxState.vIdx}, ${ctxState.wIdx}, '${c.id}'); MorphologyStudio.closeCtxMenu();"></button>`).join('')}
            <button type="button" class="st-ctx-dot eraser" title="Quitar color" onclick="MorphologyStudio.toggleWordColor(${ctxState.vIdx}, ${ctxState.wIdx}, 'eraser'); MorphologyStudio.closeCtxMenu();">✕</button>
          </div>
          <button type="button" class="st-ctx-item" onclick="MorphologyStudio.startArrowFromContext(${ctxState.vIdx}, ${ctxState.wIdx}, '${esc(ctxState.verse)}', '${esc(ctxState.word)}')">↗ Conectar con otra palabra (Flecha)…</button>
          <button type="button" class="st-ctx-item" onclick="MorphologyStudio.openWordNoteModal(${ctxState.vIdx}, ${ctxState.wIdx}, '${esc(ctxState.verse)}', '${esc(ctxState.word)}')">📝 Nota morfológica en esta palabra</button>
          <div class="st-ctx-sep"></div>
          <button type="button" class="st-ctx-item" onclick="MorphologyStudio.openConcordanceInLexicon('${esc(ctxState.word)}', '${esc(ctxState.verse)}')">📖 Concordancia &amp; Strong aquí (Léxico)</button>
          <button type="button" class="st-ctx-item" onclick="MorphologyStudio.openWordStrong('${esc(ctxState.word)}')">🔍 Buscar Strong (LogosKlogos)</button>
          <button type="button" class="st-ctx-item" onclick="MorphologyStudio.openChapterInterlinear()">📖 Ver capítulo en Interlineal</button>
          <button type="button" class="st-ctx-item" onclick="MorphologyStudio.closeCtxMenu(); if(window.openGrammarSearchWithQuery) window.openGrammarSearchWithQuery('${esc(ctxState.word)}');">🔎 Analizar en Búsqueda Gramatical</button>
          ${(window.EBILinguisticsHybrid && typeof window.EBILinguisticsHybrid.isAdmin === 'function' && window.EBILinguisticsHybrid.isAdmin()) ? `
            <div class="st-ctx-sep"></div>
            <button type="button" class="st-ctx-item ebi-ctx-admin-item" onclick="MorphologyStudio.closeCtxMenu(); EBILinguisticsHybrid.openQuickTeachModal('${esc(ctxState.word)}', '${esc((state.wordColors[`${ctxState.vIdx}:${ctxState.wIdx}`] && state.wordColors[`${ctxState.vIdx}:${ctxState.wIdx}`].catId) || 'sustantivo')}', '${esc(state.passageRef || '')} v.${esc(ctxState.verse)}')">🧠 Enseñar «${esc(ctxState.word)}» al motor offline…</button>
          ` : ''}
        </div>
      </div>
    `;
  }

  function renderNoteModal() {
    if (!noteModalState) return '';
    return `
      <div class="st-modal-backdrop" onclick="MorphologyStudio.closeNoteModal()">
        <div class="st-modal" style="max-width:440px;" onclick="event.stopPropagation()">
          <h4 style="margin-top:0;">📝 Nota Morfológica sobre «${esc(noteModalState.word)}» (v.${esc(noteModalState.verse)})</h4>
          <textarea id="mp-word-note-inp" class="st-input" rows="4" placeholder="Ej.: Verbo aoristo indicativo activo; sustantivo en caso dativo; genitivo objetivo…">${esc(noteModalState.text)}</textarea>
          <div style="display:flex;justify-content:space-between;gap:8px;margin-top:12px;">
            ${noteModalState.text ? `<button type="button" class="st-btn secondary st-sm" style="color:#dc2626;" onclick="MorphologyStudio.saveWordNote(true)">🗑️ Eliminar</button>` : '<span></span>'}
            <div style="display:flex;gap:8px;">
              <button type="button" class="st-btn secondary st-sm" onclick="MorphologyStudio.closeNoteModal()">Cancelar</button>
              <button type="button" class="st-btn primary st-sm" onclick="MorphologyStudio.saveWordNote(false)">Guardar</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderSavedModal() {
    const list = getSavedList();
    return `
      <div class="st-modal-backdrop" onclick="MorphologyStudio.closeSavedModal()">
        <div class="st-modal" onclick="event.stopPropagation()">
          <h3 style="margin-top:0;">📂 Mis Estudios de Morfología Guardados</h3>
          ${list.length === 0 ? `<p style="font-size:0.88rem;opacity:0.8;">Aún no has guardado estudios de Morfología en este navegador.</p>` : `
            <div style="max-height:300px;overflow-y:auto;">
              ${list.map(it => `
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px;border-bottom:1px solid rgba(148,163,184,0.25);">
                  <div><strong>${esc(it.passageRef)}</strong><div style="font-size:0.76rem;opacity:0.75;">${esc(it.date)}</div></div>
                  <div style="display:flex;gap:6px;">
                    <button type="button" class="st-btn primary st-xs" onclick="MorphologyStudio.loadSavedStudy('${esc(it.id)}')">Abrir</button>
                    <button type="button" class="st-btn secondary st-xs" onclick="MorphologyStudio.deleteSavedStudy('${esc(it.id)}')">✕</button>
                  </div>
                </div>
              `).join('')}
            </div>
          `}
          <div style="display:flex;justify-content:space-between;margin-top:14px;">
            <button type="button" class="st-btn success st-sm" onclick="MorphologyStudio.saveCurrentToList()">💾 Guardar estudio actual</button>
            <button type="button" class="st-btn secondary st-sm" onclick="MorphologyStudio.closeSavedModal()">Cerrar</button>
          </div>
        </div>
      </div>
    `;
  }

  function render() {
    const root = getRootEl();
    if (!root) return;
    const pal = getPalette();
    const colorCount = Object.keys(state.wordColors).length;
    const aiReady = getGlobalAiSettings().ready;

    const mpGroupsRibbon = state.currentStep === 0 ? new Map() : collectGroupedTokens();
    const mpTotalCount = Object.keys(state.wordColors).length;
    const mpShowingAll = getActiveFilterCat() === 'all';
    const ribbonHtml = state.currentStep === 0 ? `
      <div class="st-ribbon">
        <div class="st-ribbon-group">
          <span class="st-ribbon-label">🎨 Los 9 Colores Morfológicos</span>
          <span style="font-size:0.76rem;opacity:0.82;">${state.verses.length ? `${state.verses.length} versículo(s) listo(s)` : 'Carga un pasaje desde 📖 PASAJE arriba o abajo'}</span>
        </div>
        <div class="st-ribbon-auto-group">
          <button type="button" class="st-brush-pill st-auto-color" onclick="if(!MorphologyStudio.getState().rawText){alert('Carga un pasaje primero.');return;} MorphologyStudio.goToStep(1); MorphologyStudio.autoColorPassage(false, false);">🪄 Auto-colorear Gramática</button>
        </div>
      </div>
    ` : `
      <div class="st-ribbon">
        <div class="st-ribbon-group st-ribbon-brushes">
          <span class="st-ribbon-label">🎨 9 Colores</span>
          ${pal.map(c => {
            const isAct = activeBrushId === c.id;
            const cnt = (mpGroupsRibbon.get(c.id) || []).length;
            const darkTxt = c.hex.toLowerCase() === '#eab308' || c.hex.toLowerCase() === '#ffc107';
            return `
              <button type="button" class="st-brush-pill ${isAct ? 'active' : ''}"
                style="${isAct ? `background:${c.hex};color:${darkTxt ? '#0f172a' : '#fff'};border-color:${c.hex};` : `border-color:${c.hex}77;`}"
                onclick="MorphologyStudio.selectBrush('${c.id}')" title="${esc(c.label)}: ${esc(c.roleDesc)} (clic para marcar y ver solo esta categoría)">
                <span class="st-brush-dot" style="background:${c.hex};"></span>${esc(c.short)}${cnt > 0 ? `<span style="font-size:0.67rem;font-weight:800;margin-left:3px;padding:0 5px;border-radius:99px;background:${isAct ? (darkTxt ? 'rgba(15,23,42,0.18)' : 'rgba(255,255,255,0.25)') : `${c.hex}22`};">${cnt}</span>` : ''}
              </button>
            `;
          }).join('')}
          <span class="st-ribbon-sep"></span>
          <button type="button" class="st-brush-pill ${activeBrushId === 'eraser' ? 'active eraser' : ''}" onclick="MorphologyStudio.selectBrush('eraser')" title="Borrador: quitar color de una palabra">🧹</button>
          <button type="button" class="st-brush-pill ${arrowMode ? 'active mp-arrow-btn-on' : ''}" onclick="MorphologyStudio.toggleArrowMode()" title="Conectar dos palabras con una flecha curva (estilo Biblearc)">↗ Flecha${getVisibleMorphArrows().length ? ` (${getVisibleMorphArrows().length})` : ''}</button>
          ${getVisibleMorphArrows().length ? `<button type="button" class="st-brush-pill ${showArrows ? '' : 'eraser'}" onclick="MorphologyStudio.toggleShowArrows()" title="Mostrar u ocultar las flechas dibujadas sobre el texto">${showArrows ? '👁️ Flechas' : '🙈 Flechas'}</button>` : ''}
          ${(activeBrushId || arrowMode) ? `<button type="button" class="st-brush-pill" onclick="MorphologyStudio.selectBrush(null)" title="Soltar pincel/flecha">✋</button>` : ''}
          <span class="mp-viewall-group ${pinShowAll ? 'is-pinned' : ''}">
            <button type="button" class="st-brush-pill mp-viewall-btn ${mpShowingAll && !hideAllColors ? 'active' : ''}"
              style="${mpShowingAll && !hideAllColors ? 'background:var(--fs-primary);color:#fff;border-color:var(--fs-primary);' : ''}"
              onclick="MorphologyStudio.showAllBrushes()" title="Ver los 9 colores y todo el Registro Vivo juntos">👁️ Ver todos${mpTotalCount > 0 ? ` (${mpTotalCount})` : ''}</button>
            <button type="button" class="st-brush-pill mp-pin-btn ${pinShowAll ? 'active' : ''}"
              onclick="MorphologyStudio.togglePinShowAll()" title="${pinShowAll ? 'Ver todos FIJO: puedes cambiar de pincel viendo los 9 colores (clic para desfijar)' : 'Fijar «Ver todos» para cambiar de pincel manteniendo visibles los 9 colores'}">📌</button>
          </span>
          <button type="button" class="st-brush-pill ${hideAllColors ? 'active mp-hide-colors-on' : ''}"
            onclick="MorphologyStudio.toggleHideAllColors()" title="${hideAllColors ? 'Mostrar nuevamente los colores en el texto' : 'Ocultar solo los colores del texto para leer el pasaje limpio (sin borrar marcas ni ocultar flechas o notas)'}">${hideAllColors ? '🎨 Mostrar colores' : '🙈 Solo texto'}</button>
        </div>
        <div class="st-ribbon-auto-group">
          <button type="button" class="st-brush-pill st-complete-step" onclick="MorphologyStudio.completeCurrentBrushOffline()" title="Completar solo las palabras faltantes del pincel actual respetando tus marcas y resaltando posibles errores para tu revisión manual">🧩 Completar ${activeBrushId && activeBrushId !== 'eraser' ? esc(getCatMeta(activeBrushId)?.short || 'pincel') : 'faltantes'}</button>
          <button type="button" class="st-brush-pill st-auto-color" onclick="MorphologyStudio.autoColorPassage(false, false)" title="Identificar y colorear automáticamente las 9 categorías gramaticales (100% offline)">${window.EBIIcons ? EBIIcons.svg('wand', 13) : ''} Auto-colorear Todo</button>
          <button type="button" class="st-brush-pill" onclick="MorphologyStudio.clearAllColors()" title="Limpiar todos los colores">${window.EBIIcons ? EBIIcons.svg('trash', 13) : ''}</button>
        </div>
      </div>
    `;

    root.innerHTML = `
      <div class="st-shell st-exec" onclick="if(!event.target.closest('.st-dropdown')) MorphologyStudio.closeExportMenu()">
        <div class="st-header st-exec-header">
          <div class="st-exec-title">
            <div class="st-kicker">Módulo 1 · Gramática Inicial · Los 9 Colores Morfológicos · Strong</div>
            <h3 class="st-main-title">${window.EBIIcons ? EBIIcons.svg('palette', 19) : '🎨'} ${esc(state.passageRef)}</h3>
            <div class="st-sub-meta">
              <span class="st-meta-chip">${state.verses.length} versículo${state.verses.length === 1 ? '' : 's'}</span>
              <span class="st-meta-chip">${colorCount} palabra${colorCount === 1 ? '' : 's'} coloreada${colorCount === 1 ? '' : 's'}</span>
              <span class="st-meta-chip ok">Motor Morfológico Offline</span>
            </div>
          </div>
          <div class="st-exec-right">
            <div class="st-seg" role="tablist">
              <button type="button" class="st-seg-btn ${state.currentStep === 0 ? 'active' : ''}" onclick="MorphologyStudio.goToStep(0)">0 · Pasaje</button>
              <button type="button" class="st-seg-btn ${state.currentStep === 1 ? 'active' : ''}" onclick="MorphologyStudio.goToStep(1)">1 · Taller 9 Colores</button>
            </div>
            <div class="st-top-controls">
              <button type="button" class="st-icon-btn" onclick="MorphologyStudio.undo()" ${undoStack.length ? '' : 'disabled'} title="Deshacer">↶</button>
              <div class="st-dropdown ${exportMenuOpen ? 'open' : ''}">
                <button type="button" class="st-btn primary st-sm" onclick="event.stopPropagation(); MorphologyStudio.toggleExportMenu()" ${exportBusy ? 'disabled' : ''}>${window.EBIIcons ? EBIIcons.svg('upload', 13) : ''} Exportar ▾</button>
                ${exportMenuOpen ? `
                  <div class="st-dropdown-menu" onclick="event.stopPropagation(); MorphologyStudio.closeExportMenu()">
                    <button type="button" onclick="MorphologyStudio.exportDocument('png')">📸 Imagen PNG (9 Colores)</button>
                    <button type="button" onclick="MorphologyStudio.exportDocument('pdf-portrait')">📄 PDF Vertical (A4)</button>
                    <button type="button" onclick="MorphologyStudio.exportDocument('pdf-landscape')">📄 PDF Horizontal (A4)</button>
                    <button type="button" onclick="MorphologyStudio.copyPlainReport()">📋 Copiar como texto</button>
                    <button type="button" onclick="MorphologyStudio.exportJson()">⬇ Archivo JSON</button>
                    <div class="st-dropdown-sep"></div>
                    <button type="button" onclick="MorphologyStudio.sendToMarkup()">🔭 Continuar a 2. Markup (7 Lentes) →</button>
                  </div>
                ` : ''}
              </div>
              <button type="button" class="st-btn secondary st-sm" onclick="MorphologyStudio.openSavedModal()">${window.EBIIcons ? EBIIcons.svg('database', 13) : ''} En navegador (${getSavedList().length})</button>
              <button type="button" class="st-btn secondary st-sm" onclick="if(window.goToShortcut) window.goToShortcut('paso1', 'paso1-colores')">${window.EBIIcons ? EBIIcons.svg('graduation-cap', 14) : ''} Curso 01</button>
              <button type="button" class="st-btn secondary st-sm mesa-danger-btn" onclick="if(window.EBIStudiesStore) EBIStudiesStore.clearCurrentTab('mesa-morfologia')">${window.EBIIcons ? EBIIcons.svg('eraser', 13) : ''} Borrar módulo</button>
              <button type="button" class="st-btn secondary st-sm" onclick="if(window.selectMainSection) window.selectMainSection('configGeneral')">
                ${window.EBIIcons ? EBIIcons.svg('settings', 13) : ''} <span class="st-ai-dot ${aiReady ? 'on' : ''}"></span>${aiReady ? 'IA Activa' : 'Solo Offline'}
              </button>
            </div>
          </div>
        </div>

        ${window.EBIWorkspaceBridge ? window.EBIWorkspaceBridge.renderFlowBar('morphology') : ''}
        ${ribbonHtml}

        <div class="st-workspace">
          <div class="st-main-col">
            ${state.currentStep === 0 ? renderStep0Setup() : renderCanvasAndRegistry(mpGroupsRibbon)}
            ${state.currentStep === 1 ? `
              <div class="st-footer-nav">
                <button type="button" class="st-btn secondary" onclick="MorphologyStudio.goToStep(0)">← Cambiar pasaje</button>
                <button type="button" class="st-btn success" onclick="MorphologyStudio.sendToMarkup()">🔭 Continuar a Paso 2: Estudio Markup (7 Lentes) →</button>
              </div>
            ` : ''}
          </div>
          <aside class="st-side-col">${renderRightPanel(mpGroupsRibbon)}</aside>
        </div>
        ${renderCtxMenu()}
        ${renderNoteModal()}
        ${state.savedModalOpen ? renderSavedModal() : ''}
      </div>
    `;
    if (state.rightTab === 'lexicon' && window.EBIConcordance) {
      window.EBIConcordance.paintInlineStudioWidget('morph');
    }
    if (state.currentStep === 1) {
      requestAnimationFrame(drawMorphArrowsOverlay);
    }
  }

  function drawMorphArrowsOverlay() {
    const wrap = document.getElementById('mp-canvas-wrap');
    const svg = document.getElementById('mp-arrows-svg');
    if (!wrap || !svg) return;
    const arrows = getVisibleMorphArrows();
    const removePop = () => {
      const oldPop = wrap.querySelector('#mp-arrow-popover');
      if (oldPop) oldPop.remove();
    };
    if (!showArrows || !arrows.length) {
      svg.innerHTML = '';
      removePop();
      return;
    }

    const wRect = wrap.getBoundingClientRect();
    const width = Math.max(wrap.scrollWidth, wrap.clientWidth, 1);
    const height = Math.max(wrap.scrollHeight, wrap.clientHeight, 1);
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);

    const defs = ARROW_RELATIONS.map(r => `
      <marker id="mp-ah-${r.id}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
        <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="${r.color}" />
      </marker>
    `).join('');

    const paths = [];
    let selAnchor = null;
    arrows.forEach((a, idx) => {
      const elFrom = wrap.querySelector(`[data-mp-key="${a.fromKey}"]`);
      const elTo = wrap.querySelector(`[data-mp-key="${a.toKey}"]`);
      if (!elFrom || !elTo) return;

      const r1 = elFrom.getBoundingClientRect();
      const r2 = elTo.getBoundingClientRect();
      const rel = getArrowRelMeta(a.relId);
      const isSel = selectedArrowId === a.id;
      const cDir = (a.curveDir === -1) ? -1 : 1;

      const x1 = (r1.left - wRect.left) + wrap.scrollLeft + r1.width / 2;
      const x2 = (r2.left - wRect.left) + wrap.scrollLeft + r2.width / 2;
      const y1Top = (r1.top - wRect.top) + wrap.scrollTop;
      const y1Bot = (r1.bottom - wRect.top) + wrap.scrollTop;
      const y2Top = (r2.top - wRect.top) + wrap.scrollTop;
      const y2Bot = (r2.bottom - wRect.top) + wrap.scrollTop;

      const sameLine = Math.abs(y1Top - y2Top) < 22;
      const tierLift = (idx % 3) * 7;
      let d = '';
      let sy = 0, ey = 0, cx = 0, cy = 0;
      if (sameLine) {
        const dist = Math.abs(x2 - x1);
        const arcH = Math.min(58, Math.max(20, dist * 0.22)) + tierLift;
        if (cDir === -1) {
          sy = y1Bot + 2;
          ey = y2Bot + 2;
          cx = (x1 + x2) / 2;
          cy = Math.max(sy, ey) + arcH;
        } else {
          sy = y1Top - 2;
          ey = y2Top - 2;
          cx = (x1 + x2) / 2;
          cy = Math.max(4, Math.min(sy, ey) - arcH);
        }
        d = `M ${x1.toFixed(1)} ${sy.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${ey.toFixed(1)}`;
      } else {
        const goingDown = y2Top > y1Top;
        sy = goingDown ? (y1Bot + 2) : (y1Top - 2);
        ey = goingDown ? (y2Top - 2) : (y2Bot + 2);
        const dx = x2 - x1;
        const baseBow = (dx >= 0 ? 1 : -1) * Math.min(46, Math.max(18, Math.abs(dx) * 0.25)) + (tierLift * (goingDown ? 1 : -1));
        const bow = baseBow * cDir;
        cx = (x1 + x2) / 2 + bow;
        cy = (sy + ey) / 2;
        d = `M ${x1.toFixed(1)} ${sy.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${ey.toFixed(1)}`;
      }

      if (isSel) {
        const mx = 0.25 * x1 + 0.5 * cx + 0.25 * x2;
        const my = 0.25 * sy + 0.5 * cy + 0.25 * ey;
        selAnchor = { mx, my, arrow: a, rel };
      }

      const tipTxt = `${a.fromWord} ${a.bidir ? '↔' : '→'} ${a.toWord} (${rel.label})${a.note ? ': ' + a.note : ''}`;
      const startMarker = a.bidir ? `marker-start="url(#mp-ah-${rel.id})"` : '';
      paths.push(`
        <g class="mp-arrow-grp ${isSel ? 'selected' : ''}">
          <path d="${d}" fill="none" stroke="transparent" stroke-width="15" class="mp-arrow-hit"
            onmouseenter="MorphologyStudio.hoverArrowEndpoints('${esc(a.fromKey)}', '${esc(a.toKey)}', true)"
            onmouseleave="MorphologyStudio.hoverArrowEndpoints('${esc(a.fromKey)}', '${esc(a.toKey)}', false)"
            onclick="event.stopPropagation(); MorphologyStudio.selectArrow('${esc(a.id)}')">
            <title>${esc(tipTxt)} · Clic para editar o borrar (Supr)</title>
          </path>
          <path d="${d}" fill="none" stroke="${rel.color}" stroke-width="${isSel ? '3' : '2'}"
            stroke-linecap="round" opacity="${isSel ? '1' : '0.86'}" class="mp-arrow-vis"
            ${startMarker} marker-end="url(#mp-ah-${rel.id})" style="pointer-events:none;" />
        </g>
      `);
    });

    svg.innerHTML = `<defs>${defs}</defs>${paths.join('')}`;
    renderMorphArrowPopover(wrap, selAnchor);
  }

  function renderMorphArrowPopover(wrap, selAnchor) {
    const existing = wrap.querySelector('#mp-arrow-popover');
    if (!selAnchor || !selAnchor.arrow) {
      if (existing) existing.remove();
      return;
    }
    const { mx, my, arrow: a, rel } = selAnchor;
    const ro = isMorphReadOnly();
    const sym = a.bidir ? '⟷' : '⟶';
    const pop = existing || document.createElement('div');
    pop.id = 'mp-arrow-popover';
    pop.className = `mp-arrow-pop${ro ? ' is-readonly' : ''}`;
    pop.style.setProperty('--ap-c', rel.color);
    pop.onclick = (ev) => ev.stopPropagation();

    if (ro) {
      pop.innerHTML = `
        <div class="mp-ap-head">
          <span class="mp-ap-pair"><span class="mp-ap-dot" style="background:${rel.color};"></span><span class="mp-ap-v">v.${esc(a.fromVerse)}</span> «${esc(a.fromWord)}» <strong style="color:${rel.color};">${sym}</strong> <span class="mp-ap-v">v.${esc(a.toVerse)}</span> «${esc(a.toWord)}»</span>
          <button type="button" class="mp-ap-close" onclick="MorphologyStudio.clearCanvasSelection()" title="Cerrar (Esc)">✕</button>
        </div>
        <div class="mp-ap-ro-body">
          <span class="mp-ap-rel-badge" style="border-color:${rel.color};color:${rel.color};">${esc(rel.label)}</span>
          <div class="mp-ap-ro-note">${a.note ? esc(a.note) : '<em>Sin anotación en esta flecha.</em>'}</div>
          <div class="mp-ap-ro-hint">🔒 Modo Lectura (Alt+E para editar)</div>
        </div>
      `;
    } else {
      pop.innerHTML = `
        <div class="mp-ap-head">
          <span class="mp-ap-pair"><span class="mp-ap-dot" style="background:${rel.color};"></span><span class="mp-ap-v">v.${esc(a.fromVerse)}</span> «${esc(a.fromWord)}» <strong style="color:${rel.color};">${sym}</strong> <span class="mp-ap-v">v.${esc(a.toVerse)}</span> «${esc(a.toWord)}»</span>
          <button type="button" class="mp-ap-close" onclick="MorphologyStudio.clearCanvasSelection()" title="Cerrar (Esc)">✕</button>
        </div>
        <div class="mp-ap-controls">
          <select class="st-sel mp-ap-sel" style="border-color:${rel.color};color:${rel.color};" onchange="MorphologyStudio.updateArrow('${esc(a.id)}', 'relId', this.value)" title="Tipo de relación y color">
            ${ARROW_RELATIONS.map(r => `<option value="${esc(r.id)}" ${a.relId === r.id ? 'selected' : ''}>${esc(r.label)}</option>`).join('')}
          </select>
          <div class="mp-ap-btns">
            <button type="button" class="mp-ap-btn" onclick="MorphologyStudio.flipArrow('${esc(a.id)}')" title="Invertir dirección (A ⟶ B ↔ B ⟶ A)">⇄</button>
            <button type="button" class="mp-ap-btn ${a.bidir ? 'is-on' : ''}" onclick="MorphologyStudio.toggleArrowBidir('${esc(a.id)}')" title="Alternar flecha doble (⟷)">↔</button>
            <button type="button" class="mp-ap-btn" onclick="MorphologyStudio.flipArrowCurve('${esc(a.id)}')" title="Cambiar lado de la curva (arriba/abajo)">⤿</button>
            <button type="button" class="mp-ap-btn ${a.inNotebook ? 'is-ok' : ''}" onclick="MorphologyStudio.sendArrowToNotebook('${esc(a.id)}')" title="${a.inNotebook ? 'Ya enviada al Cuaderno' : 'Enviar al Cuaderno sin duplicar'}">${a.inNotebook ? '✓' : '↳'}</button>
            <button type="button" class="mp-ap-btn is-del" onclick="MorphologyStudio.deleteArrow('${esc(a.id)}')" title="Eliminar flecha (tecla Supr)">🗑️</button>
          </div>
        </div>
        <div class="mp-ap-note-row">
          <input type="text" id="mp-arrow-pop-note-${esc(a.id)}" class="st-input mp-ap-note" value="${esc(a.note || '')}"
            placeholder="Nota rápida (Enter para cerrar · Supr borra la flecha)…"
            oninput="MorphologyStudio.updateArrow('${esc(a.id)}', 'note', this.value)"
            onkeydown="if(event.key==='Enter'||event.key==='Escape'){ event.preventDefault(); event.stopPropagation(); MorphologyStudio.clearCanvasSelection(); }" />
        </div>
      `;
    }

    if (!existing) wrap.appendChild(pop);

    const popW = pop.offsetWidth || 320;
    const popH = pop.offsetHeight || 116;
    const maxW = Math.max(wrap.scrollWidth, wrap.clientWidth, popW + 16);
    const left = Math.max(8, Math.min(maxW - popW - 8, mx - popW / 2));
    let top = my - popH - 14;
    if (top < 8) top = my + 16;
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
  }

  let mpArrowResizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(mpArrowResizeTimer);
    mpArrowResizeTimer = setTimeout(drawMorphArrowsOverlay, 90);
  });

  loadStorage();
  document.addEventListener('DOMContentLoaded', () => {
    render();
    if (window.EBIOriginalMatcher && typeof window.EBIOriginalMatcher.onCatalogReady === 'function') {
      window.EBIOriginalMatcher.onCatalogReady(() => warmOriginalMatcher());
    }
    if (state.verses && state.verses.length) {
      setTimeout(() => prepareHybridInterlinearIfReady(), 180);
    }
  });

  return {
    render,
    warmOriginalMatcher,
    resetModule,
    undo,
    goToStep: n => { state.currentStep = n ? 1 : 0; lastScanNotice = null; saveStorage(); render(); },
    setRightTab: t => { state.rightTab = t; saveStorage(); render(); },
    selectBrush: id => {
      arrowMode = false;
      arrowSource = null;
      selectedArrowId = null;
      state.selectedToken = null;
      if (id) hideAllColors = false;
      if (id && id !== 'eraser') {
        if (pinShowAll) {
          activeBrushId = (activeBrushId === id) ? null : id;
          brushFilterMode = 'all';
          filterCatId = 'all';
        } else if (activeBrushId === id && brushFilterMode === 'all') {
          brushFilterMode = 'only';
          filterCatId = 'all';
        } else if (activeBrushId === id && brushFilterMode === 'only') {
          activeBrushId = null;
          filterCatId = 'all';
        } else {
          activeBrushId = id;
          brushFilterMode = 'only';
          filterCatId = 'all';
        }
      } else {
        activeBrushId = (activeBrushId === id) ? null : id;
        if (pinShowAll) brushFilterMode = 'all';
        filterCatId = 'all';
      }
      render();
    },
    showAllBrushes: () => {
      hideAllColors = false;
      selectedArrowId = null;
      state.selectedToken = null;
      brushFilterMode = 'all';
      filterCatId = 'all';
      render();
    },
    togglePinShowAll: () => {
      pinShowAll = !pinShowAll;
      selectedArrowId = null;
      state.selectedToken = null;
      if (pinShowAll) {
        hideAllColors = false;
        brushFilterMode = 'all';
        filterCatId = 'all';
      } else if (activeBrushId && activeBrushId !== 'eraser') {
        brushFilterMode = 'only';
        filterCatId = 'all';
      }
      render();
    },
    toggleHideAllColors: () => {
      hideAllColors = !hideAllColors;
      render();
    },
    setRegistryViewMode: m => {
      if (['original', 'exact', 'linear'].includes(m)) {
        registryViewMode = m;
        warmOriginalMatcher();
        render();
      }
    },
    setFilterCat: id => {
      hideAllColors = false;
      selectedArrowId = null;
      state.selectedToken = null;
      if (!id || id === 'all') {
        brushFilterMode = 'all';
        filterCatId = 'all';
      } else {
        pinShowAll = false;
        activeBrushId = id;
        brushFilterMode = 'only';
        filterCatId = 'all';
      }
      render();
    },
    dismissNotice: () => { lastScanNotice = null; render(); },
    clearCanvasSelection: () => {
      if (selectedArrowId || state.selectedToken) {
        selectedArrowId = null;
        state.selectedToken = null;
        render();
      }
    },
    toggleExportMenu: () => { exportMenuOpen = !exportMenuOpen; render(); },
    closeExportMenu: () => { if (exportMenuOpen) { exportMenuOpen = false; render(); } },
    loadPreset,
    loadExternalPassage,
    pullFromPassageBar,
    startFromCustomText,
    autoColorPassage,
    completeCurrentBrushOffline,
    clearReviewHighlights,
    toggleWordColor,
    clearAllColors,
    onWordClick,
    onWordContextMenu,
    closeCtxMenu: () => { ctxState = null; render(); },
    addManualEntry,
    updateManualEntry,
    sendManualEntryToNotebook,
    sendAllRegistryNotesToNotebook,
    deleteManualEntry,
    toggleArrowMode,
    cancelArrowSource,
    toggleShowArrows,
    toggleArrowsPanelCollapsed: () => { state.arrowsPanelCollapsed = !state.arrowsPanelCollapsed; saveStorage(); render(); },
    startArrowFromContext,
    selectArrow,
    updateArrow,
    flipArrow,
    toggleArrowBidir,
    flipArrowCurve,
    sendArrowToNotebook,
    sendAllArrowsToNotebook,
    deleteArrow,
    deleteSelectedArrow,
    drawMorphArrowsOverlay,
    hoverArrowEndpoints: (fromKey, toKey, on) => {
      const wrap = document.getElementById('mp-canvas-wrap');
      if (!wrap) return;
      [fromKey, toKey].forEach(k => {
        const el = k ? wrap.querySelector(`[data-mp-key="${k}"]`) : null;
        if (el) el.classList.toggle('mp-arrow-hover-hl', Boolean(on));
      });
    },
    getActiveWordTarget,
    findWordTarget,
    appendNoteToWord,
    appendLineToNotebook,
    setSummaryNote: val => { state.summaryNote = String(val || ''); saveStorage(); },
    openWordNoteModal,
    closeNoteModal: () => { noteModalState = null; render(); },
    saveWordNote,
    openWordStrong,
    openConcordanceInLexicon,
    openChapterInterlinear,
    onInlineGrammarSearch: val => {
      inlineGrammarQuery = val || '';
      render();
      const inp = document.getElementById('mp-inline-gram-inp');
      if (inp) { inp.focus(); try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) {} }
    },
    runOfflineReview,
    askAiTutor,
    copyPlainReport,
    exportJson,
    importJsonFile,
    exportDocument,
    openSavedModal: () => { state.savedModalOpen = true; render(); },
    closeSavedModal: () => { state.savedModalOpen = false; render(); },
    saveCurrentToList,
    loadSavedStudy,
    deleteSavedStudy,
    sendToMarkup,
    getState: () => state
  };
})();
