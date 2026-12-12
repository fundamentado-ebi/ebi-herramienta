// ============================================================================
// MESA Y ESTUDIO GUIADO DE MARKUP: LOS 7 LENTES DEL ESTUDIO BÍBLICO (PASO 1)
// Arquitectura ejecutiva homóloga a PhrasingStudio:
//  - Modo A (100% Offline Guiado con escáner automático de los 7 Lentes)
//  - Modo B1 (Co-piloto Estudiante + IA) y Modo B2 (Demo Completa IA vía API Global)
//  - Conectado a las 9 Biblias Locales (./biblias/js/), Strong, Interlineal, Gramática,
//    Curso Oficial EQUIP de Markup (Paso 1.4), Fraseo DIALS (Paso 2) y Asistente IA
//  - Exportación académica PNG, PDF Vertical/Horizontal, Texto y JSON
// ============================================================================
window.MarkupStudio = (function () {
  const STUDIO_KEY = 'ebi_markup_studio_v1';
  const SAVED_KEY = 'ebi_markup_saved_list_v1';

  const MK = window.MARKUP_KNOWLEDGE;
  const Engine = window.MarkupOfflineEngine;

  let returnToStudioFlag = false;
  let undoStack = [];
  let activeTagId = 'att_rep'; // tag activo o 'eraser' o null
  let brushFilterMode = 'only'; // 'only' | 'all'
  let exportMenuOpen = false;

  function getActiveBrushFilterTag(curLens) {
    if (brushFilterMode !== 'only' || !curLens || !activeTagId || activeTagId === 'eraser') return null;
    return (curLens.tags || []).some(t => t.id === activeTagId) ? activeTagId : null;
  }

  function getQuestionTagId(q) {
    if (!q) return '';
    if (q.tagId) return q.tagId;
    if (q.qType === '¿Qué significa?') return 'q_def';
    if (q.qType === '¿Por qué / Cómo?') return 'q_why';
    if (q.qType === '¿Quién / Cuándo / Dónde?') return 'q_who';
    return '';
  }

  function getTagCountForLens(lens, tagId) {
    if (!lens || !tagId) return 0;
    if (lens.id === 'questions') {
      return (state.questions || []).filter(q => getQuestionTagId(q) === tagId).length;
    }
    return (state.findings || []).filter(f => f.lensId === lens.id && f.tagId === tagId).length;
  }
  let aiBusy = false;
  let exportBusy = false;
  let ctxState = null; // { x, y, vIdx, wIdx, verse, word }
  let noteModalState = null; // { vIdx, wIdx, verse, word, text }
  let inlineGrammarQuery = '';
  let bibleCompareCache = { key: '', rows: [], loading: false };
  let lastScanNotice = null; // { text, tone, ts }
  let reviewWarnKeys = {}; // 'vIdx:wIdx' -> string (aviso no bloqueante)
  let pairingSourceId = null; // id de hallazgo en espera de unirse como par A ↔ B / A ≈ B
  let mergingSourceId = null; // id de hallazgo en espera de unificarse en una sola línea (verificando idioma original)
  let cachedOfflineScan = { sig: '', result: null };

  function getCachedOfflineScan() {
    const sig = String(state.rawText || '') + '|' + (state.verses ? state.verses.length : 0);
    if (cachedOfflineScan.sig === sig && cachedOfflineScan.result) {
      return cachedOfflineScan.result;
    }
    const res = Engine.scanPassageOffline(state.verses || []);
    cachedOfflineScan = { sig, result: res };
    return res;
  }

  const MK_ARROW_RELATIONS = [
    { id: 'contraste',     label: 'Contraste (↔)',              color: '#dc2626' },
    { id: 'repeticion',    label: 'Repetición / Eco',           color: '#d97706' },
    { id: 'simil',         label: 'Símil / Metáfora (≈)',       color: '#0891b2' },
    { id: 'mandato_ancla', label: 'Mandato → Ancla / Fin',      color: '#16a34a' },
    { id: 'causa_efecto',  label: 'Causa → Efecto / Transición', color: '#7c3aed' },
    { id: 'tema',          label: 'Tema / Referencia',          color: '#2563eb' },
    { id: 'teologia',      label: 'Teología / Respuesta',       color: '#0f766e' }
  ];

  function getMkArrowRelMeta(relId) {
    return MK_ARROW_RELATIONS.find(r => r.id === relId) || MK_ARROW_RELATIONS[0];
  }

  function defaultMkArrowRelForStep() {
    const lens = state.currentStep >= 1 && state.currentStep <= 7 ? MK.getLensByNum(state.currentStep) : null;
    if (!lens) return 'contraste';
    if (lens.id === 'attention') {
      if (activeTagId === 'att_rep') return 'repeticion';
      if (activeTagId === 'att_sim') return 'simil';
      return 'contraste';
    }
    if (lens.id === 'topics') return 'tema';
    if (lens.id === 'commands') return 'mandato_ancla';
    if (lens.id === 'transitions') return 'causa_efecto';
    if (lens.id === 'theology') return 'teologia';
    return 'tema';
  }

  function getMkArrowTagId(a, lensId) {
    if (!a) return '';
    if (a.tagId) return a.tagId;
    const findTagAt = (key) => {
      const arr = (state.marks && state.marks[key]) || [];
      const hit = lensId ? arr.find(m => m.lensId === lensId) : arr[0];
      return hit ? hit.tagId : '';
    };
    return findTagAt(a.fromKey) || findTagAt(a.toKey) || '';
  }

  function getAllArrowsForCurrentLens() {
    const list = Array.isArray(state.arrows) ? state.arrows : [];
    if (state.currentStep === 8) {
      return list.filter(a => !a.lensId || a.lensId === 'integral' || state.activeLensToggles[a.lensId] !== false);
    }
    const lens = MK.getLensByNum(state.currentStep);
    if (!lens) return list;
    return list.filter(a => !a.lensId || a.lensId === 'integral' || a.lensId === lens.id);
  }

  function getVisibleArrowsForCurrentStep() {
    const base = getAllArrowsForCurrentLens();
    if (state.currentStep === 8) return base;
    const lens = MK.getLensByNum(state.currentStep);
    if (!lens) return base;
    const filterTagId = getActiveBrushFilterTag(lens);
    if (!filterTagId) return base;
    return base.filter(a => getMkArrowTagId(a, lens.id) === filterTagId);
  }

  function formatMkArrowForNotebook(a) {
    const rel = getMkArrowRelMeta(a.relId);
    const sym = a.bidir ? '⟷' : '⟶';
    const noteTxt = String(a.note || '').trim();
    return `• v.${a.fromVerse} «${a.fromWord}» ${sym} v.${a.toVerse} «${a.toWord}» (${rel.label})${noteTxt ? ': ' + noteTxt : ''}`;
  }

  let arrowMode = false;
  let arrowSource = null; // { key, vIdx, wIdx, verse, word }
  let showArrows = true;
  let selectedArrowId = null;

  let state = {
    mode: 'offline', // 'offline' | 'copilot' | 'autopilot'
    currentStep: 1,  // 0=Pasaje, 1..7=Lentes 1..7, 8=Vista Integral
    activeLensToggles: {
      attention: true, questions: true, topics: true,
      commands: true, context: true, transitions: true, theology: true
    },
    rightTab: 'diag', // 'diag' | 'lexicon' | 'tutor'
    passageRef: MK.SAMPLE_PASSAGES[0].ref,
    bibleMeta: Object.assign({}, MK.SAMPLE_PASSAGES[0].bookMeta),
    rawText: MK.SAMPLE_PASSAGES[0].rawText,
    verses: Engine.parseVerses(MK.SAMPLE_PASSAGES[0].rawText),
    marks: {}, // "vIdx:wIdx" -> [{ lensId, tagId, color, strokeStyle, label, icon }]
    wordNotes: {}, // "vIdx:wIdx" -> "nota de observación"
    questions: [], // [{ id, verse, word, qType, text, answer, spanKey }]
    findings: [],  // [{ id, spanKey, manual, userEdited, lensId, tagId, verse, spanCoords, text, pairText, category, note }]
    mergeGroups: [], // [{ id, lensId, tagId, memberKeys, originalStatus, originalStrongs, originalLemma, originalTranslit }]
    arrows: [],    // [{ id, lensId, fromKey, toKey, fromWord, toWord, fromVerse, toVerse, relId, note }]
    arrowsPanelCollapsed: false,
    coreIssue: '', // Oración unificadora del Asunto Central (Lente 3)
    contextBefore: '', // Resumen del Contexto Precedente (Biblearc Lente 5)
    contextAfter: '',  // Resumen del Contexto Posterior (Biblearc Lente 5)
    lensNotes: {
      attention: '',
      questions: '',
      topics: '',
      commands: '',
      context: '',
      transitions: '',
      theology: ''
    },
    selectedToken: null, // { vIdx, wIdx, verse, word }
    feedback: null,
    tutorChat: [],
    savedModalOpen: false
  };

  function getRootEl() {
    return document.getElementById('markupGuidedStudioMount');
  }

  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function uid(prefix) {
    return (prefix || 'mk_') + Math.random().toString(36).slice(2, 9);
  }

  function loadStorage() {
    try {
      const raw = localStorage.getItem(STUDIO_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p === 'object') {
          state = Object.assign(state, p);
          if (!state.activeLensToggles) {
            state.activeLensToggles = { attention: true, questions: true, topics: true, commands: true, context: true, transitions: true, theology: true };
          }
          if (!state.lensNotes) state.lensNotes = { attention: '', questions: '', topics: '', commands: '', context: '', transitions: '', theology: '' };
          if (!state.marks) state.marks = {};
          if (!state.wordNotes) state.wordNotes = {};
          if (!Array.isArray(state.questions)) state.questions = [];
          if (!Array.isArray(state.findings)) state.findings = [];
          if (!Array.isArray(state.mergeGroups)) state.mergeGroups = [];
          if (!Array.isArray(state.arrows)) state.arrows = [];
          if (typeof state.coreIssue !== 'string') state.coreIssue = '';
          if (typeof state.contextBefore !== 'string') state.contextBefore = '';
          if (typeof state.contextAfter !== 'string') state.contextAfter = '';
          if (!Array.isArray(state.verses) || (!state.verses.length && state.rawText)) {
            state.verses = state.rawText ? Engine.parseVerses(state.rawText) : [];
          }
          upgradeLegacyMarkColors();
          syncFindingsFromMarks();
          backfillWordNotesIntoRegistries();
        }
      }
    } catch (e) {}
  }

  function saveStorage() {
    try { localStorage.setItem(STUDIO_KEY, JSON.stringify(state)); } catch (e) {}
  }

  function pushUndo() {
    undoStack.push(JSON.stringify({
      marks: state.marks,
      wordNotes: state.wordNotes,
      questions: state.questions,
      findings: state.findings,
      mergeGroups: state.mergeGroups || [],
      arrows: state.arrows || [],
      coreIssue: state.coreIssue,
      contextBefore: state.contextBefore,
      contextAfter: state.contextAfter,
      lensNotes: state.lensNotes
    }));
    if (undoStack.length > 30) undoStack.shift();
  }

  function undo() {
    if (!undoStack.length) return;
    const snap = JSON.parse(undoStack.pop());
    state.marks = snap.marks || {};
    state.wordNotes = snap.wordNotes || {};
    state.questions = snap.questions || [];
    state.findings = snap.findings || [];
    state.mergeGroups = Array.isArray(snap.mergeGroups) ? snap.mergeGroups : [];
    state.arrows = Array.isArray(snap.arrows) ? snap.arrows : [];
    mergingSourceId = null;
    state.coreIssue = snap.coreIssue || '';
    state.contextBefore = snap.contextBefore || '';
    state.contextAfter = snap.contextAfter || '';
    state.lensNotes = snap.lensNotes || state.lensNotes;
    pairingSourceId = null;
    arrowSource = null;
    saveStorage();
    render();
  }

  // ==========================================================================
  // CONEXIÓN CON API KEY GLOBAL (GEMINI FREE/PAID + FALLBACK AUTOMÁTICO)
  // ==========================================================================
  function getGlobalAiSettings() {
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
        if (keyPaid) { fallbackKey = keyPaid; fallbackModel = modelPaid; label = `Global Auto (${modelFree} + respaldo)`; }
        else label = `Global Auto (${modelFree})`;
      } else if (keyPaid) {
        primaryKey = keyPaid; primaryModel = modelPaid;
        label = `Global Auto (${modelPaid})`;
      }
    }
    return { ready: !!primaryKey, primaryKey, primaryModel, fallbackKey, fallbackModel, apiMode, label };
  }

  async function callGeminiDirect(apiKey, model, promptText, expectJson) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const body = {
      contents: [{ parts: [{ text: promptText }] }],
      generationConfig: expectJson ? { responseMimeType: 'application/json' } : {}
    };
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (!resp.ok) {
      const errTxt = await resp.text().catch(() => '');
      throw new Error(`Error API (${resp.status}): ${errTxt.slice(0, 140)}`);
    }
    const data = await resp.json();
    return (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts)
      ? data.candidates[0].content.parts.map(p => p.text || '').join('')
      : '';
  }

  async function callAi(promptText, expectJson) {
    const g = getGlobalAiSettings();
    if (!g.ready) throw new Error('Configura tu API Key en «⚙️ Configuración Global → IA y APIs» para usar el Tutor o Demo IA.');
    try {
      return await callGeminiDirect(g.primaryKey, g.primaryModel, promptText, !!expectJson);
    } catch (e1) {
      if (g.fallbackKey) {
        return await callGeminiDirect(g.fallbackKey, g.fallbackModel, promptText, !!expectJson);
      }
      throw e1;
    }
  }

  // ==========================================================================
  // CARGA DE PASAJES (9 BIBLIAS LOCALES + MODELOS DEL CURSO + TEXTO LIBRE)
  // ==========================================================================
  function resetMarksAndLoad(ref, rawText, bibleMeta, autoPreMark) {
    pushUndo();
    state.passageRef = ref || 'Pasaje Bíblico';
    state.rawText = String(rawText || '').trim();
    state.verses = Engine.parseVerses(state.rawText);
    if (bibleMeta) state.bibleMeta = Object.assign({}, bibleMeta);
    state.marks = {};
    state.wordNotes = {};
    state.questions = [];
    state.findings = [];
    state.mergeGroups = [];
    mergingSourceId = null;
    state.arrows = [];
    arrowSource = null;
    selectedArrowId = null;
    state.coreIssue = '';
    state.contextBefore = '';
    state.contextAfter = '';
    state.lensNotes = { attention: '', questions: '', topics: '', commands: '', context: '', transitions: '', theology: '' };
    state.selectedToken = null;
    state.feedback = null;
    state.tutorChat = [];
    lastScanNotice = null;
    reviewWarnKeys = {};
    pairingSourceId = null;
    bibleCompareCache = { key: '', rows: [], loading: false };
    state.currentStep = autoPreMark ? 8 : 1;
    activeTagId = MK.LENSES[0].tags[0].id;
    if (autoPreMark) applyOfflineAutoScan('all', true);
    warmOriginalMatcher();
    saveStorage();
    render();
  }

  function loadPreset(presetId, autoPreMark) {
    const p = MK.SAMPLE_PASSAGES.find(x => x.id === presetId);
    if (!p) return;
    resetMarksAndLoad(p.ref, p.rawText, p.bookMeta, !!autoPreMark);
  }

  function loadExternalPassage(opts) {
    if (!opts || !opts.rawText) return;
    resetMarksAndLoad(opts.ref || 'Pasaje activo', opts.rawText, opts.bibleMeta || null, !!opts.autoPreMark);
  }

  async function pullFromTopPassageBar(autoPreMark) {
    const bookSel = document.getElementById('mk-bible-book') || document.getElementById('bibleBook');
    const verSel = document.getElementById('mk-bible-ver') || document.getElementById('phrasingBibleVersion');
    const chInp = document.getElementById('mk-bible-ch') || document.getElementById('bibleChapter');
    const vsInp = document.getElementById('mk-bible-vs') || document.getElementById('bibleVerseStart');
    const veInp = document.getElementById('mk-bible-ve') || document.getElementById('bibleVerseEnd');

    const parts = bookSel ? String(bookSel.value || 'Salmos|AT|Sal').split('|') : ['Salmos', 'AT', 'Sal'];
    const bookName = parts[0] || 'Salmos';
    const testament = parts[1] || 'AT';
    const abbrev = parts[2] || 'Sal';
    const verKey = verSel ? verSel.value : 'LBLA';
    const ch = parseInt(chInp ? chInp.value : '19', 10) || 1;
    const vs = parseInt(vsInp ? vsInp.value : '7', 10) || 1;
    const veRaw = parseInt(veInp ? veInp.value : String(vs), 10) || vs;
    const ve = veRaw >= vs ? veRaw : vs;

    if (!window.ExegesisBibleStore || typeof window.ExegesisBibleStore.getVersesForPassage !== 'function') {
      alert('No se pudo acceder al almacén de Biblias locales.');
      return;
    }
    const rows = await window.ExegesisBibleStore.getVersesForPassage(verKey, bookName, ch, vs, ve);
    if (!rows || !rows.length) {
      alert(`No se halló ${bookName} ${ch}:${vs}–${ve} en ${verKey}. Verifica el capítulo y versículos.`);
      return;
    }
    const raw = rows.map(r => `${r.verse} ${String(r.text || '').replace(/<[^>]*>/g, '').trim()}`).join('\n');
    const rangeStr = vs === ve ? `${vs}` : `${vs}–${ve}`;
    resetMarksAndLoad(`${bookName} ${ch}:${rangeStr} (${verKey})`, raw, {
      bookName, testament, abbrev, chapter: ch, vStart: vs, vEnd: ve, version: verKey
    }, !!autoPreMark);
  }

  function startFromCustomText(autoPreMark) {
    const refEl = document.getElementById('mk-ref-input');
    const rawEl = document.getElementById('mk-raw-input');
    const raw = rawEl ? rawEl.value.trim() : state.rawText;
    if (!raw) { alert('Pega un texto bíblico o cárgalo desde las 9 Biblias locales.'); return; }
    const ref = (refEl && refEl.value.trim()) || state.passageRef || 'Pasaje Personalizado';
    resetMarksAndLoad(ref, raw, state.bibleMeta, !!autoPreMark);
  }

  // ==========================================================================
  // SINCRONIZACIÓN VIVA DE MARCAS ↔ REGISTRO EDITABLE DE HALLAZGOS (7 LENTES)
  // ==========================================================================
  function cleanPhraseEdges(str) {
    return String(str || '')
      .replace(/^[«»"“”‘’'¿¡(\[{•\-–—]+/, '')
      .replace(/[,.;:!?«»"“”‘’')\]}]+$/, '')
      .trim();
  }

  function upgradeLegacyMarkColors() {
    if (!state.marks || typeof state.marks !== 'object') return;
    Object.keys(state.marks).forEach(k => {
      const arr = state.marks[k];
      if (!Array.isArray(arr)) return;
      state.marks[k] = arr.map(m => {
        const meta = MK.getTagMeta(m.tagId);
        if (!meta) return m;
        return Object.assign({}, m, {
          lensId: meta.lensId,
          tagId: meta.id,
          color: meta.color,
          strokeStyle: meta.strokeStyle || 'solid',
          label: meta.label,
          icon: meta.icon
        });
      });
    });
  }

  function makeMarkEntry(meta, groupId) {
    const entry = {
      lensId: meta.lensId,
      tagId: meta.id,
      color: meta.color,
      strokeStyle: meta.strokeStyle || 'solid',
      label: meta.label,
      icon: meta.icon
    };
    if (groupId) entry.groupId = groupId;
    return entry;
  }

  function marksShareGroup(a, b) {
    if (!a || !b || a.tagId !== b.tagId) return false;
    if (a.groupId || b.groupId) return a.groupId === b.groupId;
    return true;
  }

  function extractContiguousSpansForLens(lensId) {
    const spans = [];
    (state.verses || []).forEach((v, vIdx) => {
      const words = String(v.text || '').trim().split(/\s+/).filter(Boolean);
      let open = null;
      words.forEach((rawW, wIdx) => {
        const arr = state.marks[`${vIdx}:${wIdx}`] || [];
        const hit = arr.find(m => m.lensId === lensId);
        if (hit) {
          if (open && marksShareGroup(open, hit) && wIdx === open.endW + 1) {
            open.endW = wIdx;
            open.rawTokens.push(rawW);
          } else {
            if (open) spans.push(open);
            open = {
              lensId,
              tagId: hit.tagId,
              groupId: hit.groupId || null,
              verse: String(v.verse),
              vIdx,
              startW: wIdx,
              endW: wIdx,
              rawTokens: [rawW]
            };
          }
        } else if (open) {
          spans.push(open);
          open = null;
        }
      });
      if (open) spans.push(open);
    });
    return spans.map(s => {
      const text = cleanPhraseEdges(s.rawTokens.join(' '));
      return Object.assign(s, {
        text,
        spanKey: `auto:${s.lensId}:${s.tagId}:${s.vIdx}:${s.startW}-${s.endW}`,
        spanCoords: { vIdx: s.vIdx, startW: s.startW, endW: s.endW }
      });
    }).filter(s => s.text);
  }

  function defaultCategoryForFinding(lensId, tagId, phraseText, scanCache) {
    if (lensId === 'topics') {
      const cat = MK.inferBiblicalTopic ? MK.inferBiblicalTopic(phraseText) : { name: 'Tema Observado' };
      return cat.name;
    }
    if (lensId === 'transitions') {
      if (scanCache && scanCache.hits && scanCache.hits.transitions) {
        const hit = scanCache.hits.transitions.find(h => !h.isCont && phraseText.toLowerCase().startsWith(h.word.toLowerCase()));
        if (hit && hit.detail) return hit.detail;
      }
      const tm = MK.getTagMeta(tagId);
      return tm ? tm.label : 'Transición estructural';
    }
    const tm = MK.getTagMeta(tagId);
    return tm ? tm.label : '';
  }

  function syncQuestionsFromMarks() {
    const qSpans = extractContiguousSpansForLens('questions');
    const activeKeys = new Set(qSpans.map(s => s.spanKey));

    qSpans.forEach(sp => {
      let existing = state.questions.find(q => q.spanKey === sp.spanKey);
      if (!existing) {
        existing = state.questions.find(q =>
          q.spanCoords &&
          q.spanCoords.vIdx === sp.vIdx &&
          !(q.spanCoords.endW < sp.startW || q.spanCoords.startW > sp.endW)
        );
      }
      const qTypeMap = {
        q_def: '¿Qué significa?',
        q_why: '¿Por qué / Cómo?',
        q_who: '¿Quién / Cuándo / Dónde?'
      };
      const qType = qTypeMap[sp.tagId] || '¿Qué significa?';
      const defaultQ = sp.tagId === 'q_why'
        ? `¿Por qué o cómo ocurre «${sp.text}» en el v.${sp.verse}?`
        : (sp.tagId === 'q_who'
          ? `¿A quién, cuándo o dónde se refiere «${sp.text}» en el v.${sp.verse}?`
          : `¿Qué significa «${sp.text}» en el v.${sp.verse}?`);

      if (existing) {
        existing.spanKey = sp.spanKey;
        existing.spanCoords = sp.spanCoords;
        existing.tagId = sp.tagId;
        existing.verse = sp.verse;
        existing.word = sp.text;
        existing.qType = existing.userEdited ? existing.qType : qType;
        if (!existing.userEdited) existing.text = defaultQ;
      } else {
        let inheritedAns = '';
        for (let wi = sp.startW; wi <= sp.endW; wi++) {
          const wn = String(state.wordNotes[`${sp.vIdx}:${wi}`] || '').trim();
          if (wn) { inheritedAns = wn; break; }
        }
        state.questions.push({
          id: uid('q_'),
          spanKey: sp.spanKey,
          spanCoords: sp.spanCoords,
          tagId: sp.tagId,
          userEdited: false,
          verse: sp.verse,
          word: sp.text,
          qType,
          text: defaultQ,
          answer: inheritedAns
        });
      }
    });

    state.questions = state.questions.filter(q => {
      if (!q.spanKey) return true; // pregunta manual o sugerida
      if (activeKeys.has(q.spanKey)) return true;
      if (q.userEdited || (q.answer && q.answer.trim())) {
        delete q.spanKey;
        delete q.spanCoords;
        return true;
      }
      return false;
    });
  }

  function syncFindingsFromMarks(scanCache) {
    if (!Array.isArray(state.findings)) state.findings = [];
    const scan = scanCache || getCachedOfflineScan();
    const lensOrder = ['attention', 'topics', 'commands', 'context', 'transitions', 'theology'];
    const prevFindings = state.findings.slice();
    const manualList = prevFindings.filter(f => f.manual);
    const autoPrev = prevFindings.filter(f => !f.manual);
    const nextAuto = [];

    // Conjunto de spanKeys absorbidos como segunda mitad de un par (A ↔ B o A ≈ B)
    const absorbedKeys = new Set();
    autoPrev.forEach(f => {
      if (f.pairedSpanKey) absorbedKeys.add(f.pairedSpanKey);
    });

    lensOrder.forEach(lid => {
      const rawSpans = extractContiguousSpansForLens(lid);

      // Agrupar y sumar automáticamente palabras y frases (incluyendo Shift+Clic) idénticas
      // bajo el mismo pincel en todos los lentes (excepto pares Contraste/Símil que se emparejan A ↔ B / A ≈ B)
      const normGroupText = (txt) => cleanPhraseEdges(String(txt || ''))
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[«»"“”‘’',.;:!?()[\]{}]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      const matcher = window.EBIOriginalMatcher || null;
      const processedSpans = [];
      const phraseGroups = new Map();
      rawSpans.forEach(sp => {
        const isPairableTag = lid === 'attention' && (sp.tagId === 'att_contrast' || sp.tagId === 'att_simile');
        const norm = normGroupText(sp.text);
        const origInfo = matcher
          ? matcher.resolveFindingSync({ spanCoords: sp.spanCoords, text: sp.text, verse: sp.verse }, state.verses, state.bibleMeta, state.passageRef)
          : { status: 'pending', strongs: [], primaryStrong: '', lemma: '', translit: '' };
        const strongSig = (origInfo.strongs && origInfo.strongs.length) ? `S:${origInfo.strongs.join('+')}` : 'U';

        if (!isPairableTag && norm) {
          // PRIORIDAD AL IDIOMA ORIGINAL: si dos apariciones en español tienen distinto Strong,
          // NO se agrupan automáticamente (quedan en filas separadas con su respectivo código).
          const gKey = `${sp.tagId}::${norm}::${strongSig}`;
          if (!phraseGroups.has(gKey)) {
            phraseGroups.set(gKey, {
              lensId: lid,
              tagId: sp.tagId,
              norm,
              strongSig,
              origInfo,
              wordSample: sp.text,
              verses: [],
              tokenKeys: [],
              rawSpanKeys: [],
              groupSpans: [],
              firstCoords: sp.spanCoords,
              slotIdx: processedSpans.length
            });
            processedSpans.push(null); // conservar orden de primera aparición en el pasaje
          }
          const grp = phraseGroups.get(gKey);
          if (!grp.verses.includes(sp.verse)) grp.verses.push(sp.verse);
          for (let wi = sp.startW; wi <= sp.endW; wi++) {
            const tk = `${sp.vIdx}:${wi}`;
            if (!grp.tokenKeys.includes(tk)) grp.tokenKeys.push(tk);
          }
          grp.rawSpanKeys.push(sp.spanKey);
          grp.groupSpans.push(sp.spanCoords);
        } else {
          sp.origInfo = origInfo;
          processedSpans.push(sp);
        }
      });

      phraseGroups.forEach(grp => {
        const count = grp.groupSpans.length;
        const baseSpanKey = grp.strongSig === 'U'
          ? `auto:${grp.lensId}:${grp.tagId}:grp:${grp.norm}`
          : `auto:${grp.lensId}:${grp.tagId}:grp:${grp.norm}:${grp.strongSig}`;
        processedSpans[grp.slotIdx] = {
          lensId: grp.lensId,
          tagId: grp.tagId,
          verse: matcher ? matcher.formatVerseList(grp.verses) : grp.verses.join(', '),
          vIdx: grp.firstCoords.vIdx,
          startW: grp.firstCoords.startW,
          endW: grp.firstCoords.endW,
          text: count > 1 ? `${grp.wordSample} (${count}×)` : grp.wordSample,
          baseTerm: grp.wordSample,
          occurrenceCount: count,
          spanKey: baseSpanKey,
          legacySpanKey: `auto:${grp.lensId}:${grp.tagId}:grp:${grp.norm}`,
          spanCoords: grp.firstCoords,
          repTokenKeys: grp.tokenKeys,
          rawSpanKeys: grp.rawSpanKeys,
          groupSpans: grp.groupSpans,
          origInfo: grp.origInfo
        };
      });

      // Aplicar unificaciones manuales confirmadas (state.mergeGroups) para este lente
      const stripStrongSuffix = (k) => String(k || '').replace(/:S:[^:]+$/, '');
      const lensMerges = (state.mergeGroups || []).filter(mg => mg && mg.lensId === lid && Array.isArray(mg.memberKeys) && mg.memberKeys.length >= 2);
      lensMerges.forEach(mg => {
        const memberSet = new Set(mg.memberKeys);
        const legacySet = new Set(
          Array.isArray(mg.memberLegacyKeys) && mg.memberLegacyKeys.length
            ? mg.memberLegacyKeys
            : mg.memberKeys.map(stripStrongSuffix)
        );
        const matchIndices = [];
        processedSpans.forEach((sp, i) => {
          if (!sp) return;
          const exactHit = memberSet.has(sp.spanKey) || (sp.legacySpanKey && memberSet.has(sp.legacySpanKey));
          // Mientras el interlineal aún está cargando (pending), usar clave base para no romper ni perder notas al recargar
          const pendingFallbackHit = (!sp.origInfo || sp.origInfo.status === 'pending') &&
            (legacySet.has(stripStrongSuffix(sp.spanKey)) || (sp.legacySpanKey && legacySet.has(sp.legacySpanKey)));
          if (exactHit || pendingFallbackHit) {
            matchIndices.push(i);
          }
        });
        if (matchIndices.length < 2) return;
        const members = matchIndices.map(i => processedSpans[i]);
        const firstIdx = matchIndices[0];
        const first = members[0];
        const terms = [];
        const termsNorm = new Set();
        const allVerses = [];
        const allTokenKeys = [];
        const allRawKeys = [];
        const allGroupSpans = [];
        const allStrongs = [];
        let totalCount = 0;

        members.forEach(m => {
          const cleanT = String(m.baseTerm || m.text || '').replace(/\s*\(\d+×\)\s*$/, '').trim();
          const tNorm = normGroupText(cleanT);
          if (cleanT && !termsNorm.has(tNorm)) {
            termsNorm.add(tNorm);
            terms.push(cleanT);
          }
          totalCount += (m.occurrenceCount || 1);
          String(m.verse || '').split(',').forEach(v => {
            const vc = v.trim();
            if (vc && !allVerses.includes(vc)) allVerses.push(vc);
          });
          (m.repTokenKeys || []).forEach(tk => { if (!allTokenKeys.includes(tk)) allTokenKeys.push(tk); });
          (m.rawSpanKeys || [m.spanKey]).forEach(rk => { if (rk && !allRawKeys.includes(rk)) allRawKeys.push(rk); });
          (m.groupSpans || (m.spanCoords ? [m.spanCoords] : [])).forEach(gs => allGroupSpans.push(gs));
          ((m.origInfo && m.origInfo.strongs) || []).forEach(s => { if (s && !allStrongs.includes(s)) allStrongs.push(s); });
        });

        const mergedSpanKey = `auto:${lid}:${first.tagId}:merged:${mg.id}`;
        const finalStrongs = (mg.originalStrongs && mg.originalStrongs.length) ? mg.originalStrongs : allStrongs;
        const primaryS = finalStrongs[0] || '';
        const lemmaMeta = (matcher && primaryS) ? matcher.getStrongLemmaInfo(primaryS, '') : { lemma: mg.originalLemma || '', translit: mg.originalTranslit || '' };

        processedSpans[firstIdx] = {
          lensId: lid,
          tagId: first.tagId,
          verse: matcher ? matcher.formatVerseList(allVerses) : allVerses.join(', '),
          vIdx: first.vIdx,
          startW: first.startW,
          endW: first.endW,
          text: `${terms.join(' / ')} (${totalCount}×)`,
          baseTerm: terms.join(' / '),
          occurrenceCount: totalCount,
          spanKey: mergedSpanKey,
          mergeGroupId: mg.id,
          mergedMemberKeys: members.map(m => m.spanKey),
          originalMergeStatus: mg.originalStatus || (finalStrongs.length === 1 ? 'match' : 'unverified'),
          spanCoords: first.spanCoords,
          repTokenKeys: allTokenKeys,
          rawSpanKeys: [...allRawKeys, ...members.map(m => m.spanKey)],
          groupSpans: allGroupSpans,
          origInfo: {
            status: finalStrongs.length ? 'matched' : 'unmatched',
            strongs: finalStrongs,
            primaryStrong: primaryS,
            lemma: mg.originalLemma || lemmaMeta.lemma || '',
            translit: mg.originalTranslit || lemmaMeta.translit || ''
          }
        };
        for (let k = 1; k < matchIndices.length; k++) {
          processedSpans[matchIndices[k]] = null;
        }
      });

      const activeSpanKeySet = new Set(processedSpans.filter(Boolean).map(s => s.spanKey));

      processedSpans.filter(Boolean).forEach(sp => {
        // Si este span ya está absorbido como pareja de otro hallazgo activo, mantenerlo unido
        if (absorbedKeys.has(sp.spanKey)) {
          const host = autoPrev.find(f => f.pairedSpanKey === sp.spanKey && activeSpanKeySet.has(f.spanKey));
          if (host) return;
        }

        let prev = autoPrev.find(f => f.spanKey === sp.spanKey || (sp.legacySpanKey && f.spanKey === sp.legacySpanKey) || (sp.mergeGroupId && f.mergeGroupId === sp.mergeGroupId));
        let mergedNote = null;
        let mergedInNotebook = false;

        if (!prev && sp.groupSpans && sp.groupSpans.length) {
          // Migrar sin perder notas si antes existían filas separadas para esta misma palabra/frase
          const legacyMatches = autoPrev.filter(f =>
            f.lensId === sp.lensId &&
            f.tagId === sp.tagId &&
            (
              (sp.rawSpanKeys && sp.rawSpanKeys.includes(f.spanKey)) ||
              (f.spanCoords && sp.groupSpans.some(sc => sc.vIdx === f.spanCoords.vIdx && !(f.spanCoords.endW < sc.startW || f.spanCoords.startW > sc.endW)))
            )
          );
          if (legacyMatches.length) {
            prev = legacyMatches[0];
            const notesPool = [];
            legacyMatches.forEach(lm => {
              const n = String(lm.note || '').trim();
              if (n && !notesPool.includes(n)) notesPool.push(n);
              if (lm.inNotebook) mergedInNotebook = true;
            });
            if (notesPool.length) mergedNote = notesPool.join(' · ');
          }
        } else if (!prev && sp.spanCoords && !sp.repTokenKeys) {
          prev = autoPrev.find(f =>
            f.lensId === sp.lensId &&
            f.tagId === sp.tagId &&
            !f.repTokenKeys &&
            f.spanCoords &&
            f.spanCoords.vIdx === sp.vIdx &&
            !(f.spanCoords.endW < sp.startW || f.spanCoords.startW > sp.endW)
          );
        }

        const defCat = defaultCategoryForFinding(lid, sp.tagId, sp.text, scan);

        if (prev) {
          // Si el par absorbido ya fue borrado en el lienzo, limpiar pairedSpanKey
          if (prev.pairedSpanKey && !activeSpanKeySet.has(prev.pairedSpanKey) && !prev.userEditedPair) {
            prev.pairText = '';
            prev.pairedSpanKey = null;
            prev.pairedSpanCoords = null;
          }
          nextAuto.push(Object.assign({}, prev, {
            spanKey: sp.spanKey,
            legacySpanKey: sp.legacySpanKey || null,
            mergeGroupId: sp.mergeGroupId || null,
            mergedMemberKeys: sp.mergedMemberKeys || null,
            originalMergeStatus: sp.originalMergeStatus || null,
            origInfo: sp.origInfo || prev.origInfo || null,
            spanCoords: sp.spanCoords,
            repTokenKeys: sp.repTokenKeys || null,
            groupSpans: sp.groupSpans || null,
            occurrenceCount: sp.occurrenceCount || 1,
            verse: sp.verse,
            tagId: sp.tagId,
            text: prev.userEditedText ? prev.text : sp.text,
            note: mergedNote !== null ? mergedNote : prev.note,
            inNotebook: mergedInNotebook || Boolean(prev.inNotebook),
            category: prev.userEditedCategory ? prev.category : defCat
          }));
        } else {
          nextAuto.push({
            id: uid('fd_'),
            spanKey: sp.spanKey,
            legacySpanKey: sp.legacySpanKey || null,
            mergeGroupId: sp.mergeGroupId || null,
            mergedMemberKeys: sp.mergedMemberKeys || null,
            originalMergeStatus: sp.originalMergeStatus || null,
            origInfo: sp.origInfo || null,
            spanCoords: sp.spanCoords,
            repTokenKeys: sp.repTokenKeys || null,
            groupSpans: sp.groupSpans || null,
            occurrenceCount: sp.occurrenceCount || 1,
            manual: false,
            userEditedText: false,
            userEditedPair: false,
            userEditedCategory: false,
            lensId: lid,
            tagId: sp.tagId,
            verse: sp.verse,
            text: sp.text,
            pairText: '',
            pairedSpanKey: null,
            pairedSpanCoords: null,
            category: defCat,
            note: (() => {
              const keys = Array.isArray(sp.repTokenKeys) && sp.repTokenKeys.length
                ? sp.repTokenKeys
                : (sp.spanCoords ? Array.from({ length: sp.spanCoords.endW - sp.spanCoords.startW + 1 }, (_, k) => `${sp.spanCoords.vIdx}:${sp.spanCoords.startW + k}`) : []);
              for (let ki = 0; ki < keys.length; ki++) {
                const wn = String(state.wordNotes[keys[ki]] || '').trim();
                if (wn) return wn;
              }
              return '';
            })()
          });
        }
      });
    });

    // Emparejar automáticamente contrastes léxicos detectados por el motor offline cuando ambos están marcados y sin par
    if (scan && Array.isArray(scan.contrastPairsFound) && scan.contrastPairsFound.length) {
      const usedIds = new Set();
      scan.contrastPairsFound.forEach(cp => {
        const keyA = `auto:attention:att_contrast:${cp.a.vIdx}:${cp.a.wIdx}-${cp.a.wIdx}`;
        const keyB = `auto:attention:att_contrast:${cp.b.vIdx}:${cp.b.wIdx}-${cp.b.wIdx}`;
        const idxA = nextAuto.findIndex(f => f.spanKey === keyA && !f.pairText && !usedIds.has(f.id));
        const idxB = nextAuto.findIndex(f => f.spanKey === keyB && !f.pairText && !usedIds.has(f.id));
        if (idxA >= 0 && idxB >= 0 && idxA !== idxB) {
          const itemA = nextAuto[idxA];
          const itemB = nextAuto[idxB];
          itemA.pairText = itemB.text;
          itemA.pairedSpanKey = itemB.spanKey;
          itemA.pairedSpanCoords = itemB.spanCoords;
          if (itemB.verse && itemB.verse !== itemA.verse) {
            itemA.verse = `${itemA.verse}–${itemB.verse}`;
          }
          usedIds.add(itemA.id);
          usedIds.add(itemB.id);
          nextAuto.splice(idxB, 1);
        }
      });
    }

    state.findings = [...nextAuto, ...manualList];
    syncQuestionsFromMarks();
  }

  function addManualFinding(lensId, defaultTagId) {
    const lens = MK.getLens(lensId);
    if (!lens) return;
    const tag = lens.tags.find(t => t.id === defaultTagId) || lens.tags[0];
    const verse = state.selectedToken ? state.selectedToken.verse : (state.verses[0] ? state.verses[0].verse : '1');
    pushUndo();
    const newItem = {
      id: uid('fd_'),
      spanKey: null,
      spanCoords: null,
      repTokenKeys: null,
      manual: true,
      userEditedText: true,
      userEditedPair: false,
      userEditedCategory: false,
      lensId,
      tagId: tag.id,
      verse: String(verse),
      text: '',
      pairText: '',
      pairedSpanKey: null,
      pairedSpanCoords: null,
      category: lensId === 'topics' ? (MK.BIBLICAL_TOPICS_CATALOG[0]?.name || 'Tema Central') : tag.label,
      note: ''
    };
    state.findings.push(newItem);
    saveStorage();
    render();
    setTimeout(() => {
      const inp = document.getElementById(`mk-fd-text-${newItem.id}`);
      if (inp) inp.focus();
    }, 20);
  }

  function updateFindingField(findingId, field, value) {
    const f = (state.findings || []).find(x => x.id === findingId);
    if (!f) return;
    if (field === 'text') {
      f.text = String(value || '');
      f.userEditedText = true;
      if (f.lensId === 'topics' && !f.userEditedCategory && f.text.trim()) {
        f.category = MK.inferBiblicalTopic(f.text).name;
      }
    } else if (field === 'pairText') {
      f.pairText = String(value || '');
      f.userEditedPair = true;
    } else if (field === 'category') {
      f.category = String(value || '');
      f.userEditedCategory = true;
    } else if (field === 'note') {
      f.note = String(value || '');
      if (f.spanCoords) {
        const anchorKey = `${f.spanCoords.vIdx}:${f.spanCoords.startW}`;
        if (f.note.trim()) state.wordNotes[anchorKey] = f.note.trim();
        else delete state.wordNotes[anchorKey];
      }
    } else if (field === 'verse') {
      f.verse = String(value || '');
    } else if (field === 'tagId') {
      const meta = MK.getTagMeta(value);
      if (meta) {
        const oldTagId = f.tagId;
        f.tagId = meta.id;
        if (f.mergeGroupId && Array.isArray(state.mergeGroups)) {
          const mg = state.mergeGroups.find(x => x.id === f.mergeGroupId);
          if (mg) {
            mg.tagId = meta.id;
            const swapTag = (k) => String(k || '').replace(`:${oldTagId}:`, `:${meta.id}:`);
            if (Array.isArray(mg.memberKeys)) mg.memberKeys = mg.memberKeys.map(swapTag);
            if (Array.isArray(mg.memberLegacyKeys)) mg.memberLegacyKeys = mg.memberLegacyKeys.map(swapTag);
          }
        }
        if (!f.userEditedCategory && f.lensId !== 'topics') {
          f.category = meta.label;
        }
        // Si está vinculado al lienzo, actualizar el color/pincel en TODAS las ocurrencias agrupadas
        if (Array.isArray(f.repTokenKeys) && f.repTokenKeys.length) {
          f.repTokenKeys.forEach(k => {
            const arr = (state.marks[k] || []).slice();
            const idx = arr.findIndex(m => m.lensId === f.lensId);
            if (idx >= 0) {
              arr[idx] = makeMarkEntry(meta, arr[idx].groupId || uid('mg_'));
              state.marks[k] = arr;
            }
          });
          syncFindingsFromMarks();
        } else if (f.spanCoords) {
          const updatedGroupId = uid('mg_');
          for (let wi = f.spanCoords.startW; wi <= f.spanCoords.endW; wi++) {
            const k = `${f.spanCoords.vIdx}:${wi}`;
            const arr = (state.marks[k] || []).slice();
            const idx = arr.findIndex(m => m.lensId === f.lensId);
            if (idx >= 0) arr[idx] = makeMarkEntry(meta, arr[idx].groupId || updatedGroupId);
            state.marks[k] = arr;
          }
          syncFindingsFromMarks();
        }
        saveStorage();
        render();
        return;
      }
    }
    saveStorage();
    if (f.lensId === 'topics' && field === 'category') render();
  }

  function startOrCompletePairing(findingId) {
    if (!pairingSourceId) {
      pairingSourceId = findingId;
      render();
      return;
    }
    if (pairingSourceId === findingId) {
      pairingSourceId = null;
      render();
      return;
    }
    const a = state.findings.find(x => x.id === pairingSourceId);
    const b = state.findings.find(x => x.id === findingId);
    pairingSourceId = null;
    if (!a || !b || a.lensId !== b.lensId) {
      render();
      return;
    }
    pushUndo();
    a.pairText = b.text;
    a.userEditedPair = true;
    if (b.spanKey) {
      a.pairedSpanKey = b.spanKey;
      a.pairedSpanCoords = b.spanCoords;
    }
    if (b.verse && !String(a.verse).includes(b.verse)) {
      a.verse = `${a.verse}–${b.verse}`;
    }
    if (b.note && !a.note) a.note = b.note;
    state.findings = state.findings.filter(x => x.id !== b.id);
    saveStorage();
    render();
  }

  function splitFindingPair(findingId) {
    const f = state.findings.find(x => x.id === findingId);
    if (!f) return;
    pushUndo();
    const oldPairText = f.pairText;
    const hadPairedSpan = !!f.pairedSpanKey;
    f.pairText = '';
    f.userEditedPair = false;
    f.pairedSpanKey = null;
    f.pairedSpanCoords = null;
    if (!hadPairedSpan && oldPairText) {
      state.findings.push({
        id: uid('fd_'),
        spanKey: null,
        spanCoords: null,
        repTokenKeys: null,
        manual: true,
        userEditedText: true,
        userEditedPair: false,
        userEditedCategory: false,
        lensId: f.lensId,
        tagId: f.tagId,
        verse: f.verse,
        text: oldPairText,
        pairText: '',
        pairedSpanKey: null,
        pairedSpanCoords: null,
        category: f.category,
        note: ''
      });
    }
    syncFindingsFromMarks();
    saveStorage();
    render();
  }

  function executeMergeFindings(a, b, comparison) {
    if (!a || !b) return;
    pushUndo();
    const matcher = window.EBIOriginalMatcher || null;
    const mergedNoteParts = [String(a.note || '').trim(), String(b.note || '').trim()].filter(Boolean);
    const mergedNote = Array.from(new Set(mergedNoteParts)).join(' · ');

    if (!a.manual && !b.manual && a.spanKey && b.spanKey) {
      if (!Array.isArray(state.mergeGroups)) state.mergeGroups = [];
      const stripS = (k) => String(k || '').replace(/:S:[^:]+$/, '');
      const keysA = Array.isArray(a.mergedMemberKeys) && a.mergedMemberKeys.length ? a.mergedMemberKeys : [a.spanKey];
      const keysB = Array.isArray(b.mergedMemberKeys) && b.mergedMemberKeys.length ? b.mergedMemberKeys : [b.spanKey];
      const combinedKeys = Array.from(new Set([...keysA, ...keysB]));
      const combinedLegacyKeys = Array.from(new Set(combinedKeys.map(stripS)));

      // Remover grupos anteriores que se estén absorbiendo
      state.mergeGroups = state.mergeGroups.filter(mg => mg.id !== a.mergeGroupId && mg.id !== b.mergeGroupId);
      const newMgId = uid('mgm_');
      const strongs = (comparison && comparison.verdict === 'match' && comparison.sharedStrongs && comparison.sharedStrongs.length)
        ? comparison.sharedStrongs
        : (comparison && comparison.allStrongs ? comparison.allStrongs : []);

      state.mergeGroups.push({
        id: newMgId,
        lensId: a.lensId,
        tagId: a.tagId,
        memberKeys: combinedKeys,
        memberLegacyKeys: combinedLegacyKeys,
        originalStatus: comparison ? comparison.verdict : 'unverified',
        originalStrongs: strongs,
        originalLemma: (comparison && comparison.lemma) || '',
        originalTranslit: (comparison && comparison.translit) || ''
      });

      // Conservar nota combinada en el hallazgo resultante
      a.mergeGroupId = newMgId;
      a.note = mergedNote;
      a.userEditedText = false;
      syncFindingsFromMarks();
      const targetRow = (state.findings || []).find(f => f.mergeGroupId === newMgId);
      if (targetRow && mergedNote) targetRow.note = mergedNote;
    } else {
      // Fusión para filas manuales o mixtas (con snapshot para poder separar con ✂)
      const snapA = JSON.parse(JSON.stringify(a));
      const snapB = JSON.parse(JSON.stringify(b));
      const cleanT = (t) => String(t || '').replace(/\s*\(\d+×\)\s*$/, '').trim();
      const terms = Array.from(new Set([cleanT(a.text), cleanT(b.text)].filter(Boolean)));
      const totalC = (a.occurrenceCount || 1) + (b.occurrenceCount || 1);
      a.text = `${terms.join(' / ')} (${totalC}×)`;
      a.userEditedText = true;
      a.occurrenceCount = totalC;
      a.verse = matcher ? matcher.formatVerseList([a.verse, b.verse]) : [a.verse, b.verse].filter(Boolean).join(', ');
      a.note = mergedNote;
      a.originalMergeStatus = comparison ? comparison.verdict : 'unverified';
      a.origInfo = {
        status: (comparison && comparison.allStrongs && comparison.allStrongs.length) ? 'matched' : 'unmatched',
        strongs: (comparison && comparison.verdict === 'match') ? comparison.sharedStrongs : ((comparison && comparison.allStrongs) || []),
        primaryStrong: (comparison && comparison.primaryStrong) || '',
        lemma: (comparison && comparison.lemma) || '',
        translit: (comparison && comparison.translit) || ''
      };
      a.manualMergedFrom = [...(a.manualMergedFrom || [snapA]), ...(b.manualMergedFrom || [snapB])];
      state.findings = state.findings.filter(x => x.id !== b.id);
    }

    if (comparison && comparison.verdict === 'match') {
      lastScanNotice = {
        tone: 'ok',
        text: `✅ Líneas unificadas (verificado en idioma original): comparten el lema ${comparison.primaryStrong}${comparison.lemma ? ' ' + comparison.lemma : ''}.`
      };
    } else if (comparison && comparison.verdict === 'mismatch') {
      lastScanNotice = {
        tone: 'warn',
        text: `⚠️ Líneas unificadas como familia léxica con distinto lema original (${(comparison.allStrongs || []).join(' + ')}). Puedes separarlas con ✂ en cualquier momento.`
      };
    } else {
      lastScanNotice = {
        tone: 'info',
        text: '⊕ Líneas unificadas (sin equivalencia 1:1 completa en el interlineal). Puedes separarlas con ✂.'
      };
    }
    saveStorage();
    render();
  }

  async function startOrCompleteMerge(findingId) {
    if (!mergingSourceId) {
      pairingSourceId = null;
      mergingSourceId = findingId;
      render();
      return;
    }
    if (mergingSourceId === findingId) {
      mergingSourceId = null;
      render();
      return;
    }
    const a = (state.findings || []).find(x => x.id === mergingSourceId);
    const b = (state.findings || []).find(x => x.id === findingId);
    mergingSourceId = null;
    if (!a || !b || a.lensId !== b.lensId) {
      render();
      return;
    }

    const matcher = window.EBIOriginalMatcher || null;
    if (!matcher) {
      executeMergeFindings(a, b, { verdict: 'unverified', allStrongs: [] });
      return;
    }

    const [origA, origB] = await Promise.all([
      matcher.resolveFindingAsync(a, state.verses, state.bibleMeta, state.passageRef),
      matcher.resolveFindingAsync(b, state.verses, state.bibleMeta, state.passageRef)
    ]);
    const comparison = matcher.compareOriginals(origA, origB);

    if (comparison.verdict === 'match') {
      executeMergeFindings(a, b, comparison);
    } else {
      render();
      matcher.openMergeConfirmModal({
        itemA: a,
        itemB: b,
        origA,
        origB,
        comparison,
        onConfirmForce: () => executeMergeFindings(a, b, comparison),
        onCancel: () => {
          lastScanNotice = {
            tone: 'info',
            text: comparison.verdict === 'mismatch'
              ? `🛡️ Mantenidas separadas: «${a.text}» (${(origA.strongs || []).join(', ')}) y «${b.text}» (${(origB.strongs || []).join(', ')}) son palabras distintas en el idioma original.`
              : 'Unificación cancelada.'
          };
          render();
        }
      });
    }
  }

  function splitMergedFinding(findingId) {
    const f = (state.findings || []).find(x => x.id === findingId);
    if (!f) return;
    pushUndo();
    if (f.mergeGroupId && Array.isArray(state.mergeGroups)) {
      state.mergeGroups = state.mergeGroups.filter(mg => mg.id !== f.mergeGroupId);
      syncFindingsFromMarks();
    } else if (Array.isArray(f.manualMergedFrom) && f.manualMergedFrom.length) {
      const idx = state.findings.findIndex(x => x.id === findingId);
      const restored = f.manualMergedFrom.map(it => Object.assign({}, it, { id: uid('fd_') }));
      state.findings.splice(idx, 1, ...restored);
    }
    lastScanNotice = { tone: 'info', text: '✂ Líneas separadas nuevamente.' };
    saveStorage();
    render();
  }

  function formatFindingForNotebook(f) {
    const tm = MK.getTagMeta(f.tagId);
    const lbl = (f.category && f.category.trim()) || (tm ? tm.label : f.tagId);
    const pairPart = f.pairText ? ` ↔ «${f.pairText}»` : '';
    const notePart = String(f.note || '').trim();
    const origStr = (f.origInfo && f.origInfo.strongs && f.origInfo.strongs.length)
      ? ` · ${f.origInfo.strongs.join('+')}${f.origInfo.lemma ? ' ' + f.origInfo.lemma : ''}`
      : '';
    return `• [v.${f.verse || '?'} · ${lbl}${origStr}] «${f.text || ''}»${pairPart}${notePart ? ': ' + notePart : ''}`;
  }

  function sendFindingToNotebook(findingId) {
    const f = (state.findings || []).find(x => x.id === findingId);
    if (!f) return;
    const lid = resolveTargetLensForNotebook(f.lensId);
    const line = formatFindingForNotebook(f);
    const current = String(state.lensNotes[lid] || '');
    if (current.includes(line)) {
      f.inNotebook = true;
      saveStorage();
      render();
      return;
    }
    pushUndo();
    state.lensNotes[lid] = current.trim() ? `${current.trim()}\n${line}` : line;
    f.inNotebook = true;
    saveStorage();
    render();
  }

  function sendAllFindingsToNotebook(lensId) {
    const curLens = MK.LENSES.find(l => l.id === lensId) || MK.getLensByNum(state.currentStep);
    if (!curLens) return;
    const lid = curLens.id;
    const allLensItems = (state.findings || []).filter(f => f.lensId === lid);
    const filterTagId = getActiveBrushFilterTag(curLens);
    const visItems = filterTagId ? allLensItems.filter(f => f.tagId === filterTagId) : allLensItems;
    if (!visItems.length) return;
    const withNotes = visItems.filter(f => String(f.note || '').trim());
    const sourceList = withNotes.length ? withNotes : visItems;
    const current = String(state.lensNotes[lid] || '');
    const toAdd = [];
    sourceList.forEach(f => {
      const line = formatFindingForNotebook(f);
      if (!current.includes(line) && !toAdd.includes(line)) toAdd.push(line);
      f.inNotebook = true;
    });
    if (!toAdd.length) {
      lastScanNotice = { tone: 'info', text: 'Todos los hallazgos visibles ya estaban incluidos en el Cuaderno de este Lente.' };
      saveStorage();
      render();
      return;
    }
    pushUndo();
    state.lensNotes[lid] = current.trim() ? `${current.trim()}\n${toAdd.join('\n')}` : toAdd.join('\n');
    lastScanNotice = { tone: 'ok', text: `📥 Se insertaron ${toAdd.length} hallazgo(s) en el Cuaderno (sin duplicados).` };
    saveStorage();
    render();
  }

  function formatQuestionForNotebook(q) {
    const ans = String(q.answer || '').trim();
    return `• [v.${q.verse || '?'} · ${q.qType || 'Pregunta'}] ${q.text || ''}${ans ? ' → ' + ans : ''}`;
  }

  function sendQuestionToNotebook(qId) {
    const q = (state.questions || []).find(x => x.id === qId);
    if (!q) return;
    const line = formatQuestionForNotebook(q);
    const current = String(state.lensNotes.questions || '');
    if (current.includes(line)) {
      q.inNotebook = true;
      saveStorage();
      render();
      return;
    }
    pushUndo();
    state.lensNotes.questions = current.trim() ? `${current.trim()}\n${line}` : line;
    q.inNotebook = true;
    saveStorage();
    render();
  }

  function sendAllQuestionsToNotebook() {
    const curLens = MK.LENSES.find(l => l.id === 'questions');
    const filterTagId = curLens ? getActiveBrushFilterTag(curLens) : null;
    const visQs = filterTagId ? (state.questions || []).filter(q => getQuestionTagId(q) === filterTagId) : (state.questions || []);
    if (!visQs.length) return;
    const current = String(state.lensNotes.questions || '');
    const toAdd = [];
    visQs.forEach(q => {
      const line = formatQuestionForNotebook(q);
      if (!current.includes(line) && !toAdd.includes(line)) toAdd.push(line);
      q.inNotebook = true;
    });
    if (!toAdd.length) {
      lastScanNotice = { tone: 'info', text: 'Todas las preguntas visibles ya estaban incluidas en el Cuaderno del Lente 2.' };
      saveStorage();
      render();
      return;
    }
    pushUndo();
    state.lensNotes.questions = current.trim() ? `${current.trim()}\n${toAdd.join('\n')}` : toAdd.join('\n');
    lastScanNotice = { tone: 'ok', text: `📥 Se insertaron ${toAdd.length} pregunta(s) en el Cuaderno del Lente 2 (sin duplicados).` };
    saveStorage();
    render();
  }

  function deleteFinding(findingId) {
    const f = (state.findings || []).find(x => x.id === findingId);
    if (!f) return;
    pushUndo();
    const removeCoords = (coords) => {
      if (!coords) return;
      for (let wi = coords.startW; wi <= coords.endW; wi++) {
        const k = `${coords.vIdx}:${wi}`;
        const kept = (state.marks[k] || []).filter(m => m.lensId !== f.lensId);
        if (kept.length) state.marks[k] = kept;
        else delete state.marks[k];
      }
    };
    if (f.mergeGroupId && Array.isArray(state.mergeGroups)) {
      state.mergeGroups = state.mergeGroups.filter(mg => mg.id !== f.mergeGroupId);
    }
    if (mergingSourceId === findingId) mergingSourceId = null;
    if (Array.isArray(f.repTokenKeys) && f.repTokenKeys.length) {
      f.repTokenKeys.forEach(k => {
        const kept = (state.marks[k] || []).filter(m => m.lensId !== f.lensId);
        if (kept.length) state.marks[k] = kept;
        else delete state.marks[k];
      });
    } else {
      removeCoords(f.spanCoords);
      removeCoords(f.pairedSpanCoords);
    }
    state.findings = state.findings.filter(x => x.id !== findingId);
    syncFindingsFromMarks();
    saveStorage();
    render();
  }

  // ==========================================================================
  // MARCAJE DE LOS 7 LENTES + ESCÁNER OFFLINE + PREGUNTAS + NOTAS
  // ==========================================================================
  function findPhraseRangeForMark(vIdx, wIdx, lensId) {
    const vObj = (state.verses || [])[vIdx];
    if (!vObj) return null;
    const wordsCount = String(vObj.text || '').trim().split(/\s+/).filter(Boolean).length;
    const curArr = state.marks[`${vIdx}:${wIdx}`] || [];
    const hit = curArr.find(m => m.lensId === lensId);
    if (!hit) return null;
    let startW = wIdx;
    let endW = wIdx;
    while (startW > 0) {
      const prevHit = (state.marks[`${vIdx}:${startW - 1}`] || []).find(m => m.lensId === lensId);
      if (prevHit && marksShareGroup(hit, prevHit)) startW--;
      else break;
    }
    while (endW < wordsCount - 1) {
      const nextHit = (state.marks[`${vIdx}:${endW + 1}`] || []).find(m => m.lensId === lensId);
      if (nextHit && marksShareGroup(hit, nextHit)) endW++;
      else break;
    }
    return { vIdx, startW, endW, tagId: hit.tagId, groupId: hit.groupId || null, isPhrase: endW > startW };
  }

  function toggleWordTag(vIdx, wIdx, tagId, singleWordOnly) {
    const key = `${vIdx}:${wIdx}`;
    delete reviewWarnKeys[key];
    pushUndo();
    lastScanNotice = null;
    if (tagId === 'eraser') {
      const curLens = MK.getLensByNum(state.currentStep);
      if (curLens && state.currentStep >= 1 && state.currentStep <= 7) {
        const phrase = !singleWordOnly ? findPhraseRangeForMark(vIdx, wIdx, curLens.id) : null;
        const sW = phrase ? phrase.startW : wIdx;
        const eW = phrase ? phrase.endW : wIdx;
        for (let wi = sW; wi <= eW; wi++) {
          const k = `${vIdx}:${wi}`;
          delete reviewWarnKeys[k];
          const arr = (state.marks[k] || []).filter(m => m.lensId !== curLens.id);
          if (arr.length) state.marks[k] = arr;
          else delete state.marks[k];
        }
      } else {
        if (!singleWordOnly) {
          const curMarks = (state.marks[key] || []).slice();
          curMarks.forEach(cm => {
            const phrase = findPhraseRangeForMark(vIdx, wIdx, cm.lensId);
            if (phrase && phrase.isPhrase) {
              for (let wi = phrase.startW; wi <= phrase.endW; wi++) {
                const k = `${vIdx}:${wi}`;
                const kept = (state.marks[k] || []).filter(m => m.lensId !== cm.lensId);
                if (kept.length) state.marks[k] = kept;
                else delete state.marks[k];
              }
            }
          });
        }
        delete state.marks[key];
      }
      syncFindingsFromMarks();
      saveStorage();
      render();
      return;
    }

    const meta = MK.getTagMeta(tagId);
    if (!meta) return;
    const phrase = !singleWordOnly ? findPhraseRangeForMark(vIdx, wIdx, meta.lensId) : null;

    if (phrase && phrase.isPhrase) {
      if (phrase.tagId === tagId) {
        // Desmarcar toda la frase seleccionada con Shift de un solo clic
        for (let wi = phrase.startW; wi <= phrase.endW; wi++) {
          const k = `${vIdx}:${wi}`;
          delete reviewWarnKeys[k];
          const arr = (state.marks[k] || []).filter(m => m.tagId !== tagId);
          if (arr.length) state.marks[k] = arr;
          else delete state.marks[k];
        }
      } else {
        // Cambiar de pincel a toda la frase manteniendo el mismo grupo
        const keepGrp = phrase.groupId || uid('mg_');
        for (let wi = phrase.startW; wi <= phrase.endW; wi++) {
          const k = `${vIdx}:${wi}`;
          delete reviewWarnKeys[k];
          const arr = Array.isArray(state.marks[k]) ? state.marks[k].slice() : [];
          const sameLensIdx = arr.findIndex(m => m.lensId === meta.lensId);
          const entry = makeMarkEntry(meta, keepGrp);
          if (sameLensIdx >= 0) arr[sameLensIdx] = entry;
          else arr.push(entry);
          state.marks[k] = arr;
        }
      }
      syncFindingsFromMarks();
      saveStorage();
      render();
      return;
    }

    const arr = Array.isArray(state.marks[key]) ? state.marks[key].slice() : [];
    const existingIdx = arr.findIndex(m => m.tagId === tagId);
    if (existingIdx >= 0) {
      arr.splice(existingIdx, 1);
    } else {
      // Si ya tiene otro sub-tag del mismo lente, reemplazarlo por el nuevo sub-tag
      const sameLensIdx = arr.findIndex(m => m.lensId === meta.lensId);
      const entry = makeMarkEntry(meta, uid('mg_'));
      if (sameLensIdx >= 0) arr[sameLensIdx] = entry;
      else arr.push(entry);
    }
    if (arr.length) state.marks[key] = arr;
    else delete state.marks[key];
    syncFindingsFromMarks();
    saveStorage();
    render();
  }

  function applyOfflineAutoScan(lensScope, silent) {
    if (!state.verses || !state.verses.length) {
      if (!silent) {
        lastScanNotice = { tone: 'warn', text: 'Carga primero un pasaje bíblico para poder pre-marcar.' };
        render();
      }
      return 0;
    }
    const scan = getCachedOfflineScan();
    const targetLensIds = lensScope === 'all'
      ? MK.LENSES.map(l => l.id)
      : [lensScope];

    if (!silent) pushUndo();
    let count = 0;
    let totalDetected = 0;

    targetLensIds.forEach(lid => {
      const list = scan.hits[lid] || [];
      totalDetected += list.length;
      list.forEach(h => {
        const key = `${h.vIdx}:${h.wIdx}`;
        const meta = MK.getTagMeta(h.tagId);
        if (!meta) return;
        const arr = Array.isArray(state.marks[key]) ? state.marks[key].slice() : [];
        if (!arr.some(m => m.lensId === lid)) {
          arr.push(makeMarkEntry(meta));
          state.marks[key] = arr;
          count++;
        }
      });
    });

    let addedQs = 0;
    if ((lensScope === 'all' || lensScope === 'questions') && scan.suggestedQuestions.length) {
      scan.suggestedQuestions.forEach(sq => {
        const exists = state.questions.some(q => q.text === sq.text);
        if (!exists && state.questions.length < 8) {
          state.questions.push({
            id: uid('q_'),
            userEdited: false,
            verse: sq.verse || (state.verses[0] ? state.verses[0].verse : '1'),
            word: sq.word || '',
            qType: sq.type || '¿Por qué / Cómo?',
            text: sq.text,
            answer: ''
          });
          addedQs++;
        }
      });
    }

    syncFindingsFromMarks(scan);

    if (!silent) {
      const lensMeta = lensScope === 'all' ? null : MK.getLens(lensScope);
      const scopeName = lensMeta ? lensMeta.shortTitle : 'los 7 Lentes';
      if (count > 0 || addedQs > 0) {
        const parts = [];
        if (count > 0) parts.push(`${count} marca(s) nuevas`);
        if (addedQs > 0) parts.push(`${addedQs} pregunta(s) sugeridas`);
        lastScanNotice = {
          tone: 'ok',
          text: `🪄 Pre-marcado completado en ${scopeName}: ${parts.join(' y ')} añadidas y registradas abajo.`
        };
      } else if (totalDetected > 0) {
        lastScanNotice = {
          tone: 'info',
          text: `ℹ️ Las pistas detectadas automáticamente en ${scopeName} ya están marcadas en tu pasaje y listadas abajo.`
        };
      } else {
        lastScanNotice = {
          tone: 'info',
          text: `ℹ️ No hubo nuevas coincidencias automáticas obvias en ${scopeName}; puedes marcar frases con Clic / Shift+Clic o añadir una fila manual abajo.`
        };
      }
      saveStorage();
      render();
    }
    return count + addedQs;
  }

  function markAllOccurrencesOfWord(wordClean, tagId) {
    const low = String(wordClean || '').toLowerCase();
    const meta = MK.getTagMeta(tagId);
    if (!low || !meta) return;
    pushUndo();
    state.verses.forEach((v, vIdx) => {
      const words = String(v.text || '').trim().split(/\s+/).filter(Boolean);
      words.forEach((w, wIdx) => {
        if (Engine.cleanWord(w).toLowerCase() === low) {
          const key = `${vIdx}:${wIdx}`;
          const arr = Array.isArray(state.marks[key]) ? state.marks[key].slice() : [];
          if (!arr.some(m => m.lensId === meta.lensId)) {
            arr.push(makeMarkEntry(meta, uid('mg_')));
            state.marks[key] = arr;
          }
        }
      });
    });
    syncFindingsFromMarks();
    saveStorage();
    render();
  }

  function clearMarksForLens(lensId) {
    const msg = lensId === 'all'
      ? '¿Limpiar TODAS las marcas y registros automáticos de los 7 Lentes de este pasaje?'
      : '¿Limpiar las marcas de este lente?';
    if (!confirm(msg)) return;
    pushUndo();
    lastScanNotice = null;
    pairingSourceId = null;
    mergingSourceId = null;
    mergingSourceId = null;
    if (lensId === 'all') {
      state.marks = {};
      state.wordNotes = {};
      state.mergeGroups = [];
      state.findings = state.findings.filter(f => f.manual);
    } else {
      Object.keys(state.marks).forEach(k => {
        const kept = (state.marks[k] || []).filter(m => m.lensId !== lensId);
        if (kept.length) state.marks[k] = kept;
        else delete state.marks[k];
      });
      state.mergeGroups = (state.mergeGroups || []).filter(mg => mg.lensId !== lensId);
      state.findings = state.findings.filter(f => f.lensId !== lensId || f.manual);
    }
    syncFindingsFromMarks();
    saveStorage();
    render();
  }

  function applyRangeWordTag(vIdx, startW, endW, tagId) {
    const s = Math.min(startW, endW);
    const e = Math.max(startW, endW);
    const rangeGroupId = tagId === 'eraser' ? null : uid('mg_');
    pushUndo();
    lastScanNotice = null;
    for (let wi = s; wi <= e; wi++) {
      const key = `${vIdx}:${wi}`;
      if (tagId === 'eraser') {
        const curLens = MK.getLensByNum(state.currentStep);
        if (curLens && state.currentStep >= 1 && state.currentStep <= 7) {
          const arr = (state.marks[key] || []).filter(m => m.lensId !== curLens.id);
          if (arr.length) state.marks[key] = arr;
          else delete state.marks[key];
        } else {
          delete state.marks[key];
        }
      } else {
        const meta = MK.getTagMeta(tagId);
        if (!meta) continue;
        const arr = Array.isArray(state.marks[key]) ? state.marks[key].slice() : [];
        const sameLensIdx = arr.findIndex(m => m.lensId === meta.lensId);
        const entry = makeMarkEntry(meta, rangeGroupId);
        if (sameLensIdx >= 0) arr[sameLensIdx] = entry;
        else arr.push(entry);
        state.marks[key] = arr;
      }
    }
    syncFindingsFromMarks();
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
    arrowSource = { key: `${vIdx}:${wIdx}`, vIdx, wIdx, verse: String(verse), word: Engine.cleanWord(word) };
    render();
  }

  function selectArrow(id) {
    selectedArrowId = (selectedArrowId === id) ? null : id;
    if (selectedArrowId && !showArrows) showArrows = true;
    render();
  }

  function isMarkupReadOnly() {
    return Boolean(window.EBIBiblearcDesk && typeof window.EBIBiblearcDesk.isTabReadOnly === 'function' && window.EBIBiblearcDesk.isTabReadOnly('mesa-markup'));
  }

  function updateArrow(id, field, val) {
    if (isMarkupReadOnly()) return;
    if (!Array.isArray(state.arrows)) state.arrows = [];
    const a = state.arrows.find(x => x.id === id);
    if (!a) return;
    a[field] = String(val || '');
    if (field === 'note' || field === 'relId') a.inNotebook = false;
    saveStorage();
    if (field === 'note') {
      const botInp = document.getElementById(`mk-arrow-note-${id}`);
      if (botInp && botInp !== document.activeElement && botInp.value !== a.note) botInp.value = a.note;
      const popInp = document.getElementById(`mk-arrow-pop-note-${id}`);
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

  function resolveTargetLensForNotebook(preferredLensId) {
    if (preferredLensId && preferredLensId !== 'integral' && Object.prototype.hasOwnProperty.call(state.lensNotes, preferredLensId)) {
      return preferredLensId;
    }
    const curLens = state.currentStep >= 1 && state.currentStep <= 7 ? MK.getLensByNum(state.currentStep) : null;
    return curLens ? curLens.id : 'attention';
  }

  function sendArrowToNotebook(id) {
    if (!Array.isArray(state.arrows)) return;
    const a = state.arrows.find(x => x.id === id);
    if (!a) return;
    const targetLid = resolveTargetLensForNotebook(a.lensId);
    const line = formatMkArrowForNotebook(a);
    const current = String(state.lensNotes[targetLid] || '');
    if (current.includes(line)) {
      a.inNotebook = true;
      saveStorage();
      render();
      return;
    }
    pushUndo();
    state.lensNotes[targetLid] = current.trim() ? `${current.trim()}\n${line}` : line;
    a.inNotebook = true;
    saveStorage();
    render();
  }

  function sendAllArrowsToNotebook(preferredLensId) {
    const list = getVisibleArrowsForCurrentStep();
    if (!list.length) return;
    const targetLid = resolveTargetLensForNotebook(preferredLensId);
    const current = String(state.lensNotes[targetLid] || '');
    const toAdd = [];
    list.forEach(a => {
      const line = formatMkArrowForNotebook(a);
      if (!current.includes(line) && !toAdd.includes(line)) {
        toAdd.push(line);
      }
      a.inNotebook = true;
    });
    if (!toAdd.length) {
      lastScanNotice = { tone: 'info', text: 'Todas las flechas visibles ya estaban incluidas en el cuaderno de este Lente.' };
      saveStorage();
      render();
      return;
    }
    pushUndo();
    state.lensNotes[targetLid] = current.trim() ? `${current.trim()}\n${toAdd.join('\n')}` : toAdd.join('\n');
    lastScanNotice = { tone: 'ok', text: `📥 Se insertaron ${toAdd.length} anotación(es) de flechas en el Cuaderno (sin duplicados).` };
    saveStorage();
    render();
  }

  function deleteArrow(id) {
    if (isMarkupReadOnly()) return;
    if (!Array.isArray(state.arrows)) return;
    pushUndo();
    state.arrows = state.arrows.filter(x => x.id !== id);
    if (selectedArrowId === id) selectedArrowId = null;
    saveStorage();
    render();
  }

  function deleteSelectedArrow() {
    if (isMarkupReadOnly() || !selectedArrowId || !showArrows) return false;
    const vis = getVisibleArrowsForCurrentStep();
    const target = vis.find(a => a.id === selectedArrowId);
    if (!target) return false;
    deleteArrow(target.id);
    return true;
  }

  function onWordClick(ev, vIdx, wIdx, verse, cleanW) {
    if (window.EBIBiblearcDesk && typeof window.EBIBiblearcDesk.isTabReadOnly === 'function' && window.EBIBiblearcDesk.isTabReadOnly('mesa-markup')) {
      return;
    }
    ev.stopPropagation();
    const prevSel = state.selectedToken;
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
      const curLens = state.currentStep >= 1 && state.currentStep <= 7 ? MK.getLensByNum(state.currentStep) : null;
      const lensId = curLens ? curLens.id : 'integral';
      let inheritedTagId = (activeTagId && activeTagId !== 'eraser') ? activeTagId : '';
      if (!inheritedTagId && state.marks) {
        const srcArr = state.marks[arrowSource.key] || [];
        const dstArr = state.marks[key] || [];
        const m1 = curLens ? srcArr.find(m => m.lensId === curLens.id) : srcArr[0];
        const m2 = curLens ? dstArr.find(m => m.lensId === curLens.id) : dstArr[0];
        inheritedTagId = (m1 && m1.tagId) || (m2 && m2.tagId) || '';
      }
      const newArrow = {
        id: uid('mka_'),
        lensId,
        tagId: inheritedTagId,
        fromKey: arrowSource.key,
        toKey: key,
        fromWord: arrowSource.word,
        toWord: cleanW,
        fromVerse: arrowSource.verse,
        toVerse: String(verse),
        relId: defaultMkArrowRelForStep(),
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
        const popInp = document.getElementById(`mk-arrow-pop-note-${newArrow.id}`);
        if (popInp) { try { popInp.focus({ preventScroll: true }); } catch (e) { popInp.focus(); } }
      }, 45);
      return;
    }
    selectedArrowId = null;
    if (activeTagId) {
      // Shift+Clic marca toda la frase/cláusula desde la última palabra seleccionada en el mismo versículo
      if (ev.shiftKey && prevSel && prevSel.vIdx === vIdx && prevSel.wIdx !== wIdx) {
        applyRangeWordTag(vIdx, prevSel.wIdx, wIdx, activeTagId);
        return;
      }
      toggleWordTag(vIdx, wIdx, activeTagId, Boolean(ev && ev.altKey));
      return;
    }
    saveStorage();
    render();
  }

  function onWordContextMenu(ev, vIdx, wIdx, verse, rawWord) {
    ev.preventDefault();
    ev.stopPropagation();
    const cleanW = Engine.cleanWord(rawWord);
    state.selectedToken = { vIdx, wIdx, verse, word: cleanW };
    const x = Math.min(window.innerWidth - 270, Math.max(10, ev.clientX));
    const y = Math.min(window.innerHeight - 360, Math.max(10, ev.clientY));
    ctxState = { x, y, vIdx, wIdx, verse, word: cleanW };
    render();
  }

  function addQuestion(prefillText, prefillType, prefillVerse, prefillWord) {
    const qText = prefillText !== undefined
      ? String(prefillText).trim()
      : (document.getElementById('mk-new-q-text')?.value || '').trim();
    if (!qText) return;
    const qType = prefillType || (document.getElementById('mk-new-q-type')?.value || '¿Por qué / Cómo?');
    const verse = prefillVerse || (state.selectedToken ? state.selectedToken.verse : (state.verses[0] ? state.verses[0].verse : '1'));
    const word = prefillWord !== undefined ? prefillWord : (state.selectedToken ? state.selectedToken.word : '');
    pushUndo();
    state.questions.push({ id: uid('q_'), userEdited: true, verse, word, qType, text: qText, answer: '' });
    saveStorage();
    render();
  }

  function updateQuestionField(qId, field, val) {
    const q = state.questions.find(x => x.id === qId);
    if (!q) return;
    if (field === 'text') {
      q.text = String(val || '');
      q.userEdited = true;
    } else if (field === 'qType') {
      q.qType = String(val || '');
      q.userEdited = true;
    } else if (field === 'verse') {
      q.verse = String(val || '');
      q.userEdited = true;
    } else if (field === 'answer') {
      q.answer = String(val || '');
      if (q.spanCoords) {
        const anchorKey = `${q.spanCoords.vIdx}:${q.spanCoords.startW}`;
        if (q.answer.trim()) state.wordNotes[anchorKey] = q.answer.trim();
        else delete state.wordNotes[anchorKey];
      }
    }
    saveStorage();
  }

  function updateQuestionAnswer(qId, ans) {
    updateQuestionField(qId, 'answer', ans);
  }

  function deleteQuestion(qId) {
    const q = state.questions.find(x => x.id === qId);
    pushUndo();
    if (q && q.spanCoords) {
      for (let wi = q.spanCoords.startW; wi <= q.spanCoords.endW; wi++) {
        const k = `${q.spanCoords.vIdx}:${wi}`;
        const kept = (state.marks[k] || []).filter(m => m.lensId !== 'questions');
        if (kept.length) state.marks[k] = kept;
        else delete state.marks[k];
      }
    }
    state.questions = state.questions.filter(x => x.id !== qId);
    saveStorage();
    render();
  }

  function syncWordNoteToRegistries(vIdx, wIdx, verse, word, txt) {
    const key = `${vIdx}:${wIdx}`;
    const cleanTxt = String(txt || '').trim();
    const curLens = (state.currentStep >= 1 && state.currentStep <= 7) ? MK.getLensByNum(state.currentStep) : null;
    const wCleanLow = Engine.cleanWord(word || '').toLowerCase();

    // 1. Sincronizar con Registro Vivo de Preguntas (Lente 2 -> Respuesta tentativa anclada al texto)
    const matchingQs = (state.questions || []).filter(q => {
      if (q.spanCoords && q.spanCoords.vIdx === vIdx && wIdx >= q.spanCoords.startW && wIdx <= q.spanCoords.endW) return true;
      if (String(q.verse || '') === String(verse || '') && wCleanLow && Engine.cleanWord(q.word || '').toLowerCase() === wCleanLow) return true;
      return false;
    });
    matchingQs.forEach(q => {
      q.answer = cleanTxt;
    });

    // 2. Sincronizar con Registro Vivo de Hallazgos (Lentes 1, 3, 4, 5, 6, 7 -> Observación descriptiva)
    const matchingFindings = (state.findings || []).filter(f => {
      const inCoords = f.spanCoords && f.spanCoords.vIdx === vIdx && wIdx >= f.spanCoords.startW && wIdx <= f.spanCoords.endW;
      const inRep = Array.isArray(f.repTokenKeys) && f.repTokenKeys.includes(key);
      if (!inCoords && !inRep) return false;
      if (curLens && curLens.id !== 'questions') return f.lensId === curLens.id;
      return true;
    });
    matchingFindings.forEach(f => {
      f.note = cleanTxt;
    });
  }

  function backfillWordNotesIntoRegistries() {
    Object.entries(state.wordNotes || {}).forEach(([key, val]) => {
      const cleanTxt = String(val || '').trim();
      if (!cleanTxt) return;
      const [vi, wi] = key.split(':').map(Number);
      const vObj = (state.verses || [])[vi];
      if (!vObj) return;
      const rawW = String(vObj.text || '').trim().split(/\s+/)[wi] || '';
      const wCleanLow = Engine.cleanWord(rawW).toLowerCase();

      (state.questions || []).forEach(q => {
        if (q.answer && q.answer.trim()) return;
        const hitCoord = q.spanCoords && q.spanCoords.vIdx === vi && wi >= q.spanCoords.startW && wi <= q.spanCoords.endW;
        const hitWord = String(q.verse || '') === String(vObj.verse || '') && wCleanLow && Engine.cleanWord(q.word || '').toLowerCase() === wCleanLow;
        if (hitCoord || hitWord) q.answer = cleanTxt;
      });
      (state.findings || []).forEach(f => {
        if (f.note && f.note.trim()) return;
        const hitCoord = f.spanCoords && f.spanCoords.vIdx === vi && wi >= f.spanCoords.startW && wi <= f.spanCoords.endW;
        const hitRep = Array.isArray(f.repTokenKeys) && f.repTokenKeys.includes(key);
        if (hitCoord || hitRep) f.note = cleanTxt;
      });
    });
  }

  function openWordNoteModal(vIdx, wIdx, verse, word) {
    const key = `${vIdx}:${wIdx}`;
    let existingTxt = state.wordNotes[key] || '';
    if (!existingTxt) {
      const qHit = (state.questions || []).find(q => q.spanCoords && q.spanCoords.vIdx === vIdx && wIdx >= q.spanCoords.startW && wIdx <= q.spanCoords.endW && q.answer);
      if (qHit) existingTxt = qHit.answer;
      else {
        const curLens = (state.currentStep >= 1 && state.currentStep <= 7) ? MK.getLensByNum(state.currentStep) : null;
        const fHit = (state.findings || []).find(f =>
          (!curLens || f.lensId === curLens.id) &&
          f.note &&
          ((f.spanCoords && f.spanCoords.vIdx === vIdx && wIdx >= f.spanCoords.startW && wIdx <= f.spanCoords.endW) || (Array.isArray(f.repTokenKeys) && f.repTokenKeys.includes(key)))
        );
        if (fHit) existingTxt = fHit.note;
      }
    }
    noteModalState = { vIdx, wIdx, verse, word, text: existingTxt };
    ctxState = null;
    render();
    setTimeout(() => document.getElementById('mk-word-note-inp')?.focus(), 20);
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
      finalTxt = (document.getElementById('mk-word-note-inp')?.value || '').trim();
      if (finalTxt) state.wordNotes[key] = finalTxt;
      else delete state.wordNotes[key];
    }
    syncWordNoteToRegistries(vIdx, wIdx, verse, word, finalTxt);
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
    const wLow = Engine.cleanWord(wordHint || '').toLowerCase();
    if (!wLow || !Array.isArray(state.verses)) return null;
    for (let vi = 0; vi < state.verses.length; vi++) {
      const v = state.verses[vi];
      if (verseHint && String(v.verse) !== String(verseHint)) continue;
      const words = String(v.text || '').trim().split(/\s+/).filter(Boolean);
      for (let wi = 0; wi < words.length; wi++) {
        if (Engine.cleanWord(words[wi]).toLowerCase() === wLow) {
          return { studioId: 'markup', vIdx: vi, wIdx: wi, verse: String(v.verse), word: Engine.cleanWord(words[wi]), key: `${vi}:${wi}` };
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
    syncWordNoteToRegistries(vIdx, wIdx, verse, word, next);
    saveStorage();
    render();
  }

  function appendLineToNotebook(line) {
    const cleanLine = String(line || '').trim();
    if (!cleanLine) return;
    const targetLid = resolveTargetLensForNotebook();
    const cur = String(state.lensNotes[targetLid] || '').trim();
    if (cur.includes(cleanLine)) return;
    pushUndo();
    state.lensNotes[targetLid] = cur ? `${cur}
${cleanLine}` : cleanLine;
    saveStorage();
    render();
  }

  // ==========================================================================
  // REVISOR OFFLINE + TUTOR IA + DEMO COMPLETA IA
  // ==========================================================================
  function runOfflineReview(silentToast) {
    const res = Engine.reviewCurrentLens(state.currentStep, state);
    const items = Array.isArray(res.items) ? res.items.slice() : [];
    const curLens = state.currentStep >= 1 && state.currentStep <= 7 ? MK.getLensByNum(state.currentStep) : null;
    const scan = getCachedOfflineScan();
    reviewWarnKeys = {};

    const objectiveTags = new Set([
      'att_repeat', 'att_contrast', 'cmd_imp', 'cmd_anchor', 'cmd_aim',
      'tr_time', 'tr_place', 'tr_speaker', 'tr_subject', 'tr_rhetorical'
    ]);
    let hitsOk = 0, hitsMissing = 0, flagged = 0;
    const activeFilterTag = getActiveBrushFilterTag(curLens);
    const checkLensIds = curLens ? [curLens.id] : MK.LENSES.map(l => l.id);

    const scanKeySetByLens = {};
    const scanKeySetByTag = {};
    checkLensIds.forEach(lid => {
      const list = scan.hits[lid] || [];
      scanKeySetByLens[lid] = new Set(list.map(h => `${h.vIdx}:${h.wIdx}`));
      list.forEach(h => {
        if (!scanKeySetByTag[h.tagId]) scanKeySetByTag[h.tagId] = new Set();
        scanKeySetByTag[h.tagId].add(`${h.vIdx}:${h.wIdx}`);
      });
    });

    Object.entries(state.marks || {}).forEach(([key, arr]) => {
      if (!Array.isArray(arr)) return;
      const [vi, wi] = key.split(':').map(Number);
      const rawW = (state.verses[vi]?.text || '').trim().split(/\s+/)[wi] || '';
      const vNum = state.verses[vi]?.verse || '?';
      arr.forEach(m => {
        if (!checkLensIds.includes(m.lensId)) return;
        if (activeFilterTag && m.tagId !== activeFilterTag) return;
        const inTag = scanKeySetByTag[m.tagId] && scanKeySetByTag[m.tagId].has(key);
        const inLens = scanKeySetByLens[m.lensId] && scanKeySetByLens[m.lensId].has(key);
        if (inTag || inLens) {
          hitsOk++;
        } else if (objectiveTags.has(m.tagId)) {
          flagged++;
          const msg = `v.${vNum} «${rawW}»: marcada como ${m.label}, pero no coincide con los marcadores típicos offline. Si por contexto estás seguro, puedes dejarla y avanzar.`;
          reviewWarnKeys[key] = msg;
          if (flagged <= 6) items.push({ level: 'warn', message: msg });
        }
      });
    });

    checkLensIds.forEach(lid => {
      (scan.hits[lid] || []).forEach(h => {
        if (activeFilterTag && h.tagId !== activeFilterTag) return;
        const key = `${h.vIdx}:${h.wIdx}`;
        const arr = state.marks[key] || [];
        const has = activeFilterTag ? arr.some(m => m.tagId === activeFilterTag) : arr.some(m => m.lensId === lid);
        if (!has) hitsMissing++;
      });
    });

    if (hitsOk > 0 || hitsMissing > 0 || flagged > 0) {
      const scopeName = activeFilterTag ? (MK.getTagMeta(activeFilterTag)?.label || activeFilterTag) : (curLens ? curLens.shortTitle : '7 Lentes');
      items.unshift({
        level: flagged > 0 ? 'warn' : 'ok',
        message: `Cruce offline (${scopeName}): ✅ ${hitsOk} coincidencia(s) · ⚠️ ${flagged} para verificar · 🧩 ${hitsMissing} sugerencia(s) sin marcar.`
      });
    }

    state.feedback = {
      source: 'offline',
      ok: flagged === 0 && res.ok,
      summary: items[0] ? items[0].message : res.summary,
      items
    };
    state.rightTab = 'tutor';
    if (!silentToast && flagged > 0) {
      lastScanNotice = {
        tone: 'warn',
        text: `⚠️ Revisión lista: ${hitsOk} coincidencia(s), ${flagged} marca(s) resaltada(s) para verificar y ${hitsMissing} sugerencia(s) faltante(s). Puedes ajustarlas o continuar libremente.`
      };
    }
    saveStorage();
    render();
    return { hitsOk, hitsMissing, flagged };
  }

  function completeCurrentBrushOffline() {
    if (!state.verses || !state.verses.length) {
      lastScanNotice = { tone: 'warn', text: 'Carga primero un pasaje bíblico.' };
      render();
      return 0;
    }
    const curLens = state.currentStep >= 1 && state.currentStep <= 7 ? MK.getLensByNum(state.currentStep) : null;
    const targetTag = (curLens && activeTagId && activeTagId !== 'eraser') ? activeTagId : null;
    const scan = getCachedOfflineScan();
    const targetLensIds = curLens ? [curLens.id] : MK.LENSES.map(l => l.id);

    pushUndo();
    let added = 0;
    targetLensIds.forEach(lid => {
      (scan.hits[lid] || []).forEach(h => {
        if (targetTag && h.tagId !== targetTag) return;
        const key = `${h.vIdx}:${h.wIdx}`;
        const meta = MK.getTagMeta(h.tagId);
        if (!meta) return;
        const arr = Array.isArray(state.marks[key]) ? state.marks[key].slice() : [];
        if (!arr.some(m => m.lensId === lid)) {
          arr.push(makeMarkEntry(meta));
          state.marks[key] = arr;
          added++;
        }
      });
    });

    if (added > 0 && typeof syncFindingsFromMarks === 'function') {
      try { syncFindingsFromMarks(); } catch (e) {}
    }

    const rev = runOfflineReview(true);
    const scopeName = targetTag ? (MK.getTagMeta(targetTag)?.label || 'pincel') : (curLens ? curLens.shortTitle : '7 Lentes');
    lastScanNotice = {
      tone: rev.flagged > 0 ? 'warn' : (added > 0 ? 'ok' : 'info'),
      text: `🧩 Completado (${scopeName}): se añadieron ${added} marca(s) faltante(s) respetando tus marcas actuales.${rev.flagged > 0 ? ` Se resaltaron ${rev.flagged} marca(s) para revisión manual.` : ''} (Puedes continuar sin restricciones o deshacer con ↶).`
    };
    saveStorage();
    render();
    return added;
  }

  function clearReviewHighlights() {
    reviewWarnKeys = {};
    lastScanNotice = null;
    render();
  }

  async function askAiCoach(kind) {
    const g = getGlobalAiSettings();
    if (!g.ready) {
      alert('Configura tu API Key en «⚙️ Configuración Global → IA y APIs» para usar el Co-piloto o Demo IA.');
      return;
    }
    aiBusy = true;
    state.rightTab = 'tutor';
    render();
    try {
      const lens = MK.getLensByNum(state.currentStep);
      const lensTitle = lens ? lens.name : 'Vista Integral (Los 7 Lentes)';
      const summaryMarks = Object.entries(state.marks).map(([k, arr]) => {
        const [vi, wi] = k.split(':').map(Number);
        const w = (state.verses[vi]?.text || '').split(/\s+/)[wi] || '';
        return `v.${state.verses[vi]?.verse || '?'} «${w}»: ${arr.map(m => m.label).join(', ')}`;
      }).slice(0, 40).join('\n');
      const summaryFindings = (state.findings || [])
        .filter(f => !lens || f.lensId === lens.id)
        .map(f => `- [v.${f.verse} · ${f.category || f.tagId}] ${f.text}${f.pairText ? ` ↔ ${f.pairText}` : ''}${f.note ? ` (${f.note})` : ''}`)
        .join('\n');

      const prompt = [
        Engine.buildMasterSystemPrompt(),
        `\nPasaje: ${state.passageRef}\n${state.rawText}`,
        `\nLente activo: ${lensTitle}`,
        `\nMarcas del estudiante:\n${summaryMarks || '(ninguna aún)'}`,
        `\nHallazgos clasificados del estudiante:\n${summaryFindings || '(ninguno aún)'}`,
        state.coreIssue ? `\nAsunto Central (Core Issue): ${state.coreIssue}` : '',
        `\nPreguntas del estudiante:\n${state.questions.map(q => `- [v.${q.verse}] ${q.text}`).join('\n') || '(ninguna aún)'}`,
        `\nNotas del estudiante en este lente: ${lens ? (state.lensNotes[lens.id] || '(vacío)') : JSON.stringify(state.lensNotes)}`,
        kind === 'hint'
          ? '\nDa 3 pistas socráticas concretas (sin darlo todo resuelto) para ayudar al estudiante a observar mejor este Lente en el texto.'
          : '\nEvalúa el trabajo del estudiante en este Lente: 1) Qué observó bien, 2) Qué detalles textuales clave le faltan por notar, 3) Una pregunta profunda de seguimiento.'
      ].join('\n');

      const reply = await callAi(prompt);
      state.feedback = {
        source: 'ai',
        ok: true,
        summary: reply.trim(),
        items: []
      };
    } catch (err) {
      state.feedback = { source: 'ai', ok: false, summary: 'Error IA: ' + err.message, items: [] };
    } finally {
      aiBusy = false;
      saveStorage();
      render();
    }
  }

  async function runFullAiAutopilot() {
    const g = getGlobalAiSettings();
    if (!g.ready) {
      alert('Configura tu API Key en «⚙️ Configuración Global → IA y APIs» para ejecutar la Demostración Completa con IA.');
      return;
    }
    aiBusy = true;
    state.rightTab = 'tutor';
    render();
    try {
      // Pre-marcar primero con el motor offline exacto + enriquecer cuadernos de los 7 Lentes con IA
      applyOfflineAutoScan('all', true);
      const prompt = [
        Engine.buildMasterSystemPrompt(),
        `\nPasaje: ${state.passageRef}\n${state.rawText}`,
        '\nDevuelve ÚNICAMENTE un objeto JSON válido (sin markdown ni texto extra) con esta estructura exacta:',
        '{"coreIssue":"Una oración concisa que unifique todo el pasaje...","attention":"Síntesis de captadores de atención...","topics":"Desarrollo de los temas secundarios y centrales...","commands":"Mandatos, Anclas, Fines, Medios y Manera...","context":"Contexto literario, género e histórico...","transitions":"Estructura y giros clave...","theology":"Verdades sobre Dios, Cristo, el evangelio y respuesta...","questions":[{"verse":"1","qType":"¿Por qué / Cómo?","text":"Pregunta concreta anclada al texto"}]}'
      ].join('\n');
      const raw = await callAi(prompt, true);
      const m = raw.match(/\{[\s\S]*\}/);
      if (m) {
        const data = JSON.parse(m[0]);
        if (data.coreIssue) state.coreIssue = String(data.coreIssue);
        ['attention', 'topics', 'commands', 'context', 'transitions', 'theology'].forEach(k => {
          if (data[k]) state.lensNotes[k] = String(data[k]);
        });
        if (Array.isArray(data.questions) && data.questions.length) {
          state.questions = data.questions.map(q => ({
            id: uid('q_'),
            verse: String(q.verse || (state.verses[0]?.verse || '1')),
            word: '',
            qType: q.qType || 'Observación IA',
            text: String(q.text || ''),
            answer: ''
          })).filter(q => q.text);
        }
        state.currentStep = 8;
        state.feedback = { source: 'ai', ok: true, summary: '¡Demostración completa de los 7 Lentes generada! Explora cada Lente o enciende/apaga los interruptores en Vista Integral.', items: [] };
      }
    } catch (err) {
      state.feedback = { source: 'ai', ok: false, summary: 'No se pudo completar la demo IA: ' + err.message, items: [] };
    } finally {
      aiBusy = false;
      saveStorage();
      render();
    }
  }

  async function sendTutorQuestion() {
    const inp = document.getElementById('mk-tutor-q');
    const q = (inp ? inp.value : '').trim();
    if (!q) return;
    state.tutorChat.push({ role: 'user', text: q });
    if (inp) inp.value = '';
    const g = getGlobalAiSettings();
    if (!g.ready) {
      const scan = getCachedOfflineScan();
      state.tutorChat.push({
        role: 'bot',
        text: `Modo Offline: En ${state.passageRef} detecto ${scan.repeated.length} palabra(s) repetida(s) (${scan.repeated.slice(0, 3).map(r => r.word).join(', ') || 'ninguna'}), ${scan.hits.transitions.length} transiciones y ${scan.hits.commands.length} elementos de Mandatos+. Para conversación libre, añade tu API Key en Configuración Global.`
      });
      saveStorage();
      render();
      return;
    }
    aiBusy = true;
    render();
    try {
      const reply = await callAi(`${Engine.buildMasterSystemPrompt()}\nPasaje: ${state.passageRef}\n${state.rawText}\nPregunta del estudiante: ${q}\nResponde conciso, anclado al texto y pedagógico.`);
      state.tutorChat.push({ role: 'bot', text: reply.trim() });
    } catch (err) {
      state.tutorChat.push({ role: 'bot', text: 'Error IA: ' + err.message });
    } finally {
      aiBusy = false;
      saveStorage();
      render();
    }
  }

  // ==========================================================================
  // PUENTES: STRONG, INTERLINEAL, GRAMÁTICA, BIBLIAS PARALELAS, FRASEO E IA
  // ==========================================================================
  function openConcordanceInLexicon(word, verse) {
    ctxState = null;
    const clean = Engine.cleanWord(word);
    state.rightTab = 'lexicon';
    saveStorage();
    render();
    if (window.EBIConcordance) {
      const bm = state.bibleMeta || {};
      window.EBIConcordance.lookupInStudio('markup', {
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
    const clean = Engine.cleanWord(word);
    if (!clean) { render(); return; }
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
      alert('Carga primero el pasaje desde tus 9 Biblias locales para conocer el libro y capítulo del interlineal.');
      render();
      return;
    }
    const url = `https://logosklogos.com/interlinears/${state.bibleMeta.testament || 'NT'}/${state.bibleMeta.abbrev}/${state.bibleMeta.chapter || 1}`;
    if (typeof window.openURL === 'function') window.openURL(url);
    else window.open(url, '_blank', 'noopener');
    render();
  }

  function analyzeWordInGrammarTab(word) {
    ctxState = null;
    render();
    if (typeof window.openGrammarSearchWithQuery === 'function') {
      window.openGrammarSearchWithQuery(word);
    }
  }

  async function loadParallelVersions(verseNum) {
    const bm = state.bibleMeta;
    if (!bm || !bm.bookName || !window.ExegesisBibleStore) return;
    const key = `${bm.bookName}:${bm.chapter}:${verseNum}`;
    if (bibleCompareCache.key === key && (bibleCompareCache.rows.length || bibleCompareCache.loading)) return;
    bibleCompareCache = { key, rows: [], loading: true };
    const vers = ['LBLA', 'RVR1960', 'NBLA', 'NVI', 'NTV'];
    const out = [];
    for (const v of vers) {
      try {
        const res = await window.ExegesisBibleStore.getVersesForPassage(v, bm.bookName, bm.chapter, Number(verseNum), Number(verseNum));
        if (res && res[0] && res[0].text) {
          out.push({ ver: v, text: String(res[0].text).replace(/<[^>]*>/g, '').trim() });
        }
      } catch (e) {}
    }
    bibleCompareCache = { key, rows: out, loading: false };
    render();
  }

  function sendToPhrasingStudio() {
    if (window.PhrasingStudio && typeof window.PhrasingStudio.loadExternalPassage === 'function') {
      window.PhrasingStudio.loadExternalPassage({
        ref: state.passageRef,
        rawText: state.rawText,
        bibleMeta: state.bibleMeta
      });
    }
    if (typeof window.goToShortcut === 'function') {
      window.goToShortcut('mesaInteractiva', 'mesa-herramientas');
    }
  }

  function sendToMainAiAssistant() {
    const summary = buildPlainTextReport();
    const aiInp = document.getElementById('aiInput');
    if (aiInp) {
      aiInp.value = `${summary}\nPor favor revisa exhaustivamente mis observaciones de Markup (Los 7 Lentes — Etapa 1) y ayúdame a verificar o profundizar en el pasaje.`;
      aiInp.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (typeof window.goToShortcut === 'function') {
      window.goToShortcut('mesaInteractiva', 'mesa-ai');
    }
    if (aiInp) aiInp.focus();
  }

  function jumpToCourseStep(lessonId, stepNum) {
    returnToStudioFlag = true;
    if (typeof window.goToShortcut === 'function') {
      window.goToShortcut('pasoMarkup', 'paso1-explicacion-markup');
    }
    if (window.MarkupCourseViewer && typeof window.MarkupCourseViewer.openStepByNum === 'function') {
      setTimeout(() => window.MarkupCourseViewer.openStepByNum(lessonId, stepNum), 80);
    }
  }

  // ==========================================================================
  // GUARDADO Y EXPORTACIÓN (PNG, PDF, TEXTO, JSON)
  // ==========================================================================
  function getSavedList() {
    try { return JSON.parse(localStorage.getItem(SAVED_KEY) || '[]') || []; } catch (e) { return []; }
  }
  function saveCurrentToList() {
    const list = getSavedList();
    const entry = {
      id: uid('mkst_'),
      passageRef: state.passageRef,
      date: new Date().toLocaleDateString('es-ES'),
      data: JSON.parse(JSON.stringify(state))
    };
    list.unshift(entry);
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(list.slice(0, 30))); } catch (e) {}
    alert(`Estudio de Markup «${state.passageRef}» guardado en tu biblioteca local.`);
    render();
  }
  function loadSavedStudy(id) {
    const found = getSavedList().find(x => x.id === id);
    if (!found || !found.data) return;
    state = Object.assign(state, { mergeGroups: [], arrows: [] }, found.data, { savedModalOpen: false });
    if (!Array.isArray(state.findings)) state.findings = [];
    if (!Array.isArray(state.mergeGroups)) state.mergeGroups = [];
    if (!Array.isArray(state.arrows)) state.arrows = [];
    if (typeof state.coreIssue !== 'string') state.coreIssue = '';
    pairingSourceId = null;
    mergingSourceId = null;
    reviewWarnKeys = {};
    upgradeLegacyMarkColors();
    syncFindingsFromMarks();
    warmOriginalMatcher();
    saveStorage();
    render();
  }
  function deleteSavedStudy(id) {
    const list = getSavedList().filter(x => x.id !== id);
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(list)); } catch (e) {}
    render();
  }

  function formatFindingLine(f) {
    const tm = MK.getTagMeta(f.tagId);
    const sym = f.tagId === 'att_simile' ? ' ≈ ' : (f.tagId === 'att_contrast' ? ' ↔ ' : ' → ');
    const main = f.pairText ? `«${f.text}»${sym}«${f.pairText}»` : `«${f.text}»`;
    const cat = f.category ? `[${f.category}] ` : (tm ? `[${tm.label}] ` : '');
    const nt = f.note ? ` — ${f.note}` : '';
    return `[v.${f.verse || '?'}] ${cat}${main}${nt}`;
  }

  function buildPlainTextReport() {
    const out = [`=== ${state.passageRef} — MARKUP (LOS 7 LENTES) ===`, ''];
    state.verses.forEach(v => {
      out.push(`v.${v.verse} ${v.text}`);
    });
    out.push('');
    if (state.coreIssue && state.coreIssue.trim()) {
      out.push(`🎯 ASUNTO CENTRAL (CORE ISSUE): ${state.coreIssue.trim()}`);
      out.push('');
    }
    MK.LENSES.forEach(l => {
      const lFindings = (state.findings || []).filter(f => f.lensId === l.id && (f.text || f.note));
      const note = (state.lensNotes[l.id] || '').trim();
      const hasQs = l.id === 'questions' && state.questions.length > 0;
      if (lFindings.length || note || hasQs || (l.id === 'topics' && state.coreIssue)) {
        out.push(`${l.icon} ${l.name}`);
        if (l.id === 'topics' && state.coreIssue) {
          out.push(`  Asunto Central: ${state.coreIssue}`);
        }
        if (l.id === 'context') {
          if (state.contextBefore && state.contextBefore.trim()) out.push(`  ⬅ Contexto Precedente: ${state.contextBefore.trim()}`);
          if (state.contextAfter && state.contextAfter.trim()) out.push(`  ➡ Contexto Posterior: ${state.contextAfter.trim()}`);
        }
        lFindings.forEach(f => {
          out.push('  • ' + formatFindingLine(f));
        });
        if (hasQs) {
          state.questions.forEach((q, idx) => out.push(`  P${idx + 1} [v.${q.verse} · ${q.qType}]: ${q.text}${q.answer ? ' → ' + q.answer : ''}`));
        }
        if (note) out.push('  Cuaderno: ' + note);
        out.push('');
      }
    });
    if (window.EBIVerseNotes && typeof window.EBIVerseNotes.listNotesForPassage === 'function') {
      const bm = state.bibleMeta || {};
      const vns = window.EBIVerseNotes.listNotesForPassage(bm.bookName, bm.chapter, state.passageRef);
      if (vns.length) {
        out.push('📖 ANOTACIONES POR VERSÍCULO (COMPARTIDAS):');
        vns.forEach(vn => out.push(`  • [${vn.ref}]: ${vn.note}`));
        out.push('');
      }
    }
    if (Array.isArray(state.arrows) && state.arrows.length) {
      out.push('🔗 CONEXIONES Y FLECHAS:');
      state.arrows.forEach(a => {
        const rel = getMkArrowRelMeta(a.relId);
        out.push(`  • [v.${a.fromVerse} «${a.fromWord}» ⟶ v.${a.toVerse} «${a.toWord}» · ${rel.label}]${a.note ? ': ' + a.note : ''}`);
      });
      out.push('');
    }
    return out.join('\n');
  }

  function copyPlainReport() {
    navigator.clipboard.writeText(buildPlainTextReport()).then(
      () => alert('¡Reporte de Markup (7 Lentes) copiado al portapapeles!'),
      () => alert('No se pudo copiar automáticamente; usa Exportar JSON.')
    );
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `markup_${(state.passageRef || 'estudio').replace(/[^a-z0-9]+/gi, '_').toLowerCase()}.json`;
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
          state = Object.assign(state, { mergeGroups: [], arrows: [] }, d);
          if (!Array.isArray(state.findings)) state.findings = [];
          if (!Array.isArray(state.mergeGroups)) state.mergeGroups = [];
          if (!Array.isArray(state.arrows)) state.arrows = [];
          if (typeof state.coreIssue !== 'string') state.coreIssue = '';
          pairingSourceId = null;
          mergingSourceId = null;
          reviewWarnKeys = {};
          upgradeLegacyMarkColors();
          syncFindingsFromMarks();
          warmOriginalMatcher();
          saveStorage();
          render();
        }
      } catch (e) { alert('Archivo JSON de Markup no válido.'); }
    };
    reader.readAsText(file);
  }

  async function exportDocument(format) {
    if (exportBusy) return;
    if (typeof window.html2canvas !== 'function') {
      alert('html2canvas no está cargado. Usa Copiar texto o JSON.');
      return;
    }
    exportBusy = true;
    render();
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-9999px;top:0;width:960px;background:#ffffff;color:#0f172a;padding:28px 34px;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;';
    const versesHtml = state.verses.map((v, vIdx) => {
      const words = String(v.text || '').trim().split(/\s+/).filter(Boolean);
      const wHtml = words.map((w, wIdx) => {
        const arr = state.marks[`${vIdx}:${wIdx}`] || [];
        const primary = arr[0];
        let sty = '';
        if (primary) {
          const bStyle = primary.strokeStyle === 'dashed' ? 'dashed' : (primary.strokeStyle === 'double' ? 'double' : 'solid');
          const bWidth = primary.strokeStyle === 'double' ? '3.5px' : '2.5px';
          const boxCss = primary.strokeStyle === 'box' ? `border:1.5px solid ${primary.color};` : `border-bottom:${bWidth} ${bStyle} ${primary.color};`;
          sty = `background:${primary.color}22;${boxCss}padding:1px 4px;border-radius:4px;font-weight:700;`;
        }
        return `<span style="${sty}">${esc(w)}</span>`;
      }).join(' ');
      return `<div style="margin-bottom:10px;font-size:15px;line-height:1.95;"><strong style="color:#1e3c72;margin-right:6px;">${esc(v.verse)}</strong>${wHtml}</div>`;
    }).join('');

    const lensesHtml = MK.LENSES.map(l => {
      const n = (state.lensNotes[l.id] || '').trim();
      const qs = l.id === 'questions' ? state.questions : [];
      const fds = (state.findings || []).filter(f => f.lensId === l.id && (f.text || f.note));
      const core = l.id === 'topics' ? (state.coreIssue || '').trim() : '';
      const ctxPre = l.id === 'context' ? (state.contextBefore || '').trim() : '';
      const ctxPost = l.id === 'context' ? (state.contextAfter || '').trim() : '';
      if (!n && !qs.length && !fds.length && !core && !ctxPre && !ctxPost) return '';
      return `
        <div style="margin-top:10px;padding:10px 12px;border-left:4px solid ${l.color};background:#f8fafc;border-radius:6px;">
          <strong style="color:${l.color};">${l.icon} ${esc(l.name)}</strong>
          ${core ? `<div style="margin-top:5px;font-size:13px;font-weight:700;color:#065f46;">🎯 Asunto Central: ${esc(core)}</div>` : ''}
          ${ctxPre ? `<div style="margin-top:5px;font-size:13px;"><strong>⬅ Contexto Precedente:</strong> ${esc(ctxPre)}</div>` : ''}
          ${ctxPost ? `<div style="margin-top:4px;font-size:13px;"><strong>➡ Contexto Posterior:</strong> ${esc(ctxPost)}</div>` : ''}
          ${fds.length ? `<ul style="margin:6px 0 0;padding-left:18px;font-size:13px;">${fds.map(f => `<li>${esc(formatFindingLine(f))}</li>`).join('')}</ul>` : ''}
          ${qs.length ? `<ul style="margin:6px 0 0;padding-left:18px;font-size:13px;">${qs.map(q => `<li><strong>[v.${esc(q.verse)} · ${esc(q.qType)}]</strong> ${esc(q.text)}${q.answer ? ` <em>→ ${esc(q.answer)}</em>` : ''}</li>`).join('')}</ul>` : ''}
          ${n ? `<div style="margin-top:5px;font-size:13px;white-space:pre-line;">${esc(n)}</div>` : ''}
        </div>
      `;
    }).join('');

    host.innerHTML = `
      <div style="border-bottom:2px solid #1e3c72;padding-bottom:10px;margin-bottom:16px;">
        <div style="font-size:11px;font-weight:800;text-transform:uppercase;color:#b45309;">Estudio Bíblico Inductivo · Paso 1: Markup (Los 7 Lentes)</div>
        <h2 style="margin:4px 0 0;color:#1e3c72;">🔭 ${esc(state.passageRef)}</h2>
      </div>
      <div style="padding:14px 16px;border:1px solid #cbd5e1;border-radius:10px;margin-bottom:16px;">${versesHtml}</div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
        ${MK.LENSES.map(l => `<span style="font-size:11px;font-weight:700;padding:2px 8px;border-radius:99px;border:1px solid ${l.color};color:${l.color};">${l.icon} ${esc(l.shortTitle)}</span>`).join('')}
      </div>
      ${lensesHtml}
    `;
    document.body.appendChild(host);
    try {
      const canvas = await window.html2canvas(host, { scale: 2, backgroundColor: '#ffffff' });
      const fname = `markup_${(state.passageRef || 'estudio').replace(/[^a-z0-9]+/gi, '_').toLowerCase()}`;
      if (format === 'png') {
        const a = document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = fname + '.png';
        a.click();
      } else if (window.jspdf && window.jspdf.jsPDF) {
        const orient = format === 'pdf-landscape' ? 'l' : 'p';
        const pdf = new window.jspdf.jsPDF({ orientation: orient, unit: 'mm', format: 'a4' });
        const pw = pdf.internal.pageSize.getWidth() - 16;
        const ph = pdf.internal.pageSize.getHeight() - 16;
        const imgW = pw;
        const imgH = (canvas.height * imgW) / canvas.width;
        const dataUrl = canvas.toDataURL('image/png');
        let leftH = imgH, posY = 8;
        pdf.addImage(dataUrl, 'PNG', 8, posY, imgW, imgH);
        leftH -= ph;
        while (leftH > 0) {
          posY = leftH - imgH + 8;
          pdf.addPage();
          pdf.addImage(dataUrl, 'PNG', 8, posY, imgW, imgH);
          leftH -= ph;
        }
        pdf.save(fname + '.pdf');
      } else {
        alert('jsPDF no disponible; descarga en PNG.');
      }
    } catch (err) {
      alert('Error al exportar: ' + err.message);
    } finally {
      host.remove();
      exportBusy = false;
      render();
    }
  }

  // ==========================================================================
  // RENDERIZADO EJECUTIVO DE MARKUP STUDIO (MODO CLARO & OSCURO)
  // ==========================================================================
  function getStepDone(n) {
    if (n === 0) return state.verses.length > 0;
    const lens = MK.getLensByNum(n);
    if (!lens) return false;
    if (lens.id === 'questions') return state.questions.length > 0;
    const hasMark = Object.values(state.marks).some(arr => (arr || []).some(m => m.lensId === lens.id));
    const hasFinding = (state.findings || []).some(f => f.lensId === lens.id && (f.text || f.note));
    const hasNote = !!(state.lensNotes[lens.id] && state.lensNotes[lens.id].trim().length >= 8);
    const hasCore = lens.id === 'topics' && !!(state.coreIssue && state.coreIssue.trim().length >= 8);
    const hasCtxAdj = lens.id === 'context' && !!((state.contextBefore && state.contextBefore.trim().length >= 8) || (state.contextAfter && state.contextAfter.trim().length >= 8));
    return hasMark || hasFinding || hasNote || hasCore || hasCtxAdj;
  }

  function strokeBadgeGlyph(strokeStyle) {
    if (strokeStyle === 'arrow-left') return '⬅T';
    if (strokeStyle === 'arrow-right') return 'T➡';
    if (strokeStyle === 'arrow-both') return '⬅T➡';
    if (strokeStyle === 'pill') return 'Ⓣ';
    if (strokeStyle === 'bar') return '▃';
    if (strokeStyle === 'double') return '═';
    if (strokeStyle === 'dashed') return '╌';
    if (strokeStyle === 'wavy') return '〰';
    if (strokeStyle === 'box') return '▢';
    return '─';
  }

  function renderLensRibbon() {
    if (state.currentStep === 0) {
      return `
        <div class="st-ribbon mk-ribbon">
          <div class="st-ribbon-group">
            <span class="st-ribbon-label">🔭 Markup (7 Lentes)</span>
            <span style="font-size:0.76rem;opacity:0.82;">${state.verses.length ? `${state.verses.length} versículo(s) cargado(s)` : 'Carga un pasaje arriba en 📖 PASAJE o abajo en Paso 0'}</span>
          </div>
          <div class="st-ribbon-auto-group">
            <button type="button" class="st-brush-pill st-auto-color" onclick="if(!MarkupStudio.getState().rawText){alert('Carga un pasaje bíblico primero.');return;} MarkupStudio.applyOfflineAutoScan('all', false); MarkupStudio.goToStep(8);" title="Detectar y pre-marcar los 7 Lentes automáticamente 100% offline">🪄 Auto-escanear 7 Lentes</button>
          </div>
        </div>
      `;
    }
    if (state.currentStep === 8) {
      const quickTags = [
        { id: 'att_rep', icon: '🔁', label: 'Repetición', color: '#f59e0b' },
        { id: 'att_contrast', icon: '↔', label: 'Contraste', color: '#f43f5e' },
        { id: 'att_simile', icon: '≈', label: 'Símil', color: '#06b6d4' },
        { id: 'att_emph', icon: '✨', label: 'Énfasis', color: '#a855f7' },
        { id: 'q_def', icon: '❓', label: 'Pregunta', color: '#0284c7' },
        { id: 'top_core', icon: '🎯', label: 'Tema', color: '#059669' },
        { id: 'cmd_imp', icon: '📣', label: 'Mandato', color: '#dc2626' },
        { id: 'cmd_anchor', icon: '⚓', label: 'Ancla', color: '#d97706' },
        { id: 'ctx_before', icon: '⬅', label: 'Contexto', color: '#4f46e5' },
        { id: 'tr_shift', icon: '🔀', label: 'Transición', color: '#ea580c' },
        { id: 'theo_god', icon: '👑', label: 'Dios', color: '#ca8a04' },
        { id: 'theo_christ', icon: '✝️', label: 'Cristo', color: '#ef4444' },
        { id: 'theo_gospel', icon: '🩸', label: 'Soteriología', color: '#16a34a' }
      ];
      return `
        <div class="st-ribbon mk-ribbon" style="flex-direction:column;align-items:stretch;gap:7px;">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;">
            <div class="st-ribbon-group">
              <span class="st-ribbon-label">Ver Lentes</span>
              ${MK.LENSES.map(l => {
                const on = !!state.activeLensToggles[l.id];
                return `
                  <label class="st-switch ${on ? 'on' : ''}" style="${on ? `border-color:${l.color};` : ''}" title="Mostrar u ocultar ${esc(l.name)}">
                    <input type="checkbox" ${on ? 'checked' : ''} onchange="MarkupStudio.toggleIntegralLens('${l.id}', this.checked)" />
                    <span class="st-brush-dot" style="background:${l.color};"></span> ${l.icon} ${esc(l.shortTitle.replace(/^\d+\.\s*/, ''))}
                  </label>
                `;
              }).join('')}
            </div>
            <div class="st-ribbon-auto-group">
              <button type="button" class="st-brush-pill st-auto-color" onclick="MarkupStudio.applyOfflineAutoScan('all', false)" title="Detectar y pre-marcar los 7 Lentes automáticamente 100% offline">${window.EBIIcons ? EBIIcons.svg('wand', 13) : ''} Auto-escanear 7 Lentes</button>
              <button type="button" class="st-brush-pill" onclick="MarkupStudio.clearMarksForLens('all')" title="Limpiar todas las marcas">${window.EBIIcons ? EBIIcons.svg('trash', 13) : ''}</button>
            </div>
          </div>
          <div class="st-ribbon-group" style="padding-top:6px;border-top:1px dashed var(--fs-border);">
            <span class="st-ribbon-label">Pincel Rápido</span>
            ${quickTags.map(qt => {
              const isAct = activeTagId === qt.id;
              return `<button type="button" class="st-brush-pill ${isAct ? 'active' : ''}"
                style="${isAct ? `background:${qt.color};color:#fff;border-color:${qt.color};` : `border-color:${qt.color}66;`}"
                onclick="MarkupStudio.selectBrush('${qt.id}')">
                <span class="st-brush-dot" style="background:${qt.color};"></span>${qt.icon} ${esc(qt.label)}
              </button>`;
            }).join('')}
            <button type="button" class="st-brush-pill ${activeTagId === 'eraser' ? 'active eraser' : ''}" onclick="MarkupStudio.selectBrush('eraser')" title="Borrador">🧹</button>
            <button type="button" class="st-brush-pill ${arrowMode ? 'active mp-arrow-btn-on' : ''}" onclick="MarkupStudio.toggleArrowMode()" title="Conectar dos palabras con una flecha curva">↗ Flecha${getVisibleArrowsForCurrentStep().length ? ` (${getVisibleArrowsForCurrentStep().length})` : ''}</button>
            ${getVisibleArrowsForCurrentStep().length ? `<button type="button" class="st-brush-pill ${showArrows ? '' : 'eraser'}" onclick="MarkupStudio.toggleShowArrows()" title="Mostrar u ocultar las flechas sobre el pasaje">${showArrows ? '👁️ Flechas' : '🙈 Flechas'}</button>` : ''}
            ${(activeTagId || arrowMode) ? `<button type="button" class="st-brush-pill" onclick="MarkupStudio.selectBrush(null)" title="Soltar pincel/flecha">✋</button>` : ''}
          </div>
        </div>
      `;
    }

    const lens = MK.getLensByNum(state.currentStep);
    if (!lens) return '';
    const filterTagId = getActiveBrushFilterTag(lens);
    const isShowingAll = !filterTagId;
    const totalLensCount = lens.id === 'questions'
      ? (state.questions || []).length
      : (state.findings || []).filter(f => f.lensId === lens.id).length;
    return `
      <div class="st-ribbon mk-ribbon">
        <div class="st-ribbon-group">
          <span class="st-ribbon-label" style="color:${lens.color};">${lens.icon} Pinceles · ${esc(lens.shortTitle)}</span>
          ${lens.tags.map(t => {
            const isAct = activeTagId === t.id;
            const cnt = getTagCountForLens(lens, t.id);
            const glyph = strokeBadgeGlyph(t.strokeStyle);
            return `
              <button type="button" class="st-brush-pill mk-brush-pill ${isAct ? 'active' : ''}"
                style="${isAct ? `background:${t.color};color:#fff;border-color:${t.color};` : `border-color:${t.color}88;`}"
                onclick="MarkupStudio.selectBrush('${t.id}')" title="Clic para marcar y ver solo ${esc(t.label)} en el texto y en el registro inferior">
                <span class="st-brush-dot" style="background:${t.color};"></span>${t.icon} ${esc(t.label)}${cnt > 0 ? `<span style="font-size:0.67rem;font-weight:800;margin-left:3px;padding:0 5px;border-radius:99px;background:${isAct ? 'rgba(255,255,255,0.24)' : `${t.color}22`};">${cnt}</span>` : ''}
                <span class="mk-brush-stroke-hint" style="${isAct ? 'color:rgba(255,255,255,0.9);' : `color:${t.color};`}">${glyph}</span>
              </button>
            `;
          }).join('')}
          <span class="st-ribbon-sep"></span>
          <button type="button" class="st-brush-pill ${activeTagId === 'eraser' ? 'active eraser' : ''}" onclick="MarkupStudio.selectBrush('eraser')" title="Quitar marca de este lente en una palabra">🧹</button>
          <button type="button" class="st-brush-pill ${arrowMode ? 'active mp-arrow-btn-on' : ''}" onclick="MarkupStudio.toggleArrowMode()" title="Conectar dos palabras con una flecha curva en este Lente">↗ Flecha${getVisibleArrowsForCurrentStep().length ? ` (${getVisibleArrowsForCurrentStep().length})` : ''}</button>
          ${getVisibleArrowsForCurrentStep().length ? `<button type="button" class="st-brush-pill ${showArrows ? '' : 'eraser'}" onclick="MarkupStudio.toggleShowArrows()" title="Mostrar u ocultar las flechas sobre el pasaje">${showArrows ? '👁️ Flechas' : '🙈 Flechas'}</button>` : ''}
          ${(activeTagId || arrowMode) ? `<button type="button" class="st-brush-pill" onclick="MarkupStudio.selectBrush(null)" title="Soltar pincel/flecha">✋</button>` : ''}
          <button type="button" class="st-brush-pill ${isShowingAll ? 'active' : ''}"
            style="${isShowingAll ? 'background:var(--fs-primary);color:#fff;border-color:var(--fs-primary);' : ''}"
            onclick="MarkupStudio.showAllBrushes()" title="Ver todas las marcas y hallazgos de este lente juntos">👁️ Ver todos${totalLensCount > 0 ? ` (${totalLensCount})` : ''}</button>
        </div>
        <div class="st-ribbon-auto-group">
          <button type="button" class="st-brush-pill st-complete-step" onclick="MarkupStudio.completeCurrentBrushOffline()" title="Completar solo lo faltante de este pincel/lente respetando tus marcas y resaltando posibles errores para revisar">🧩 Completar ${activeTagId && activeTagId !== 'eraser' ? esc(MK.getTagMeta(activeTagId)?.label || 'pincel') : 'este Lente'}</button>
          <button type="button" class="st-brush-pill st-auto-color" onclick="MarkupStudio.applyOfflineAutoScan('${lens.id}', false)" title="Pre-marcar sugerencias de ${esc(lens.name)} con el motor offline">${window.EBIIcons ? EBIIcons.svg('wand', 13) : ''} Pre-marcar Lente</button>
          <button type="button" class="st-brush-pill" onclick="MarkupStudio.clearMarksForLens('${lens.id}')" title="Limpiar marcas de este lente">${window.EBIIcons ? EBIIcons.svg('trash', 13) : ''}</button>
        </div>
      </div>
    `;
  }

  function renderStep0Setup() {
    const aiReady = getGlobalAiSettings().ready;
    const srcBookEl = document.getElementById('bibleBook');
    const bm = state.bibleMeta || { bookName: 'Salmos', version: 'LBLA', chapter: 19, vStart: 7, vEnd: 11 };
    let bookOptsHtml = srcBookEl
      ? srcBookEl.innerHTML.replace(/\s+selected(?:="[^"]*")?/gi, '')
      : '<option value="Salmos|AT|Sal">Salmos</option><option value="Efesios|NT|Ef">Efesios</option><option value="Filipenses|NT|Fil">Filipenses</option><option value="Juan|NT|Jn">Juan</option>';
    if (bm.bookName) {
      const targetVal = `value="${bm.bookName}|`;
      bookOptsHtml = bookOptsHtml.replace(targetVal, `selected ${targetVal}`);
    }
    const versions = ['LBLA', 'NBLA', 'RVR1960', 'NVI', 'NTV', 'RVC', 'DHH94I', 'DHHS94', 'TLAI'];
    return `
      <div class="st-card">
        <div class="st-local-bible-banner" style="flex-direction:column;align-items:stretch;">
          <div>
            <strong>📚 Cargar directamente desde tus 9 Biblias Locales (100% Offline):</strong>
            <div style="font-size:0.81rem;opacity:0.86;margin-top:2px;">Elige versión, libro, capítulo y rango de versículos para estudiarlo con los 7 Lentes:</div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:6px;">
            <select id="mk-bible-ver" class="st-sel" style="font-weight:700;">
              ${versions.map(v => `<option value="${v}" ${bm.version === v ? 'selected' : ''}>${v}</option>`).join('')}
            </select>
            <select id="mk-bible-book" class="st-sel" style="min-width:150px;">${bookOptsHtml}</select>
            <span style="font-size:0.78rem;opacity:0.8;">Cap.</span>
            <input type="number" id="mk-bible-ch" class="st-input" style="width:66px;padding:4px 7px;" min="1" max="150" value="${bm.chapter || 1}" />
            <span style="font-size:0.78rem;opacity:0.8;">v.</span>
            <input type="number" id="mk-bible-vs" class="st-input" style="width:62px;padding:4px 7px;" min="1" max="200" value="${bm.vStart || 1}" />
            <span>—</span>
            <input type="number" id="mk-bible-ve" class="st-input" style="width:62px;padding:4px 7px;" min="1" max="200" value="${bm.vEnd || 10}" />
            <button type="button" class="st-btn primary st-sm" onclick="MarkupStudio.pullFromTopPassageBar(false)">📥 Cargar Pasaje</button>
            <button type="button" class="st-btn secondary st-sm" onclick="MarkupStudio.pullFromTopPassageBar(true)">⚡ Cargar + Auto-7 Lentes</button>
          </div>
        </div>

        <h4 style="margin:14px 0 8px;">O elige un pasaje clásico del Curso EQUIP de Markup:</h4>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:8px;margin-bottom:14px;">
          ${MK.SAMPLE_PASSAGES.map(p => `
            <div class="mk-preset-card">
              <div style="font-weight:700;font-size:0.84rem;margin-bottom:6px;">📖 ${esc(p.title)}</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="st-btn primary st-xs" onclick="MarkupStudio.loadPreset('${esc(p.id)}', false)">Practicar</button>
                <button type="button" class="st-btn secondary st-xs" onclick="MarkupStudio.loadPreset('${esc(p.id)}', true)">⚡ Auto-7 Lentes</button>
              </div>
            </div>
          `).join('')}
        </div>

        <div style="margin-bottom:10px;">
          <label class="st-lbl">Referencia del pasaje</label>
          <input type="text" id="mk-ref-input" class="st-input" value="${esc(state.passageRef)}" placeholder="Ej. Salmo 19:7–11 (LBLA)" />
        </div>
        <div style="margin-bottom:12px;">
          <label class="st-lbl">Texto bíblico (conserva números de versículo al inicio de cada línea)</label>
          <textarea id="mk-raw-input" class="st-input" rows="5" style="line-height:1.65;">${esc(state.rawText)}</textarea>
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button type="button" class="st-btn primary" onclick="MarkupStudio.startFromCustomText(false)">🔭 Iniciar Lente 1 al 7</button>
          <button type="button" class="st-btn secondary" onclick="MarkupStudio.startFromCustomText(true)">⚡ Iniciar en Vista Integral con Auto-escáner Offline</button>
          ${aiReady ? `<button type="button" class="st-btn success" onclick="MarkupStudio.runFullAiAutopilot()" ${aiBusy ? 'disabled' : ''}>${aiBusy ? '⏳ Analizando…' : '🤖 Demostrar 7 Lentes con IA'}</button>` : ''}
          <label class="st-btn secondary" style="cursor:pointer;">
            ⬆ Importar JSON
            <input type="file" accept=".json" style="display:none;" onchange="MarkupStudio.importJsonFile(this.files[0])" />
          </label>
        </div>
      </div>
    `;
  }

  function renderFindingsRegistry(curLens) {
    if (!curLens || curLens.id === 'questions') return '';
    const allLensItems = (state.findings || []).filter(f => f.lensId === curLens.id);
    const filterTagId = getActiveBrushFilterTag(curLens);
    const filterTagMeta = filterTagId ? (MK.getTagMeta(filterTagId) || null) : null;
    const items = filterTagId ? allLensItems.filter(f => f.tagId === filterTagId) : allLensItems;
    const topicCatalog = MK.BIBLICAL_TOPICS_CATALOG || [];

    // Resumen superior especializado por lente
    let topSummaryHtml = '';
    if (curLens.id === 'topics') {
      const grouped = new Map();
      items.forEach(f => {
        const key = (f.category || 'Tema Observado').trim();
        if (!grouped.has(key)) grouped.set(key, []);
        if (f.text) grouped.get(key).push({ text: f.text, verse: f.verse, tagId: f.tagId });
      });
      topSummaryHtml = `
        <datalist id="mk-biblical-topics-dl">
          ${topicCatalog.map(tc => `<option value="${esc(tc.name)}"></option>`).join('')}
        </datalist>
        <div class="mk-topics-cluster-box">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
            <strong style="font-size:0.81rem;">🗂️ Mapa Automático de Temas en este Pasaje (${grouped.size}):</strong>
            <span style="font-size:0.75rem;opacity:0.78;">Haz clic en palabras clave arriba (ej. «pecados», «redención», «reino») y se clasificarán aquí al instante</span>
          </div>
          ${grouped.size ? `
            <div class="mk-topics-chips">
              ${Array.from(grouped.entries()).map(([catName, arr]) => {
                const catMeta = topicCatalog.find(c => c.name === catName);
                const ico = catMeta ? catMeta.icon : '🏷️';
                return `
                  <div class="mk-topic-group-pill">
                    <span class="mk-topic-group-name">${ico} ${esc(catName)}</span>
                    <span class="mk-topic-group-words">${arr.map(w => `«${esc(w.text)}» <small>v.${esc(w.verse)}</small>`).join(' · ') || '<em>(sin término)</em>'}</span>
                  </div>
                `;
              }).join('')}
            </div>
          ` : `<div style="font-size:0.79rem;opacity:0.75;">Aún no has marcado palabras temáticas. Selecciona cualquier sustantivo o verbo clave en el texto bíblico arriba (o pulsa <strong>🪄 Pre-marcar este Lente</strong>).</div>`}
        </div>
        <div class="mk-core-issue-bar">
          <label class="mk-core-issue-lbl" for="mk-core-issue-inp">🎯 Asunto Central (Core Issue — una oración que unifica todo el pasaje):</label>
          <input type="text" id="mk-core-issue-inp" class="st-input" value="${esc(state.coreIssue || '')}"
            placeholder="Ej.: Dios el Padre nos libró del dominio de las tinieblas y nos trasladó al reino de su Hijo amado, en quien tenemos redención y perdón de pecados."
            onchange="MarkupStudio.setCoreIssue(this.value)" />
        </div>
      `;
    } else if (curLens.id === 'attention') {
      const counts = {};
      curLens.tags.forEach(t => { counts[t.id] = allLensItems.filter(x => x.tagId === t.id).length; });
      topSummaryHtml = `
        <div class="mk-subcounts-bar">
          ${curLens.tags.map(t => `
            <button type="button" class="mk-subcount-chip" style="cursor:pointer;background:${filterTagId === t.id ? `${t.color}22` : 'transparent'};border-color:${t.color}${filterTagId === t.id ? '' : '66'};color:${t.color};"
              onclick="MarkupStudio.selectBrush('${t.id}')" title="Ver solo ${esc(t.label)}">
              <strong>${t.icon} ${esc(t.label)}:</strong> ${counts[t.id] || 0}
            </button>
          `).join('')}
          ${pairingSourceId ? `
            <span class="mk-pairing-banner">
              🔗 Elige otra fila abajo y pulsa <strong>«Unir aquí»</strong> para formar el par (A ↔ B / A ≈ B)
              <button type="button" class="st-btn secondary st-xs" onclick="MarkupStudio.cancelPairing()">Cancelar</button>
            </span>
          ` : ''}
        </div>
      `;
    } else if (curLens.id === 'commands' || curLens.id === 'transitions' || curLens.id === 'theology') {
      topSummaryHtml = `
        ${curLens.id === 'theology' ? `
          <datalist id="mk-theo-doctrines-dl">
            ${curLens.tags.map(t => `<option value="${esc(t.label)}"></option>`).join('')}
            <option value="Justificación por la Fe"></option>
            <option value="Reconciliación y Expiación"></option>
            <option value="Unión con Cristo"></option>
            <option value="Santificación"></option>
            <option value="Elección y Gracia Soberana"></option>
          </datalist>
        ` : ''}
        <div class="mk-subcounts-bar">
          ${curLens.tags.map(t => {
            const c = allLensItems.filter(x => x.tagId === t.id).length;
            const isF = filterTagId === t.id;
            return `<button type="button" class="mk-subcount-chip" style="cursor:pointer;background:${isF ? `${t.color}22` : 'transparent'};border-color:${t.color}${isF ? '' : '66'};color:${t.color};" onclick="MarkupStudio.selectBrush('${t.id}')" title="Ver solo ${esc(t.label)}"><strong>${t.icon} ${esc(t.label)}:</strong> ${c}</button>`;
          }).join('')}
        </div>
      `;
    } else if (curLens.id === 'context') {
      topSummaryHtml = `
        <datalist id="mk-ctx-circles-dl">
          <option value="Conecta con lo que viene antes"></option>
          <option value="Conecta con lo que viene después"></option>
          <option value="Conecta con ambos"></option>
          <option value="Cita A.T."></option>
          <option value="Argumento General del Libro"></option>
          <option value="Trasfondo Histórico / Geográfico"></option>
          <option value="Género Literario"></option>
        </datalist>
        <div class="mk-subcounts-bar">
          ${curLens.tags.map(t => {
            const c = allLensItems.filter(x => x.tagId === t.id).length;
            const isF = filterTagId === t.id;
            return `<button type="button" class="mk-subcount-chip" style="cursor:pointer;background:${isF ? `${t.color}22` : 'transparent'};border-color:${t.color}${isF ? '' : '66'};color:${t.color};" onclick="MarkupStudio.selectBrush('${t.id}')" title="Ver solo ${esc(t.label)}"><strong>${t.icon} ${esc(t.label)}:</strong> ${c}</button>`;
          }).join('')}
        </div>
      `;
    }

    const rowsHtml = items.length ? items.map(f => {
      const tm = MK.getTagMeta(f.tagId) || curLens.tags[0];
      const isPairable = curLens.id === 'attention' && (f.tagId === 'att_contrast' || f.tagId === 'att_simile');
      const pairSym = f.tagId === 'att_simile' ? '≈' : '↔';
      const isPairSource = pairingSourceId === f.id;
      const isMergeSource = mergingSourceId === f.id;
      const isMergedRow = Boolean(f.mergeGroupId || (Array.isArray(f.manualMergedFrom) && f.manualMergedFrom.length));

      const oInfo = (f.origInfo && f.origInfo.status !== 'pending')
        ? f.origInfo
        : (window.EBIOriginalMatcher ? window.EBIOriginalMatcher.resolveFindingSync(f, state.verses, state.bibleMeta, state.passageRef) : (f.origInfo || null));
      let origBadgeHtml = '';
      if (oInfo && oInfo.strongs && oInfo.strongs.length) {
        const stCls = f.originalMergeStatus === 'mismatch'
          ? 'is-mismatch'
          : (f.originalMergeStatus === 'match' ? 'is-match' : '');
        const pfx = f.originalMergeStatus === 'mismatch' ? '⚠️ ' : (f.originalMergeStatus === 'match' ? '✓ ' : '');
        const codesTxt = oInfo.strongs.slice(0, 2).join('+');
        const lemTxt = (oInfo.strongs.length === 1 && oInfo.lemma) ? ` <span class="mk-orig-lemma-txt">${esc(oInfo.lemma)}</span>` : '';
        const tipTxt = f.originalMergeStatus === 'mismatch'
          ? `Familia léxica (lemas originales distintos: ${oInfo.strongs.join(', ')}) · Clic para ver ${oInfo.primaryStrong}`
          : `Idioma original: ${oInfo.strongs.join(', ')}${oInfo.lemma ? ' · ' + oInfo.lemma : ''}${oInfo.translit ? ' (' + oInfo.translit + ')' : ''} · Clic para abrir en Léxico`;
        origBadgeHtml = `<button type="button" class="mk-orig-badge ${stCls}" onclick="window.EBIOriginalMatcher && EBIOriginalMatcher.openStrongInLexicon('${esc(oInfo.primaryStrong || oInfo.strongs[0])}')" title="${esc(tipTxt)}">${pfx}${esc(codesTxt)}${lemTxt}</button>`;
      }

      const mergeControlsHtml = !isPairable ? `
        ${isMergedRow ? `<button type="button" class="st-btn secondary st-xs mk-merge-btn" onclick="MarkupStudio.splitMergedFinding('${esc(f.id)}')" title="Separar líneas unificadas">✂</button>` : ''}
        <button type="button" class="st-btn ${isMergeSource ? 'primary' : 'secondary'} st-xs mk-merge-btn"
          onclick="MarkupStudio.startOrCompleteMerge('${esc(f.id)}')"
          title="${mergingSourceId && !isMergeSource ? 'Unificar con la línea origen (verificando idioma original)' : 'Unificar esta línea con otra similar (ej. toda + todas) verificando el idioma original'}">
          ${mergingSourceId ? (isMergeSource ? '⏳ Origen' : '⊕ Unir aquí') : '⊕ Unir'}
        </button>
      ` : '';

      // Selector de tipo (sub-pincel del lente actual)
      const tagSelectHtml = `
        <select class="st-sel mk-fd-tag-sel" style="border-color:${tm.color};color:${tm.color};font-weight:700;"
          onchange="MarkupStudio.updateFindingField('${esc(f.id)}', 'tagId', this.value)">
          ${curLens.tags.map(t => `<option value="${t.id}" ${f.tagId === t.id ? 'selected' : ''}>${t.icon} ${esc(t.label)}</option>`).join('')}
        </select>
      `;

      let middleInputsHtml = '';
      if (isPairable) {
        middleInputsHtml = `
          <input type="text" id="mk-fd-text-${esc(f.id)}" class="st-input mk-fd-inp" value="${esc(f.text)}"
            placeholder="Elemento A en el texto…" onchange="MarkupStudio.updateFindingField('${esc(f.id)}', 'text', this.value)" />
          <span class="mk-pair-symbol" style="background:${tm.color}20;color:${tm.color};border-color:${tm.color}66;" title="${f.tagId === 'att_simile' ? 'Símil / Comparación' : 'Contraste'}">${pairSym}</span>
          <input type="text" class="st-input mk-fd-inp" value="${esc(f.pairText || '')}"
            placeholder="${f.tagId === 'att_simile' ? 'Elemento B comparado (escribe o une)…' : 'Elemento B en contraste (escribe o une)…'}"
            onchange="MarkupStudio.updateFindingField('${esc(f.id)}', 'pairText', this.value)" />
          ${f.pairText ? `
            <button type="button" class="st-btn secondary st-xs" onclick="MarkupStudio.splitFindingPair('${esc(f.id)}')" title="Separar este par en dos filas">✂</button>
          ` : `
            <button type="button" class="st-btn ${isPairSource ? 'primary' : 'secondary'} st-xs"
              onclick="MarkupStudio.startOrCompletePairing('${esc(f.id)}')"
              title="${pairingSourceId && !isPairSource ? 'Unir con el elemento seleccionado' : 'Unir con otro hallazgo marcado abajo'}">
              ${pairingSourceId ? (isPairSource ? '⏳ Origen' : '🔗 Unir aquí') : '🔗 Unir'}
            </button>
          `}
          <input type="text" class="st-input mk-fd-note" value="${esc(f.note || '')}"
            placeholder="Nota u observación (editable)…" onchange="MarkupStudio.updateFindingField('${esc(f.id)}', 'note', this.value)" />
        `;
      } else if (curLens.id === 'topics') {
        middleInputsHtml = `
          <input type="text" list="mk-biblical-topics-dl" class="st-input mk-fd-cat" value="${esc(f.category || '')}"
            placeholder="Tema (elige de la lista o escribe)…"
            onchange="MarkupStudio.updateFindingField('${esc(f.id)}', 'category', this.value)" />
          <input type="text" id="mk-fd-text-${esc(f.id)}" class="st-input mk-fd-inp" value="${esc(f.text)}"
            placeholder="Palabra(s) del pasaje…" onchange="MarkupStudio.updateFindingField('${esc(f.id)}', 'text', this.value)" />
          <input type="text" class="st-input mk-fd-note" value="${esc(f.note || '')}"
            placeholder="¿Qué afirma el pasaje sobre este tema?…" onchange="MarkupStudio.updateFindingField('${esc(f.id)}', 'note', this.value)" />
        `;
      } else if (curLens.id === 'commands') {
        middleInputsHtml = `
          <input type="text" id="mk-fd-text-${esc(f.id)}" class="st-input mk-fd-inp" value="${esc(f.text)}"
            placeholder="Expresión en el pasaje…" onchange="MarkupStudio.updateFindingField('${esc(f.id)}', 'text', this.value)" />
          <input type="text" class="st-input mk-fd-cat" value="${esc(f.pairText || '')}"
            placeholder="¿A qué mandato/idea se vincula?…" onchange="MarkupStudio.updateFindingField('${esc(f.id)}', 'pairText', this.value)" />
          <input type="text" class="st-input mk-fd-note" value="${esc(f.note || '')}"
            placeholder="Explicación exegética…" onchange="MarkupStudio.updateFindingField('${esc(f.id)}', 'note', this.value)" />
        `;
      } else if (curLens.id === 'context') {
        middleInputsHtml = `
          <input type="text" id="mk-fd-text-${esc(f.id)}" class="st-input mk-fd-inp" value="${esc(f.text)}"
            placeholder="Pista o palabra del texto…" onchange="MarkupStudio.updateFindingField('${esc(f.id)}', 'text', this.value)" />
          <input type="text" list="mk-ctx-circles-dl" class="st-input mk-fd-cat" value="${esc(f.category || '')}"
            placeholder="Círculo contextual…" onchange="MarkupStudio.updateFindingField('${esc(f.id)}', 'category', this.value)" />
          <input type="text" class="st-input mk-fd-note" value="${esc(f.note || '')}"
            placeholder="¿Cómo ilumina el pasaje?…" onchange="MarkupStudio.updateFindingField('${esc(f.id)}', 'note', this.value)" />
        `;
      } else if (curLens.id === 'transitions') {
        middleInputsHtml = `
          <input type="text" id="mk-fd-text-${esc(f.id)}" class="st-input mk-fd-inp" style="max-width:160px;" value="${esc(f.text)}"
            placeholder="Conector / bisagra…" onchange="MarkupStudio.updateFindingField('${esc(f.id)}', 'text', this.value)" />
          <input type="text" class="st-input mk-fd-cat" value="${esc(f.category || '')}"
            placeholder="Función lógica (causa, giro, meta)…" onchange="MarkupStudio.updateFindingField('${esc(f.id)}', 'category', this.value)" />
          <input type="text" class="st-input mk-fd-note" value="${esc(f.note || '')}"
            placeholder="¿Qué dos bloques o ideas conecta?…" onchange="MarkupStudio.updateFindingField('${esc(f.id)}', 'note', this.value)" />
        `;
      } else if (curLens.id === 'theology') {
        middleInputsHtml = `
          <input type="text" id="mk-fd-text-${esc(f.id)}" class="st-input mk-fd-inp" value="${esc(f.text)}"
            placeholder="Término o frase del texto…" onchange="MarkupStudio.updateFindingField('${esc(f.id)}', 'text', this.value)" />
          <input type="text" list="mk-theo-doctrines-dl" class="st-input mk-fd-cat" value="${esc(f.category || '')}"
            placeholder="Doctrina / Subtema…" onchange="MarkupStudio.updateFindingField('${esc(f.id)}', 'category', this.value)" />
          <input type="text" class="st-input mk-fd-note" value="${esc(f.note || '')}"
            placeholder="¿Cómo desarrolla esta doctrina y apunta a Cristo?…" onchange="MarkupStudio.updateFindingField('${esc(f.id)}', 'note', this.value)" />
        `;
      } else {
        middleInputsHtml = `
          <input type="text" id="mk-fd-text-${esc(f.id)}" class="st-input mk-fd-inp" value="${esc(f.text)}"
            placeholder="Frase o término observado…" onchange="MarkupStudio.updateFindingField('${esc(f.id)}', 'text', this.value)" />
          <input type="text" class="st-input mk-fd-note" value="${esc(f.note || '')}"
            placeholder="Observación descriptiva (editable)…" onchange="MarkupStudio.updateFindingField('${esc(f.id)}', 'note', this.value)" />
        `;
      }

      return `
        <div class="mk-finding-row ${isPairSource ? 'pairing-origin' : ''} ${isMergeSource ? 'merging-origin' : ''}" style="border-left:4px solid ${tm.color};">
          <div class="mk-fd-v-wrap" title="${(f.occurrenceCount || 1) > 1 ? `Versículos donde aparece esta marca (${f.occurrenceCount} ocurrencias agrupadas)` : 'Versículo'}">
            <span>v.</span>
            <input type="text" class="mk-fd-v-inp" style="width:${Math.min(120, Math.max(36, String(f.verse || '').length * 7 + 16))}px;" value="${esc(f.verse || '')}"
              onchange="MarkupStudio.updateFindingField('${esc(f.id)}', 'verse', this.value)" />
          </div>
          ${tagSelectHtml}
          ${origBadgeHtml}
          ${middleInputsHtml}
          ${mergeControlsHtml}
          <button type="button" class="st-btn ${f.inNotebook ? 'success' : 'secondary'} st-xs" onclick="MarkupStudio.sendFindingToNotebook('${esc(f.id)}')" title="${f.inNotebook ? 'Ya agregada al cuaderno' : 'Agregar este hallazgo al Cuaderno Libre de Síntesis'}">${f.inNotebook ? '✓' : '↳ Cuaderno'}</button>
          <button type="button" class="st-btn secondary st-xs mk-fd-del" onclick="MarkupStudio.deleteFinding('${esc(f.id)}')" title="Eliminar esta fila${f.spanCoords ? ' y su marca en el texto' : ''}">✕</button>
        </div>
      `;
    }).join('') : (filterTagMeta && allLensItems.length ? `
      <div class="mk-empty-registry" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
        <span>Aún no hay hallazgos marcados con <strong style="color:${filterTagMeta.color};">${filterTagMeta.icon} ${esc(filterTagMeta.label)}</strong> (tienes <strong>${allLensItems.length}</strong> en otros pinceles de este lente).</span>
        <button type="button" class="st-btn secondary st-xs" onclick="MarkupStudio.showAllBrushes()">👁️ Ver todos (${allLensItems.length})</button>
      </div>
    ` : `
      <div class="mk-empty-registry">
        Marca cualquier palabra o frase arriba con los pinceles (o pulsa <strong>🪄 Pre-marcar este Lente</strong>) para que se registre aquí automáticamente, o pulsa <strong>+ Añadir manual</strong> para escribir directamente.
      </div>
    `);

    return `
      <div class="st-card mk-registry-card">
        <div class="mk-registry-head">
          <div>
            <h4 style="margin:0;color:${curLens.color};">📌 Registro Vivo de Hallazgos · ${esc(curLens.shortTitle)} <span class="st-meta-chip" style="margin-left:4px;">${items.length}${filterTagId && allLensItems.length !== items.length ? ` / ${allLensItems.length}` : ''}</span>${filterTagMeta ? ` <span class="st-meta-chip" style="margin-left:4px;border-color:${filterTagMeta.color}88;color:${filterTagMeta.color};">${filterTagMeta.icon} ${esc(filterTagMeta.label)}</span>` : ''}</h4>
            <div style="font-size:0.76rem;opacity:0.78;margin-top:2px;">Al elegir un pincel arriba se muestran solo sus marcas y hallazgos · Pulsa <strong>👁️ Ver todos</strong> para ver el lente completo.</div>
          </div>
          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            ${filterTagId ? `<button type="button" class="st-btn secondary st-xs" onclick="MarkupStudio.showAllBrushes()">👁️ Ver todos (${allLensItems.length})</button>` : ''}
            ${curLens.id === 'attention' ? `
              <button type="button" class="st-btn secondary st-xs" style="border-color:#f43f5e88;color:#f43f5e;" onclick="MarkupStudio.addManualFinding('attention', 'att_contrast')">+ ↔ Contraste</button>
              <button type="button" class="st-btn secondary st-xs" style="border-color:#06b6d488;color:#06b6d4;" onclick="MarkupStudio.addManualFinding('attention', 'att_simile')">+ ≈ Símil</button>
            ` : ''}
            ${items.length ? `<button type="button" class="st-btn secondary st-xs" onclick="MarkupStudio.sendAllFindingsToNotebook('${curLens.id}')" title="Insertar hallazgos visibles en el Cuaderno Libre de Síntesis sin duplicar">📥 Al cuaderno</button>` : ''}
            <button type="button" class="st-btn primary st-xs" onclick="MarkupStudio.addManualFinding('${curLens.id}', '${activeTagId && activeTagId !== 'eraser' ? activeTagId : curLens.tags[0].id}')">+ Añadir manual</button>
          </div>
        </div>
        ${topSummaryHtml}
        ${mergingSourceId ? `
          <div class="mk-merging-banner">
            <span>⊕ Elige otra fila abajo y pulsa <strong>«⊕ Unir aquí»</strong> para unificarlas — se verificará primero si son la misma palabra en el idioma original (griego/hebreo).</span>
            <button type="button" class="st-btn secondary st-xs" onclick="MarkupStudio.cancelMerging()">Cancelar</button>
          </div>
        ` : ''}
        <div class="mk-findings-list">${rowsHtml}</div>
      </div>
    `;
  }

  function renderCanvasAndNotebook() {
    const curLens = state.currentStep >= 1 && state.currentStep <= 7 ? MK.getLensByNum(state.currentStep) : null;
    const isIntegral = state.currentStep === 8;
    const aiReady = getGlobalAiSettings().ready;

    const activeFilterTagId = getActiveBrushFilterTag(curLens);
    const getVisibleMarksAt = (vIdx, wIdx) => {
      const all = state.marks[`${vIdx}:${wIdx}`] || [];
      if (isIntegral) return all.filter(m => state.activeLensToggles[m.lensId]);
      if (!curLens) return all;
      const inLens = all.filter(m => m.lensId === curLens.id);
      return activeFilterTagId ? inLens.filter(m => m.tagId === activeFilterTagId) : inLens;
    };

    const visArrowListAll = showArrows ? getVisibleArrowsForCurrentStep() : [];
    const arrowEndpointMap = new Map();
    visArrowListAll.forEach(a => {
      const rel = getMkArrowRelMeta(a.relId);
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

    let versesHtml = state.verses.map((v, vIdx) => {
      const words = String(v.text || '').trim().split(/\s+/).filter(Boolean);
      let phraseRunId = 0;
      const tokensHtml = words.map((rawW, wIdx) => {
        const cleanW = Engine.cleanWord(rawW);
        const key = `${vIdx}:${wIdx}`;
        const visibleMarks = getVisibleMarksAt(vIdx, wIdx);
        const primary = visibleMarks[0] || null;
        const prevPrimary = wIdx > 0 ? (getVisibleMarksAt(vIdx, wIdx - 1)[0] || null) : null;
        const nextPrimary = wIdx < words.length - 1 ? (getVisibleMarksAt(vIdx, wIdx + 1)[0] || null) : null;
        const samePrev = marksShareGroup(primary, prevPrimary);
        const sameNext = marksShareGroup(primary, nextPrimary);

        const note = state.wordNotes[key] || '';
        const isSel = state.selectedToken && state.selectedToken.vIdx === vIdx && state.selectedToken.wIdx === wIdx;

        let strokeCls = '';
        let spanCls = '';
        let styleStr = '';
        let phraseGrpAttr = '';
        if (primary) {
          if (!samePrev) phraseRunId++;
          const st = primary.strokeStyle || (MK.getTagMeta(primary.tagId)?.strokeStyle) || 'solid';
          strokeCls = `mk-st-${st}`;
          spanCls = samePrev && sameNext
            ? 'mk-span-mid'
            : (samePrev ? 'mk-span-end' : (sameNext ? 'mk-span-start' : 'mk-span-single'));
          styleStr = `--mk-c:${primary.color};background:${primary.color}22;`;
          if (samePrev || sameNext) {
            phraseGrpAttr = `data-ebi-pgrp="mk:${vIdx}:${phraseRunId}"`;
          }
        }
        const leadBadge = (primary && !samePrev)
          ? `<sup class="mk-tag-mini" style="color:${primary.color};" title="${esc(primary.label)}">${primary.icon}</sup>`
          : '';
        const multiDots = visibleMarks.length > 1
          ? `<span class="mk-multi-dots">${visibleMarks.map(m => `<i style="background:${m.color};" title="${esc(m.label)}"></i>`).join('')}</span>`
          : '';
        const warnMsg = reviewWarnKeys[key] || '';
        const titleTip = [
          visibleMarks.map(m => `${m.icon} ${m.label}`).join(' · '),
          warnMsg ? `⚠️ ${warnMsg}` : '',
          note ? `📝 ${note}` : ''
        ].filter(Boolean).join(' | ');

        const isArrowSrc = !!(arrowSource && arrowSource.key === key);
        const isArrowHl = !!(selArrowObjAll && (selArrowObjAll.fromKey === key || selArrowObjAll.toKey === key));
        const epInfo = arrowEndpointMap.get(key) || null;
        const epCls = epInfo ? `mp-arrow-linked ${epInfo.isFrom ? 'mp-arrow-end-from' : ''} ${epInfo.isTo ? 'mp-arrow-end-to' : ''}` : '';
        const finalStyleStr = epInfo ? `${styleStr}--mp-ac:${epInfo.color};` : styleStr;
        return `<span class="mk-word ${primary ? 'marked' : ''} ${warnMsg ? 'ebi-review-warn' : ''} ${strokeCls} ${spanCls} ${isSel ? 'sel' : ''} ${(activeTagId || arrowMode) ? 'brush-on' : ''} ${note ? 'has-note' : ''} ${epCls} ${isArrowSrc ? 'mp-arrow-src' : ''} ${isArrowHl ? 'mp-arrow-hl' : ''}"
          data-mk-key="${esc(key)}" ${phraseGrpAttr}
          style="${finalStyleStr}" title="${esc((titleTip ? (titleTip + (phraseGrpAttr ? ' · Clic: frase completa | Alt+Clic: 1 palabra' : '')) : '') || (arrowMode ? 'Modo Flecha: clic para elegir origen/destino' : 'Clic para marcar · Shift+Clic frase completa · Alt+Clic 1 palabra · Clic derecho Strong/Notas'))}"
          onclick="MarkupStudio.onWordClick(event, ${vIdx}, ${wIdx}, '${esc(v.verse)}', '${esc(cleanW)}')"
          oncontextmenu="MarkupStudio.onWordContextMenu(event, ${vIdx}, ${wIdx}, '${esc(v.verse)}', '${esc(rawW)}')">${leadBadge}${esc(rawW)}${warnMsg ? `<sup class="ebi-warn-dot" title="${esc(warnMsg)}">!</sup>` : ''}${multiDots}${note ? '<sup class="st-note-dot">✦</sup>' : ''}</span>`;
      }).join(' ');

      const vNoteRec = (window.EBIVerseNotes && typeof window.EBIVerseNotes.getNoteForStudioVerse === 'function')
        ? window.EBIVerseNotes.getNoteForStudioVerse('markup', v.verse)
        : null;
      const hasVNote = Boolean(vNoteRec && vNoteRec.note);
      const vTip = hasVNote
        ? `📝 Nota en v.${v.verse} · Clic izq.: sincronizar Biblia | Clic der.: nota, versiones e interlineal`
        : `📖 v.${v.verse} · Clic izq.: sincronizar Biblia | Clic der.: nota, versiones e interlineal`;
      return `
        <div class="mk-verse-row">
          <button type="button" class="st-v-tag mk-v-num ebi-v-pill ${hasVNote ? 'has-vnote' : ''}" data-ebi-verse="${esc(v.verse)}" data-ebi-studio="markup" title="${esc(vTip)}" onclick="window.EBIVerseNotes && EBIVerseNotes.onVerseClick(event, { studioId: 'markup', verse: '${esc(v.verse)}' })" oncontextmenu="window.EBIVerseNotes && EBIVerseNotes.onVerseContextMenu(event, { studioId: 'markup', verse: '${esc(v.verse)}' })">v.${esc(v.verse)}${hasVNote ? '<span class="ebi-vn-dot" aria-hidden="true"></span>' : ''}</button>
          <div class="mk-verse-text">${tokensHtml}</div>
        </div>
      `;
    }).join('');

    const noticeHtml = lastScanNotice ? `
      <div class="mk-scan-toast ${esc(lastScanNotice.tone || 'info')}">
        <span>${esc(lastScanNotice.text)}</span>
        <button type="button" class="mk-scan-toast-close" onclick="MarkupStudio.dismissScanNotice()">✕</button>
      </div>
    ` : '';

    // Registro Vivo (arriba) + Cuaderno Libre de Síntesis (siempre de ÚLTIMO, debajo de Conexiones y Flechas)
    let registryHtml = '';
    let notebookHtml = '';
    if (curLens && curLens.id === 'questions') {
      const qTypes = ['¿Qué significa?', '¿Por qué / Cómo?', '¿Quién / Cuándo / Dónde?', '¿Qué revela de Dios?'];
      const qFilterMeta = activeFilterTagId ? (MK.getTagMeta(activeFilterTagId) || null) : null;
      const visibleQs = activeFilterTagId
        ? (state.questions || []).filter(q => getQuestionTagId(q) === activeFilterTagId)
        : (state.questions || []);
      registryHtml = `
        <div class="st-card mk-registry-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <div>
              <h4 style="margin:0;color:${curLens.color};">❓ Registro Vivo de Preguntas de Observación (Lente 2) <span class="st-meta-chip">${visibleQs.length}${activeFilterTagId && state.questions.length !== visibleQs.length ? ` / ${state.questions.length}` : ''}</span>${qFilterMeta ? ` <span class="st-meta-chip" style="margin-left:4px;border-color:${qFilterMeta.color}88;color:${qFilterMeta.color};">${qFilterMeta.icon} ${esc(qFilterMeta.label)}</span>` : ''}</h4>
              <div style="font-size:0.76rem;opacity:0.78;margin-top:2px;">Al elegir un pincel arriba se muestran solo sus preguntas · Pulsa <strong>👁️ Ver todos</strong> para verlas todas juntas.</div>
            </div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
              ${activeFilterTagId ? `<button type="button" class="st-btn secondary st-xs" onclick="MarkupStudio.showAllBrushes()">👁️ Ver todos (${state.questions.length})</button>` : ''}
              <button type="button" class="st-link-btn" onclick="MarkupStudio.jumpToCourseStep(${curLens.lessonId}, '${curLens.stepNum}')">📖 Ver Lección L${curLens.lessonId} →</button>
            </div>
          </div>
          <div class="mk-q-form">
            <select id="mk-new-q-type" class="st-sel">
              ${qTypes.map(qt => `<option value="${esc(qt)}">${esc(qt)}</option>`).join('')}
            </select>
            <input type="text" id="mk-new-q-text" class="st-input" style="flex:1;"
              placeholder="Escribe una pregunta manual anclada al texto y pulsa Enter o + Añadir…"
              onkeydown="if(event.key==='Enter') MarkupStudio.addQuestion()" />
            <button type="button" class="st-btn primary st-sm" onclick="MarkupStudio.addQuestion()">+ Añadir manual</button>
          </div>
          ${visibleQs.length ? `
            <div class="mk-q-list">
              ${visibleQs.map((q, idx) => `
                <div class="mk-q-item">
                  <div class="mk-q-head">
                    <div class="mk-fd-v-wrap" title="Versículo">
                      <span>v.</span>
                      <input type="text" class="mk-fd-v-inp" value="${esc(q.verse)}" onchange="MarkupStudio.updateQuestionField('${esc(q.id)}', 'verse', this.value)" />
                    </div>
                    <select class="st-sel" style="font-size:0.77rem;padding:3px 7px;" onchange="MarkupStudio.updateQuestionField('${esc(q.id)}', 'qType', this.value)">
                      ${Array.from(new Set([...qTypes, q.qType])).filter(Boolean).map(qt => `<option value="${esc(qt)}" ${q.qType === qt ? 'selected' : ''}>${esc(qt)}</option>`).join('')}
                    </select>
                    ${q.word ? `<span class="st-diag-badge">«${esc(q.word)}»</span>` : ''}
                    <span style="font-weight:800;font-size:0.78rem;color:${curLens.color};">P${idx + 1}</span>
                    <input type="text" class="st-input" style="flex:1;min-width:210px;font-weight:600;font-size:0.84rem;" value="${esc(q.text)}"
                      onchange="MarkupStudio.updateQuestionField('${esc(q.id)}', 'text', this.value)" />
                    <button type="button" class="st-btn ${q.inNotebook ? 'success' : 'secondary'} st-xs" onclick="MarkupStudio.sendQuestionToNotebook('${esc(q.id)}')" title="${q.inNotebook ? 'Ya agregada al cuaderno' : 'Agregar pregunta al Cuaderno'}">${q.inNotebook ? '✓' : '↳ Cuaderno'}</button>
                    <button type="button" class="st-btn secondary st-xs" onclick="MarkupStudio.deleteQuestion('${esc(q.id)}')" title="Eliminar pregunta">✕</button>
                  </div>
                  <input type="text" class="st-input" style="margin-top:6px;font-size:0.81rem;" value="${esc(q.answer || '')}"
                    placeholder="Respuesta tentativa anclada al texto (editable en cualquier momento)…"
                    onchange="MarkupStudio.updateQuestionAnswer('${esc(q.id)}', this.value)" />
                </div>
              `).join('')}
            </div>
          ` : (qFilterMeta && state.questions.length ? `<div class="mk-empty-registry" style="margin-top:8px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;"><span>No hay preguntas con <strong style="color:${qFilterMeta.color};">${qFilterMeta.icon} ${esc(qFilterMeta.label)}</strong> todavía (tienes <strong>${state.questions.length}</strong> en otros pinceles).</span><button type="button" class="st-btn secondary st-xs" onclick="MarkupStudio.showAllBrushes()">👁️ Ver todos (${state.questions.length})</button></div>` : `<div class="mk-empty-registry" style="margin-top:8px;">Haz clic en cualquier palabra arriba con un pincel de pregunta, pulsa <strong>🪄 Pre-marcar este Lente</strong>, o escribe una pregunta manual arriba.</div>`)}
        </div>
      `;
      notebookHtml = `
        <div class="st-card mk-notebook">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
            <h4 style="margin:0;color:${curLens.color};">📝 Cuaderno Libre de Síntesis · 2. Preguntas</h4>
            <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
              ${visibleQs.length ? `<button type="button" class="st-btn secondary st-xs" onclick="MarkupStudio.sendAllQuestionsToNotebook()">📥 Insertar preguntas (${visibleQs.length})</button>` : ''}
              ${getVisibleArrowsForCurrentStep().length ? `<button type="button" class="st-btn secondary st-xs" onclick="MarkupStudio.sendAllArrowsToNotebook('questions')">📥 Insertar flechas (${getVisibleArrowsForCurrentStep().length})</button>` : ''}
            </div>
          </div>
          <textarea class="st-input" rows="3" placeholder="Apuntes libres o síntesis sobre tus preguntas de observación…"
            onchange="MarkupStudio.setLensNote('questions', this.value)">${esc(state.lensNotes.questions || '')}</textarea>
        </div>
      `;
    } else if (curLens) {
      const prompts = {
        attention: 'Notas adicionales o síntesis libre de tus Captadores de Atención (opcional):',
        topics: 'Notas adicionales sobre cómo se entrelazan los temas secundarios con el Asunto Central (opcional):',
        commands: 'Síntesis libre sobre cómo la gracia (Anclas) sostiene la obediencia (Mandatos, Fines, Medios y Manera):',
        context: '1) Género literario: ...\n2) Contexto inmediato (antes y después): ...\n3) Situación histórica / autor / audiencia:',
        transitions: 'Bosquejo o división del pasaje en movimientos según las transiciones marcadas arriba:',
        theology: 'Síntesis teológica y aplicación devocional: ¿cómo revela este pasaje la gloria de Dios en Cristo y cómo responde tu corazón?'
      };
      const lensFindingsCount = (state.findings || []).filter(f => f.lensId === curLens.id && (!activeFilterTagId || f.tagId === activeFilterTagId)).length;
      registryHtml = renderFindingsRegistry(curLens);
      notebookHtml = `
        <div class="st-card mk-notebook">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
            <h4 style="margin:0;color:${curLens.color};">📝 Cuaderno Libre de Síntesis · ${esc(curLens.shortTitle)}</h4>
            <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
              ${lensFindingsCount ? `<button type="button" class="st-btn secondary st-xs" onclick="MarkupStudio.sendAllFindingsToNotebook('${curLens.id}')" title="Añadir al cuaderno los hallazgos visibles sin duplicar">📥 Insertar hallazgos (${lensFindingsCount})</button>` : ''}
              ${getVisibleArrowsForCurrentStep().length ? `<button type="button" class="st-btn secondary st-xs" onclick="MarkupStudio.sendAllArrowsToNotebook('${curLens.id}')" title="Añadir al cuaderno las anotaciones de tus flechas visibles sin duplicar">📥 Insertar flechas (${getVisibleArrowsForCurrentStep().length})</button>` : ''}
              <button type="button" class="st-link-btn" onclick="MarkupStudio.jumpToCourseStep(${curLens.lessonId}, '${curLens.stepNum}')">📖 Ver Lección L${curLens.lessonId} →</button>
            </div>
          </div>
          <textarea class="st-input" rows="3" placeholder="${esc(prompts[curLens.id] || '')}"
            onchange="MarkupStudio.setLensNote('${curLens.id}', this.value)">${esc(state.lensNotes[curLens.id] || '')}</textarea>
        </div>
      `;
    } else if (isIntegral) {
      notebookHtml = `
        <div class="st-card mk-notebook">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
            <h4 style="margin:0;">📋 Síntesis Integral de los 7 Lentes (${esc(state.passageRef)})</h4>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="st-btn primary st-sm" onclick="MarkupStudio.sendToPhrasingStudio()">📐 Llevar a Fraseo DIALS →</button>
              <button type="button" class="st-btn secondary st-sm" onclick="MarkupStudio.sendToMainAiAssistant()">🧠 Enviar a IA 5 Etapas</button>
            </div>
          </div>
          ${state.coreIssue ? `
            <div class="mk-core-issue-bar" style="margin-bottom:10px;">
              <strong style="font-size:0.81rem;color:#059669;">🎯 Asunto Central (Core Issue):</strong>
              <div style="font-size:0.87rem;font-weight:600;margin-top:2px;">${esc(state.coreIssue)}</div>
            </div>
          ` : ''}
          <div class="mk-summary-grid">
            ${MK.LENSES.map(l => {
              const lFds = (state.findings || []).filter(f => f.lensId === l.id && (f.text || f.note));
              const noteTxt = (state.lensNotes[l.id] || '').trim();
              let previewHtml = '';
              if (l.id === 'questions') {
                previewHtml = state.questions.length
                  ? state.questions.slice(0, 3).map(q => `<div class="mk-sum-bullet">• <strong>[v.${esc(q.verse)}]</strong> ${esc(q.text)}</div>`).join('')
                  : '<span style="opacity:0.6;">Clic para añadir preguntas…</span>';
              } else if (lFds.length || noteTxt) {
                previewHtml = [
                  ...lFds.slice(0, 4).map(f => `<div class="mk-sum-bullet">• ${esc(formatFindingLine(f))}</div>`),
                  noteTxt ? `<div class="mk-sum-bullet" style="margin-top:3px;font-style:italic;">📝 ${esc(noteTxt.slice(0, 110))}${noteTxt.length > 110 ? '…' : ''}</div>` : ''
                ].join('');
              } else {
                previewHtml = '<span style="opacity:0.6;">Clic para abrir y registrar en este lente…</span>';
              }
              return `
                <div class="mk-sum-item" style="border-left-color:${l.color};" onclick="MarkupStudio.goToStep(${l.num})">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <strong style="color:${l.color};">${l.icon} ${esc(l.shortTitle)}</strong>
                    <span class="st-meta-chip">${l.id === 'questions' ? state.questions.length : lFds.length}</span>
                  </div>
                  <div style="font-size:0.78rem;margin-top:5px;line-height:1.45;">${previewHtml}</div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }

    return `
      ${state.mode === 'autopilot' ? `
        <div class="st-action-banner" style="margin-bottom:10px;">
          <span>🤖 <strong>Demostración Completa de los 7 Lentes por IA:</strong> Analiza automáticamente <strong>${esc(state.passageRef)}</strong> en los 7 Lentes.</span>
          <button type="button" class="st-btn success st-sm" onclick="MarkupStudio.runFullAiAutopilot()" ${aiBusy ? 'disabled' : ''}>${aiBusy ? '⏳ Procesando…' : '▶ Ejecutar Demo 7 Lentes con IA'}</button>
        </div>
      ` : ''}
      ${noticeHtml}
      ${(() => {
        const allLensArrows = getAllArrowsForCurrentLens();
        const visArrows = getVisibleArrowsForCurrentStep();
        const activeFilterTag = curLens ? getActiveBrushFilterTag(curLens) : null;
        const activeFilterMeta = activeFilterTag ? MK.getTagMeta(activeFilterTag) : null;
        const mkArrowTipHtml = arrowMode
          ? (arrowSource
              ? `↗ <strong>Modo Flecha${activeFilterMeta ? ` (${activeFilterMeta.icon} ${esc(activeFilterMeta.label)})` : ''}:</strong> Origen <strong>«${esc(arrowSource.word)}»</strong> (v.${esc(arrowSource.verse)}) → haz clic en la palabra <strong>DESTINO</strong> <button type="button" class="st-btn secondary st-xs" style="margin-left:6px;" onclick="MarkupStudio.cancelArrowSource()">Cancelar</button>`
              : `↗ <strong>Modo Flecha activo${activeFilterMeta ? ` (${activeFilterMeta.icon} ${esc(activeFilterMeta.label)})` : ''}:</strong> haz clic en la palabra <strong>ORIGEN</strong> y luego en la palabra <strong>DESTINO</strong> para conectarlas con una flecha curva. <button type="button" class="st-btn secondary st-xs" style="margin-left:6px;" onclick="MarkupStudio.toggleArrowMode()">Salir</button>`)
          : (curLens
              ? `<strong>${curLens.icon} ${esc(curLens.name)}:</strong> <strong>Clic</strong> = palabra · <strong>Shift+Clic</strong> = frase completa · <strong>↗ Flecha</strong> = conectar palabras · <strong>Clic derecho</strong> → Strong/Nota.`
              : '⚡ <strong>Vista Integral:</strong> Enciende/apaga lentes arriba · <strong>Clic</strong> o <strong>Shift+Clic</strong> con un pincel rápido · <strong>↗ Flecha</strong> para conectar palabras.');

        const mkArrowsCollapsed = Boolean(state.arrowsPanelCollapsed);
        const mkArrowsPanelHtml = `
          <div class="st-card mp-arrows-card ${mkArrowsCollapsed ? 'is-collapsed' : ''}" style="margin-top:10px;">
            <div class="mp-arrows-card-head">
              <button type="button" class="mp-arrows-title-toggle" onclick="MarkupStudio.toggleArrowsPanelCollapsed()" title="${mkArrowsCollapsed ? 'Desplegar panel de Conexiones y Flechas' : 'Ocultar panel de Conexiones y Flechas'}">
                <span class="mp-arrows-chevron" aria-hidden="true">${mkArrowsCollapsed ? '▸' : '▾'}</span>
                <h4 style="margin:0;">🔗 Conexiones y Flechas ${curLens ? `(${esc(curLens.shortTitle)})` : '(Vista Integral)'} <span class="st-meta-chip">${visArrows.length}${activeFilterTag && allLensArrows.length !== visArrows.length ? ` / ${allLensArrows.length}` : ''}</span>${activeFilterMeta ? ` <span class="st-meta-chip" style="border-color:${activeFilterMeta.color}88;color:${activeFilterMeta.color};">${activeFilterMeta.icon} ${esc(activeFilterMeta.label)}</span>` : ''}</h4>
              </button>
              <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                ${(!mkArrowsCollapsed && visArrows.length && curLens) ? `<button type="button" class="st-btn secondary st-xs" onclick="MarkupStudio.sendAllArrowsToNotebook('${curLens.id}')" title="Insertar las anotaciones de estas flechas en el cuaderno sin duplicar">📥 Al cuaderno</button>` : ''}
                ${visArrows.length ? `<button type="button" class="st-btn secondary st-xs" onclick="MarkupStudio.toggleShowArrows()">${showArrows ? '🙈 Ocultar trazos' : '👁️ Ver trazos'}</button>` : ''}
                <button type="button" class="st-btn ${arrowMode ? 'primary' : 'secondary'} st-xs" onclick="MarkupStudio.toggleArrowMode()">${arrowMode ? '✓ Modo Flecha Activo' : '↗ Nueva flecha'}</button>
                <button type="button" class="st-btn secondary st-xs mp-arrows-toggle-btn" onclick="MarkupStudio.toggleArrowsPanelCollapsed()" title="${mkArrowsCollapsed ? 'Desplegar Conexiones y Flechas' : 'Ocultar Conexiones y Flechas'}">${mkArrowsCollapsed ? '▸ Desplegar' : '▾ Ocultar'}</button>
              </div>
            </div>
            ${mkArrowsCollapsed ? '' : `
            <div class="mp-arrows-card-body">
            <div style="font-size:0.75rem;opacity:0.78;margin-bottom:8px;">Usa <strong>⇄</strong> (sentido), <strong>↔</strong> (doble punta), <strong>⤿</strong> (lado del arco) o <strong>↳ Cuaderno</strong> para pasar tu nota al cuaderno sin duplicar.</div>
            ${visArrows.length ? `
              <div class="mk-findings-list">
                ${visArrows.map(a => {
                  const rel = getMkArrowRelMeta(a.relId);
                  const isActA = selectedArrowId === a.id;
                  const sym = a.bidir ? '⟷' : '⟶';
                  return `
                    <div class="mk-finding-row mp-arrow-row ${isActA ? 'active' : ''}" style="border-left:4px solid ${rel.color};">
                      <button type="button" class="mp-arrow-pair-btn" onclick="MarkupStudio.selectArrow('${esc(a.id)}')" title="Resaltar esta flecha en el texto">
                        <span class="mp-arrow-v">v.${esc(a.fromVerse)}</span> «${esc(a.fromWord)}»
                        <span class="mp-arrow-sym" style="color:${rel.color};">${sym}</span>
                        <span class="mp-arrow-v">v.${esc(a.toVerse)}</span> «${esc(a.toWord)}»
                      </button>
                      <select class="st-sel mk-fd-tag-sel" style="border-color:${rel.color};color:${rel.color};font-weight:700;" onchange="MarkupStudio.updateArrow('${esc(a.id)}', 'relId', this.value)">
                        ${MK_ARROW_RELATIONS.map(r => `<option value="${r.id}" ${a.relId === r.id ? 'selected' : ''}>${esc(r.label)}</option>`).join('')}
                      </select>
                      <input type="text" id="mk-arrow-note-${esc(a.id)}" class="st-input mk-fd-note" value="${esc(a.note)}" placeholder="Anotación sobre esta conexión…" onchange="MarkupStudio.updateArrow('${esc(a.id)}', 'note', this.value)" />
                      <button type="button" class="st-btn secondary st-xs" onclick="MarkupStudio.flipArrow('${esc(a.id)}')" title="Invertir origen y destino (A ⟶ B ↔ B ⟶ A)">⇄</button>
                      <button type="button" class="st-btn ${a.bidir ? 'primary' : 'secondary'} st-xs" onclick="MarkupStudio.toggleArrowBidir('${esc(a.id)}')" title="Alternar flecha simple (⟶) / doble punta (⟷)">↔</button>
                      <button type="button" class="st-btn secondary st-xs" onclick="MarkupStudio.flipArrowCurve('${esc(a.id)}')" title="Cambiar lado de la curva (arriba/abajo o izq./der.)">⤿</button>
                      ${curLens ? `<button type="button" class="st-btn ${a.inNotebook ? 'success' : 'secondary'} st-xs" onclick="MarkupStudio.sendArrowToNotebook('${esc(a.id)}')" title="${a.inNotebook ? 'Ya agregada al cuaderno (clic para verificar)' : 'Agregar esta anotación al Cuaderno del Lente'}">${a.inNotebook ? '✓' : '↳ Cuaderno'}</button>` : ''}
                      <button type="button" class="st-btn secondary st-xs" onclick="MarkupStudio.deleteArrow('${esc(a.id)}')" title="Eliminar flecha">✕</button>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : `<div style="font-size:0.78rem;opacity:0.74;padding:4px 2px;">${activeFilterTag && allLensArrows.length > 0 ? `No hay flechas para <strong>${esc(activeFilterMeta ? activeFilterMeta.label : activeFilterTag)}</strong> (tienes ${allLensArrows.length} en otros pinceles de este Lente). Pulsa <strong>👁️ Ver todos</strong> para verlas.` : `Aún no hay flechas en ${curLens ? esc(curLens.shortTitle) : 'esta vista'}. Pulsa <strong>↗ Flecha</strong> arriba (o clic derecho sobre una palabra → <em>Conectar con otra palabra</em>).`}</div>`}
            </div>
            `}
          </div>
        `;

        return `
      <div class="st-canvas-toolbar st-exec-canvas-bar">
        <div class="st-canvas-tip">${mkArrowTipHtml}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;flex-shrink:0;">
          <button type="button" class="st-btn secondary st-sm" onclick="MarkupStudio.runOfflineReview()">✅ Revisar (Offline)</button>
          ${(state.mode !== 'offline' || aiReady) ? `
            <button type="button" class="st-btn secondary st-sm" onclick="MarkupStudio.askAiCoach('hint')" ${aiBusy ? 'disabled' : ''}>💡 Pista IA</button>
            <button type="button" class="st-btn primary st-sm" onclick="MarkupStudio.askAiCoach('review')" ${aiBusy ? 'disabled' : ''}>${aiBusy ? '⏳…' : '🧑‍🏫 Evaluar IA'}</button>
          ` : ''}
        </div>
      </div>
      ${curLens && curLens.id === 'context' ? `
        <div class="mk-ctx-summary-box before">
          <label class="mk-ctx-sum-lbl">⬅ Resumen del Contexto Precedente (lo que viene antes del pasaje):</label>
          <textarea rows="2" class="st-input" placeholder="Resume en 1–3 oraciones el capítulo o párrafo inmediatamente anterior (estilo Show Context Summaries de Biblearc)…"
            onchange="MarkupStudio.setContextSummary('before', this.value)">${esc(state.contextBefore || '')}</textarea>
        </div>
      ` : ''}
      <div id="mk-canvas-wrap" class="st-canvas-box mk-canvas mp-canvas-wrap ${arrowMode ? 'mp-arrow-mode' : ''}" onclick="MarkupStudio.clearCanvasSelection()">
        <svg id="mk-arrows-svg" class="mp-arrows-svg" aria-hidden="true"></svg>
        <div class="mp-verses-layer">${versesHtml}</div>
      </div>
      ${curLens && curLens.id === 'context' ? `
        <div class="mk-ctx-summary-box after">
          <label class="mk-ctx-sum-lbl">➡ Resumen del Contexto Posterior (lo que viene después del pasaje):</label>
          <textarea rows="2" class="st-input" placeholder="Resume en 1–3 oraciones el capítulo o párrafo inmediatamente siguiente…"
            onchange="MarkupStudio.setContextSummary('after', this.value)">${esc(state.contextAfter || '')}</textarea>
        </div>
      ` : ''}
      ${registryHtml}
      ${mkArrowsPanelHtml}
      ${notebookHtml}
        `;
      })()}
    `;
  }

  function renderRightPanel(stepInfo) {
    const scan = getCachedOfflineScan();
    const curLens = state.currentStep >= 1 && state.currentStep <= 7 ? MK.getLensByNum(state.currentStep) : null;
    const aiReady = getGlobalAiSettings().ready;

    let body = '';
    if (state.rightTab === 'diag') {
      // Diagnóstico Offline específico del Lente Activo
      if (state.currentStep >= 1) {
        let radarHtml = '';
        if (!curLens || curLens.id === 'attention' || curLens.id === 'topics') {
          const targetTag = (curLens && curLens.id === 'topics') ? 'top_core' : 'att_rep';
          radarHtml += `
            <div class="st-diag-summary">
              <strong style="font-size:0.8rem;">🔁 Palabras repetidas detectadas (clic para marcar todas):</strong>
              <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:6px;">
                ${scan.repeated.length ? scan.repeated.slice(0, 12).map(r => `
                  <button type="button" class="st-chip-link" onclick="MarkupStudio.markAllOccurrencesOfWord('${esc(r.word)}', '${targetTag}')" title="Marcar las ${r.count} apariciones de «${esc(r.word)}»">
                    ${esc(r.word)} <strong>(${r.count}×)</strong>
                  </button>
                `).join('') : '<span style="font-size:0.78rem;opacity:0.75;">Sin repeticiones exactas ≥ 2 en este fragmento.</span>'}
              </div>
            </div>
          `;
        }
        if (curLens && curLens.id === 'questions') {
          radarHtml += `
            <div class="st-diag-summary">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;">
                <strong style="font-size:0.8rem;">❓ Preguntas inductivas sugeridas:</strong>
                ${scan.suggestedQuestions.length ? `<button type="button" class="st-btn primary st-xs" onclick="MarkupStudio.applyOfflineAutoScan('questions', false)">✓ Pre-marcar</button>` : ''}
              </div>
              <div style="display:flex;flex-direction:column;gap:6px;margin-top:6px;">
                ${scan.suggestedQuestions.map(sq => `
                  <div class="st-gram-hit" style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
                    <div style="font-size:0.78rem;"><strong>${esc(sq.type)}:</strong> ${esc(sq.text)}</div>
                    <button type="button" class="st-btn primary st-xs" onclick="MarkupStudio.addQuestion('${esc(sq.text)}', '${esc(sq.type)}', '${esc(sq.verse || state.verses[0]?.verse || '1')}', '${esc(sq.word || '')}')">+</button>
                  </div>
                `).join('')}
              </div>
            </div>
          `;
        }
        if (curLens && ['attention', 'topics', 'commands', 'context', 'transitions', 'theology'].includes(curLens.id)) {
          const fullList = (scan.hits[curLens.id] || []).filter(h => !h.isCont);
          const list = fullList.slice(0, 14);
          radarHtml += `
            <div class="st-diag-summary" style="margin-top:8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;">
                <strong style="font-size:0.8rem;">${curLens.icon} Pistas detectadas (${fullList.length}):</strong>
                ${list.length ? `<button type="button" class="st-btn primary st-xs" onclick="MarkupStudio.applyOfflineAutoScan('${curLens.id}', false)">✓ Pre-marcar</button>` : ''}
              </div>
              ${list.length ? `
                <div style="display:flex;flex-direction:column;gap:4px;max-height:210px;overflow-y:auto;">
                  ${list.map(h => {
                    const tm = MK.getTagMeta(h.tagId);
                    return `<div class="st-gram-hit" style="font-size:0.77rem;">
                      <span class="st-v-tag">v.${esc(h.verse)}</span>
                      <strong style="color:${tm ? tm.color : 'inherit'};">${tm ? tm.icon : ''} «${esc(h.word)}»</strong> — ${esc(h.detail)}
                    </div>`;
                  }).join('')}
                </div>
              ` : `<div style="font-size:0.78rem;opacity:0.78;">No se detectaron pistas automáticas obvias en este lente; marca manualmente frases en el texto o añade una fila abajo.</div>`}
            </div>
          `;
        }

        body += `
          <div class="st-side-box highlight st-diag-card">
            <div class="st-diag-head">
              <span class="st-diag-kicker">Escáner Offline · ${curLens ? esc(curLens.shortTitle) : '7 Lentes'}</span>
              <span class="st-meta-chip ok">100% Local</span>
            </div>
            ${radarHtml}
          </div>
        `;
      }

      body += `
        <div class="st-side-box">
          <h4 style="margin:0 0 6px;">${esc(stepInfo.title)}</h4>
          <p style="font-size:0.82rem;margin:0 0 8px;">${esc(stepInfo.goal)}</p>
          <div style="font-size:0.79rem;font-weight:700;margin-bottom:4px;">📏 Reglas clave del Curso EQUIP:</div>
          <ul style="margin:0 0 10px;padding-left:18px;font-size:0.8rem;">
            ${(stepInfo.goldenRules || []).map(r => `<li style="margin-bottom:4px;">${esc(r)}</li>`).join('')}
          </ul>
          <div style="font-size:0.79rem;font-weight:700;margin-bottom:5px;">🔗 Repasar en Curso EQUIP Markup (Paso 1.4):</div>
          <div style="display:flex;flex-wrap:wrap;gap:5px;">
            ${(stepInfo.lessonLinks || []).map(lk => `
              <button type="button" class="st-chip-link" onclick="MarkupStudio.jumpToCourseStep(${lk.lessonId}, '${lk.stepNum}')">📖 ${esc(lk.label)}</button>
            `).join('')}
          </div>
        </div>
      `;
    } else if (state.rightTab === 'lexicon') {
      const selVerse = state.selectedToken ? state.selectedToken.verse : (state.verses[0] ? state.verses[0].verse : '1');
      const vObj = state.verses.find(x => x.verse === selVerse) || state.verses[0];
      const words = vObj ? String(vObj.text || '').split(/\s+/).map(Engine.cleanWord).filter(Boolean) : [];
      const quickHits = (inlineGrammarQuery.trim() && window.ExegesisGrammarDB)
        ? window.ExegesisGrammarDB.search(inlineGrammarQuery).slice(0, 5)
        : [];
      const accOpen = (k, def) => (window.EBIConcordance && window.EBIConcordance.isAccOpen) ? window.EBIConcordance.isAccOpen(k, def) : (def ? 'open' : '');

      body += `
        <div id="ebi-side-acc-root-markup" class="ebi-side-acc-root">
          ${window.EBIConcordance && window.EBIConcordance.renderSideToolbar ? window.EBIConcordance.renderSideToolbar('markup') : ''}
          <details class="ebi-acc-panel" data-acc-key="grammar" ${accOpen('grammar', false)} ontoggle="window.EBIConcordance && EBIConcordance.onAccToggle(this,'grammar')">
            <summary class="ebi-acc-summary">
              <span class="ebi-acc-title">🔎 1. Búsqueda Gramatical</span>
              ${quickHits.length ? `<span class="ebi-acc-badge accent">${quickHits.length}</span>` : ''}
            </summary>
            <div class="ebi-acc-body">
              <div style="display:flex;justify-content:flex-end;margin-bottom:5px;">
                <button type="button" class="st-link-btn" onclick="MarkupStudio.analyzeWordInGrammarTab('${esc(inlineGrammarQuery)}')">↗ Catálogo</button>
              </div>
              <input type="text" id="mk-inline-gram-inp" class="st-input" style="font-size:0.8rem;padding:6px 8px;" value="${esc(inlineGrammarQuery)}"
                placeholder="Ej: pero, porque, para que, διά, imperativo…" oninput="MarkupStudio.onInlineGrammarSearch(this.value)" />
              ${quickHits.length ? `<div style="margin-top:8px;max-height:170px;overflow-y:auto;">
                ${quickHits.map(h => `<div class="st-gram-hit"><strong>${esc(h.title)}</strong><div>${esc(h.description || h.basicMeaning || '')}</div></div>`).join('')}
              </div>` : ''}
            </div>
          </details>
          ${window.EBIConcordance && window.EBIConcordance.renderComparePlaceholder
            ? window.EBIConcordance.renderComparePlaceholder('markup', state.bibleMeta ? state.bibleMeta.bookName : '', state.bibleMeta ? state.bibleMeta.chapter : '', selVerse)
            : ''}
          <details class="ebi-acc-panel" data-acc-key="logos" ${accOpen('logos', false)} ontoggle="window.EBIConcordance && EBIConcordance.onAccToggle(this,'logos')">
            <summary class="ebi-acc-summary">
              <span class="ebi-acc-title">🌐 3. Strong e Interlineal (LogosKlogos · v.${esc(selVerse)})</span>
              <span class="ebi-acc-badge">${Math.min(words.length, 24)}</span>
            </summary>
            <div class="ebi-acc-body">
              <div style="display:flex;justify-content:flex-end;margin-bottom:6px;">
                <button type="button" class="st-link-btn" onclick="MarkupStudio.openChapterInterlinear()">📖 Interlineal Cap.</button>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:4px;">
                ${words.slice(0, 24).map(w => `<button type="button" class="st-chip-link" onclick="MarkupStudio.openWordStrong('${esc(w)}')" title="Clic: Strong externo en LogosKlogos">🔍 ${esc(w)}</button>`).join('')}
              </div>
            </div>
          </details>
          ${window.EBIConcordance ? window.EBIConcordance.renderInlinePlaceholder('markup') : ''}
        </div>
      `;
    } else {
      body += `<div class="st-side-box">`;
      if (state.feedback) {
        body += `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;">
            <strong style="font-size:0.84rem;">${state.feedback.source === 'ai' ? '🤖 Tutor IA Markup' : '🧭 Revisor Local Offline'}</strong>
            <div style="display:flex;align-items:center;gap:6px;">
              ${Object.keys(reviewWarnKeys).length ? `<button type="button" class="st-btn secondary st-xs" onclick="MarkupStudio.clearReviewHighlights()">✕ Quitar avisos</button>` : ''}
              <span style="font-size:0.75rem;color:${state.feedback.ok ? '#16a34a' : '#d97706'};font-weight:700;">${state.feedback.ok ? '✓ Listo' : 'Observaciones'}</span>
            </div>
          </div>
          <div style="font-size:0.82rem;white-space:pre-line;margin-bottom:8px;">${esc(state.feedback.summary)}</div>
          ${(state.feedback.items || []).map(it => `
            <div class="st-fb-item ${esc(it.level || 'tip')}">
              <div>${it.level === 'ok' ? '✅' : (it.level === 'warn' ? '⚠️' : '💡')} ${esc(it.message)}</div>
              ${it.lessonLink ? `<button type="button" class="st-link-btn" onclick="MarkupStudio.jumpToCourseStep(${it.lessonLink.lessonId}, '${it.lessonLink.stepNum}')">📖 ${esc(it.lessonLink.label)}</button>` : ''}
            </div>
          `).join('')}
        `;
      } else {
        body += `<p style="font-size:0.82rem;opacity:0.85;margin:0;">Pulsa <strong>«✅ Revisar (Offline)»</strong>${aiReady ? ' o <strong>«🧑‍🏫 Evaluar IA»</strong>' : ''} para evaluar tus observaciones en este Lente.</p>`;
      }
      body += `</div>
        <div class="st-side-box">
          <h4 style="margin:0 0 6px;font-size:0.86rem;">💬 Preguntar al Tutor de Markup</h4>
          <div class="st-chat-list">
            ${state.tutorChat.length === 0 ? `<div style="font-size:0.78rem;opacity:0.78;">Ej.: «¿Cuál es la diferencia entre observación e interpretación en el v. 7?»</div>` : ''}
            ${state.tutorChat.slice(-6).map(m => `<div class="st-chat-msg ${m.role === 'user' ? 'usr' : 'bot'}"><strong>${m.role === 'user' ? 'Tú:' : 'Tutor:'}</strong> ${esc(m.text)}</div>`).join('')}
          </div>
          <div style="display:flex;gap:6px;margin-top:8px;">
            <input type="text" id="mk-tutor-q" class="st-input" placeholder="Escribe tu duda sobre los 7 Lentes…" style="flex:1;font-size:0.81rem;"
              onkeydown="if(event.key==='Enter') MarkupStudio.sendTutorQuestion()" />
            <button type="button" class="st-btn primary st-sm" onclick="MarkupStudio.sendTutorQuestion()" ${aiBusy ? 'disabled' : ''}>Enviar</button>
          </div>
        </div>
      `;
    }

    return `
      <div class="st-side-tabs">
        <button type="button" class="st-side-tab ${state.rightTab === 'diag' ? 'active' : ''}" onclick="MarkupStudio.setRightTab('diag')">🧠 Diagnóstico</button>
        <button type="button" class="st-side-tab ${state.rightTab === 'lexicon' ? 'active' : ''}" onclick="MarkupStudio.setRightTab('lexicon')">🔎 Léxico</button>
        <button type="button" class="st-side-tab ${state.rightTab === 'tutor' ? 'active' : ''}" onclick="MarkupStudio.setRightTab('tutor')">🧑‍🏫 Tutor</button>
      </div>
      ${body}
    `;
  }

  function renderCtxMenu() {
    if (!ctxState) return '';
    return `
      <div class="st-ctx-backdrop" onclick="MarkupStudio.closeCtxMenu()">
        <div class="st-ctx-menu" style="left:${ctxState.x}px;top:${ctxState.y}px;" onclick="event.stopPropagation()">
          <div class="st-ctx-head">«${esc(ctxState.word)}» · v.${esc(ctxState.verse)}</div>
          <div class="st-ctx-colors">
            ${MK.LENSES.map(l => `<button type="button" class="st-ctx-dot" style="background:${l.color};" title="${esc(l.name)}"
              onclick="MarkupStudio.toggleWordTag(${ctxState.vIdx}, ${ctxState.wIdx}, '${l.tags[0].id}'); MarkupStudio.closeCtxMenu();"></button>`).join('')}
            <button type="button" class="st-ctx-dot eraser" title="Quitar marcas" onclick="MarkupStudio.toggleWordTag(${ctxState.vIdx}, ${ctxState.wIdx}, 'eraser'); MarkupStudio.closeCtxMenu();">✕</button>
          </div>
          <button type="button" class="st-ctx-item" onclick="MarkupStudio.addQuestion('¿Qué significa «${esc(ctxState.word)}» en el v.${esc(ctxState.verse)}?', '¿Qué significa?', '${esc(ctxState.verse)}', '${esc(ctxState.word)}'); MarkupStudio.closeCtxMenu(); MarkupStudio.goToStep(2);">❓ Crear Pregunta sobre «${esc(ctxState.word)}»</button>
          <button type="button" class="st-ctx-item" onclick="MarkupStudio.startArrowFromContext(${ctxState.vIdx}, ${ctxState.wIdx}, '${esc(ctxState.verse)}', '${esc(ctxState.word)}')">↗ Conectar con otra palabra (Flecha)…</button>
          <button type="button" class="st-ctx-item" onclick="MarkupStudio.openWordNoteModal(${ctxState.vIdx}, ${ctxState.wIdx}, '${esc(ctxState.verse)}', '${esc(ctxState.word)}')">📝 Nota de observación en esta palabra</button>
          <div class="st-ctx-sep"></div>
          <button type="button" class="st-ctx-item" onclick="MarkupStudio.openConcordanceInLexicon('${esc(ctxState.word)}', '${esc(ctxState.verse)}')">📖 Concordancia &amp; Strong aquí (Léxico)</button>
          <button type="button" class="st-ctx-item" onclick="MarkupStudio.openWordStrong('${esc(ctxState.word)}')">🔍 Buscar Strong (LogosKlogos)</button>
          <button type="button" class="st-ctx-item" onclick="MarkupStudio.openChapterInterlinear()">📖 Ver capítulo en Interlineal</button>
          <button type="button" class="st-ctx-item" onclick="MarkupStudio.analyzeWordInGrammarTab('${esc(ctxState.word)}')">🔎 Analizar en Búsqueda Gramatical</button>
          ${(window.EBILinguisticsHybrid && typeof window.EBILinguisticsHybrid.isAdmin === 'function' && window.EBILinguisticsHybrid.isAdmin()) ? `
            <div class="st-ctx-sep"></div>
            <button type="button" class="st-ctx-item ebi-ctx-admin-item" onclick="MarkupStudio.closeCtxMenu(); EBILinguisticsHybrid.openQuickTeachModal('${esc(ctxState.word)}', 'sustantivo', '${esc(state.passageRef || '')} v.${esc(ctxState.verse)}')">🧠 Enseñar «${esc(ctxState.word)}» al motor offline…</button>
          ` : ''}
        </div>
      </div>
    `;
  }

  function renderNoteModal() {
    if (!noteModalState) return '';
    return `
      <div class="st-modal-backdrop" onclick="MarkupStudio.closeNoteModal()">
        <div class="st-modal" style="max-width:440px;" onclick="event.stopPropagation()">
          <h4 style="margin-top:0;">📝 Nota de Observación sobre «${esc(noteModalState.word)}» (v.${esc(noteModalState.verse)})</h4>
          <textarea id="mk-word-note-inp" class="st-input" rows="4" placeholder="Anota una observación concreta, repetición, metáfora o vínculo contextual…">${esc(noteModalState.text)}</textarea>
          <div style="display:flex;justify-content:space-between;gap:8px;margin-top:12px;">
            ${noteModalState.text ? `<button type="button" class="st-btn secondary st-sm" style="color:#dc2626;" onclick="MarkupStudio.saveWordNote(true)">🗑️ Eliminar</button>` : '<span></span>'}
            <div style="display:flex;gap:8px;">
              <button type="button" class="st-btn secondary st-sm" onclick="MarkupStudio.closeNoteModal()">Cancelar</button>
              <button type="button" class="st-btn primary st-sm" onclick="MarkupStudio.saveWordNote(false)">Guardar</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderSavedModal() {
    const list = getSavedList();
    return `
      <div class="st-modal-backdrop" onclick="MarkupStudio.closeSavedModal()">
        <div class="st-modal" onclick="event.stopPropagation()">
          <h3 style="margin-top:0;">📂 Mis Estudios de Markup Guardados</h3>
          ${list.length === 0 ? `<p style="font-size:0.88rem;opacity:0.8;">Aún no has guardado estudios de Markup.</p>` : `
            <div style="max-height:300px;overflow-y:auto;">
              ${list.map(it => `
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px;border-bottom:1px solid rgba(148,163,184,0.25);">
                  <div><strong>${esc(it.passageRef)}</strong><div style="font-size:0.76rem;opacity:0.75;">${esc(it.date)}</div></div>
                  <div style="display:flex;gap:6px;">
                    <button type="button" class="st-btn primary st-xs" onclick="MarkupStudio.loadSavedStudy('${esc(it.id)}')">Abrir</button>
                    <button type="button" class="st-btn secondary st-xs" onclick="MarkupStudio.deleteSavedStudy('${esc(it.id)}')">✕</button>
                  </div>
                </div>
              `).join('')}
            </div>
          `}
          <div style="display:flex;justify-content:space-between;margin-top:14px;">
            <button type="button" class="st-btn success st-sm" onclick="MarkupStudio.saveCurrentToList()">💾 Guardar estudio actual</button>
            <button type="button" class="st-btn secondary st-sm" onclick="MarkupStudio.closeSavedModal()">Cerrar</button>
          </div>
        </div>
      </div>
    `;
  }

  function render() {
    const root = getRootEl();
    if (!root) return;
    const aiReady = getGlobalAiSettings().ready;
    const markCount = Object.keys(state.marks).length;
    const stepInfo = state.currentStep === 8
      ? {
          title: 'Vista Integral de los 7 Lentes (Markup Completo)',
          goal: 'Superpón los 7 Lentes en un mismo pasaje para ver cómo las repeticiones, preguntas, mandatos, transiciones y teología convergen en la Idea Central.',
          goldenRules: [
            'Usa los interruptores superiores para encender o apagar cualquiera de los 7 Lentes.',
            'Cuando termines tu observación, pulsa «📐 Llevar a Fraseo DIALS» para pasar al Paso 2.'
          ],
          lessonLinks: [
            { lessonId: 10, stepNum: '10.2', label: 'L10 Teología' },
            { lessonId: 11, stepNum: '11.1', label: 'L11 Proyecto Final' }
          ]
        }
      : (MK.STEPS[state.currentStep] || MK.STEPS[0]);

    root.innerHTML = `
      <div class="st-shell st-exec" onclick="if(!event.target.closest('.st-dropdown')) MarkupStudio.closeExportMenu()">
        <div class="st-header st-exec-header">
          <div class="st-exec-title">
            <div class="st-kicker">Módulo 2 · Estudio Markup · Los 7 Lentes · Strong · Notas</div>
            <h3 class="st-main-title">${window.EBIIcons ? EBIIcons.svg('scan-eye', 19) : ''} ${esc(state.passageRef)}</h3>
            <div class="st-sub-meta">
              <span class="st-meta-chip">${state.verses.length} versículo${state.verses.length === 1 ? '' : 's'}</span>
              <span class="st-meta-chip">${markCount} marca${markCount === 1 ? '' : 's'}</span>
              <span class="st-meta-chip">${(state.findings || []).length} hallazgo${(state.findings || []).length === 1 ? '' : 's'}</span>
              <span class="st-meta-chip">${state.questions.length} pregunta${state.questions.length === 1 ? '' : 's'}</span>
              <span class="st-meta-chip ok">Motor 7 Lentes Pro</span>
            </div>
          </div>
          <div class="st-exec-right">
            <div class="st-seg" role="tablist" aria-label="Modo de estudio Markup">
              <button type="button" class="st-seg-btn ${state.mode === 'offline' ? 'active' : ''}" onclick="MarkupStudio.setMode('offline')">${window.EBIIcons ? EBIIcons.svg('compass', 13) : ''} Modo A · Offline</button>
              <button type="button" class="st-seg-btn ${state.mode === 'copilot' ? 'active' : ''}" onclick="MarkupStudio.setMode('copilot')">${window.EBIIcons ? EBIIcons.svg('users', 13) : ''} B1 · Co-piloto IA</button>
              <button type="button" class="st-seg-btn ${state.mode === 'autopilot' ? 'active' : ''}" onclick="MarkupStudio.setMode('autopilot')">${window.EBIIcons ? EBIIcons.svg('bot', 13) : ''} B2 · Demo IA</button>
            </div>
            <div class="st-top-controls">
              <button type="button" class="st-icon-btn" onclick="MarkupStudio.undo()" ${undoStack.length ? '' : 'disabled'} title="Deshacer">↶</button>
              <div class="st-dropdown ${exportMenuOpen ? 'open' : ''}">
                <button type="button" class="st-btn primary st-sm" onclick="event.stopPropagation(); MarkupStudio.toggleExportMenu()" ${exportBusy ? 'disabled' : ''}>${window.EBIIcons ? EBIIcons.svg('upload', 13) : ''} Exportar ▾</button>
                ${exportMenuOpen ? `
                  <div class="st-dropdown-menu" onclick="event.stopPropagation(); MarkupStudio.closeExportMenu()">
                    <button type="button" onclick="MarkupStudio.exportDocument('png')">📸 Imagen PNG (7 Lentes)</button>
                    <button type="button" onclick="MarkupStudio.exportDocument('pdf-portrait')">📄 PDF Vertical (A4)</button>
                    <button type="button" onclick="MarkupStudio.exportDocument('pdf-landscape')">📄 PDF Horizontal (A4)</button>
                    <button type="button" onclick="MarkupStudio.copyPlainReport()">📋 Copiar como texto</button>
                    <button type="button" onclick="MarkupStudio.exportJson()">⬇ Archivo JSON</button>
                    <div class="st-dropdown-sep"></div>
                    <button type="button" onclick="MarkupStudio.sendToPhrasingStudio()">📐 Llevar pasaje a Fraseo DIALS →</button>
                    <button type="button" onclick="MarkupStudio.sendToMainAiAssistant()">🧠 Enviar al Asistente IA 5 Etapas</button>
                  </div>
                ` : ''}
              </div>
              <button type="button" class="st-btn secondary st-sm" onclick="MarkupStudio.openSavedModal()" title="Estudios guardados en la caché de este navegador">${window.EBIIcons ? EBIIcons.svg('database', 13) : ''} En navegador (${getSavedList().length})</button>
              <button type="button" class="st-btn secondary st-sm" onclick="MarkupStudio.jumpToCourseStep(1, '1.1')" title="Ir al Curso Oficial EQUIP de Markup (11 Lecciones)">${window.EBIIcons ? EBIIcons.svg('graduation-cap', 14) : ''} Curso</button>
              <button type="button" class="st-btn secondary st-sm mesa-danger-btn" onclick="if(window.EBIStudiesStore) EBIStudiesStore.clearCurrentTab('mesa-markup')" title="Borrar únicamente este módulo (Markup)">${window.EBIIcons ? EBIIcons.svg('eraser', 13) : ''} Borrar módulo</button>
              <button type="button" class="st-btn secondary st-sm" onclick="if(window.selectMainSection) window.selectMainSection('configGeneral')" title="${esc(getGlobalAiSettings().label || 'Configurar API Key Global')}">
                ${window.EBIIcons ? EBIIcons.svg('settings', 13) : ''} <span class="st-ai-dot ${aiReady ? 'on' : ''}"></span>${aiReady ? (getGlobalAiSettings().apiMode === 'paid' ? 'Activa (Pago)' : 'Activa (Global)') : 'Solo Offline'}
              </button>
            </div>
          </div>
        </div>

        ${window.EBIWorkspaceBridge ? window.EBIWorkspaceBridge.renderFlowBar('markup') : ''}

        <div class="st-stepper st-pipeline mk-pipeline">
          ${MK.STEPS.map(s => {
            const done = s.num > 0 && getStepDone(s.num);
            const lbl = s.shortTitle.replace(/^\d+\.\s*/, '');
            return `
              <button type="button" class="st-step-tab ${state.currentStep === s.num ? 'active' : ''} ${done ? 'done' : ''}"
                onclick="MarkupStudio.goToStep(${s.num})" title="${esc(s.title)}">
                <span class="st-step-num">${done && state.currentStep !== s.num ? '✓' : s.num}</span>
                <span class="st-step-lbl">${esc(lbl)}</span>
              </button>
            `;
          }).join('')}
          <button type="button" class="st-step-tab all-in-one ${state.currentStep === 8 ? 'active' : ''}" onclick="MarkupStudio.goToStep(8)">
            <span class="st-step-num">⚡</span><span class="st-step-lbl">Integral</span>
          </button>
        </div>

        ${renderLensRibbon()}

        <div class="st-workspace">
          <div class="st-main-col">
            ${state.currentStep === 0 ? renderStep0Setup() : renderCanvasAndNotebook()}
            ${state.currentStep > 0 ? `
              <div class="st-footer-nav">
                <button type="button" class="st-btn secondary" onclick="MarkupStudio.goToStep(${Math.max(0, state.currentStep - 1)})">← Lente anterior</button>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  ${state.currentStep >= 7 ? `<button type="button" class="st-btn success" onclick="MarkupStudio.sendToPhrasingStudio()">📐 Continuar a Fraseo DIALS (Paso 2) →</button>` : ''}
                  ${state.currentStep < 8 ? `<button type="button" class="st-btn primary" onclick="MarkupStudio.goToStep(${state.currentStep + 1})">${state.currentStep === 7 ? '⚡ Ir a Vista Integral →' : 'Siguiente Lente →'}</button>` : ''}
                </div>
              </div>
            ` : ''}
          </div>
          <aside class="st-side-col">${renderRightPanel(stepInfo)}</aside>
        </div>
        ${renderCtxMenu()}
        ${renderNoteModal()}
        ${state.savedModalOpen ? renderSavedModal() : ''}
      </div>
    `;
    if (state.rightTab === 'lexicon' && window.EBIConcordance) {
      window.EBIConcordance.paintInlineStudioWidget('markup');
    }
    if (state.currentStep >= 1) {
      requestAnimationFrame(drawMarkupArrowsOverlay);
    }
  }

  function drawMarkupArrowsOverlay() {
    const wrap = document.getElementById('mk-canvas-wrap');
    const svg = document.getElementById('mk-arrows-svg');
    if (!wrap || !svg) return;
    const arrows = getVisibleArrowsForCurrentStep();
    const removePop = () => {
      const oldPop = wrap.querySelector('#mk-arrow-popover');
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

    const defs = MK_ARROW_RELATIONS.map(r => `
      <marker id="mk-ah-${r.id}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
        <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="${r.color}" />
      </marker>
    `).join('');

    const paths = [];
    let selAnchor = null;
    arrows.forEach((a, idx) => {
      const elFrom = wrap.querySelector(`[data-mk-key="${a.fromKey}"]`);
      const elTo = wrap.querySelector(`[data-mk-key="${a.toKey}"]`);
      if (!elFrom || !elTo) return;

      const r1 = elFrom.getBoundingClientRect();
      const r2 = elTo.getBoundingClientRect();
      const rel = getMkArrowRelMeta(a.relId);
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
      const startMarker = a.bidir ? `marker-start="url(#mk-ah-${rel.id})"` : '';
      paths.push(`
        <g class="mp-arrow-grp ${isSel ? 'selected' : ''}">
          <path d="${d}" fill="none" stroke="transparent" stroke-width="15" class="mp-arrow-hit"
            onmouseenter="MarkupStudio.hoverArrowEndpoints('${esc(a.fromKey)}', '${esc(a.toKey)}', true)"
            onmouseleave="MarkupStudio.hoverArrowEndpoints('${esc(a.fromKey)}', '${esc(a.toKey)}', false)"
            onclick="event.stopPropagation(); MarkupStudio.selectArrow('${esc(a.id)}')">
            <title>${esc(tipTxt)} · Clic para editar o borrar (Supr)</title>
          </path>
          <path d="${d}" fill="none" stroke="${rel.color}" stroke-width="${isSel ? '3' : '2'}"
            stroke-linecap="round" opacity="${isSel ? '1' : '0.86'}" class="mp-arrow-vis"
            ${startMarker} marker-end="url(#mk-ah-${rel.id})" style="pointer-events:none;" />
        </g>
      `);
    });

    svg.innerHTML = `<defs>${defs}</defs>${paths.join('')}`;
    renderMarkupArrowPopover(wrap, selAnchor);
  }

  function renderMarkupArrowPopover(wrap, selAnchor) {
    const existing = wrap.querySelector('#mk-arrow-popover');
    if (!selAnchor || !selAnchor.arrow) {
      if (existing) existing.remove();
      return;
    }
    const { mx, my, arrow: a, rel } = selAnchor;
    const ro = isMarkupReadOnly();
    const sym = a.bidir ? '⟷' : '⟶';
    const pop = existing || document.createElement('div');
    pop.id = 'mk-arrow-popover';
    pop.className = `mp-arrow-pop${ro ? ' is-readonly' : ''}`;
    pop.style.setProperty('--ap-c', rel.color);
    pop.onclick = (ev) => ev.stopPropagation();

    if (ro) {
      pop.innerHTML = `
        <div class="mp-ap-head">
          <span class="mp-ap-pair"><span class="mp-ap-dot" style="background:${rel.color};"></span><span class="mp-ap-v">v.${esc(a.fromVerse)}</span> «${esc(a.fromWord)}» <strong style="color:${rel.color};">${sym}</strong> <span class="mp-ap-v">v.${esc(a.toVerse)}</span> «${esc(a.toWord)}»</span>
          <button type="button" class="mp-ap-close" onclick="MarkupStudio.clearCanvasSelection()" title="Cerrar (Esc)">✕</button>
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
          <button type="button" class="mp-ap-close" onclick="MarkupStudio.clearCanvasSelection()" title="Cerrar (Esc)">✕</button>
        </div>
        <div class="mp-ap-controls">
          <select class="st-sel mp-ap-sel" style="border-color:${rel.color};color:${rel.color};" onchange="MarkupStudio.updateArrow('${esc(a.id)}', 'relId', this.value)" title="Tipo de relación y color">
            ${MK_ARROW_RELATIONS.map(r => `<option value="${esc(r.id)}" ${a.relId === r.id ? 'selected' : ''}>${esc(r.label)}</option>`).join('')}
          </select>
          <div class="mp-ap-btns">
            <button type="button" class="mp-ap-btn" onclick="MarkupStudio.flipArrow('${esc(a.id)}')" title="Invertir dirección (A ⟶ B ↔ B ⟶ A)">⇄</button>
            <button type="button" class="mp-ap-btn ${a.bidir ? 'is-on' : ''}" onclick="MarkupStudio.toggleArrowBidir('${esc(a.id)}')" title="Alternar flecha doble (⟷)">↔</button>
            <button type="button" class="mp-ap-btn" onclick="MarkupStudio.flipArrowCurve('${esc(a.id)}')" title="Cambiar lado de la curva (arriba/abajo)">⤿</button>
            <button type="button" class="mp-ap-btn ${a.inNotebook ? 'is-ok' : ''}" onclick="MarkupStudio.sendArrowToNotebook('${esc(a.id)}')" title="${a.inNotebook ? 'Ya enviada al Cuaderno' : 'Enviar al Cuaderno sin duplicar'}">${a.inNotebook ? '✓' : '↳'}</button>
            <button type="button" class="mp-ap-btn is-del" onclick="MarkupStudio.deleteArrow('${esc(a.id)}')" title="Eliminar flecha (tecla Supr)">🗑️</button>
          </div>
        </div>
        <div class="mp-ap-note-row">
          <input type="text" id="mk-arrow-pop-note-${esc(a.id)}" class="st-input mp-ap-note" value="${esc(a.note || '')}"
            placeholder="Nota rápida (Enter para cerrar · Supr borra la flecha)…"
            oninput="MarkupStudio.updateArrow('${esc(a.id)}', 'note', this.value)"
            onkeydown="if(event.key==='Enter'||event.key==='Escape'){ event.preventDefault(); event.stopPropagation(); MarkupStudio.clearCanvasSelection(); }" />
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

  let mkArrowResizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(mkArrowResizeTimer);
    mkArrowResizeTimer = setTimeout(drawMarkupArrowsOverlay, 90);
  });

  function goToStep(n) {
    state.currentStep = Math.max(0, Math.min(8, Number(n) || 0));
    arrowMode = false;
    arrowSource = null;
    selectedArrowId = null;
    state.selectedToken = null;
    const lens = MK.getLensByNum(state.currentStep);
    if (lens && lens.tags && lens.tags[0]) {
      activeTagId = lens.tags[0].id;
      brushFilterMode = 'only';
    }
    state.feedback = null;
    lastScanNotice = null;
    pairingSourceId = null;
    saveStorage();
    render();
  }

  loadStorage();
  function warmOriginalMatcher() {
    if (window.EBIOriginalMatcher && typeof window.EBIOriginalMatcher.preparePassage === 'function' && state.verses && state.verses.length) {
      window.EBIOriginalMatcher.preparePassage(state.verses, state.bibleMeta, state.passageRef, () => {
        syncFindingsFromMarks();
        render();
      }).catch(() => {});
    }
  }

  function syncAfterRestore() {
    if (!Array.isArray(state.findings)) state.findings = [];
    if (!Array.isArray(state.mergeGroups)) state.mergeGroups = [];
    if (!Array.isArray(state.arrows)) state.arrows = [];
    pairingSourceId = null;
    mergingSourceId = null;
    reviewWarnKeys = {};
    upgradeLegacyMarkColors();
    syncFindingsFromMarks();
    warmOriginalMatcher();
    render();
  }

  document.addEventListener('DOMContentLoaded', () => {
    render();
    if (window.EBIOriginalMatcher && typeof window.EBIOriginalMatcher.onCatalogReady === 'function') {
      window.EBIOriginalMatcher.onCatalogReady(() => warmOriginalMatcher());
    }
    setTimeout(warmOriginalMatcher, 200);
  });

  function resetModule() {
    undoStack = [];
    ctxState = null;
    noteModalState = null;
    exportMenuOpen = false;
    lastScanNotice = null;
    pairingSourceId = null;
    state.currentStep = 0;
    state.passageRef = 'Sin pasaje cargado';
    state.bibleMeta = null;
    state.rawText = '';
    state.verses = [];
    state.marks = {};
    state.wordNotes = {};
    state.questions = [];
    state.findings = [];
    state.mergeGroups = [];
    mergingSourceId = null;
    state.arrows = [];
    arrowSource = null;
    selectedArrowId = null;
    state.coreIssue = '';
    state.contextBefore = '';
    state.contextAfter = '';
    state.lensNotes = { attention: '', questions: '', topics: '', commands: '', context: '', transitions: '', theology: '' };
    state.selectedToken = null;
    state.feedback = null;
    state.tutorChat = [];
    saveStorage();
    render();
  }

  return {
    render,
    warmOriginalMatcher,
    syncAfterRestore,
    resetModule,
    undo,
    hasReturnContext: () => returnToStudioFlag,
    clearReturnContext: () => { returnToStudioFlag = false; },
    setMode: m => { state.mode = m; saveStorage(); render(); },
    goToStep,
    setRightTab: t => { state.rightTab = t; saveStorage(); render(); },
    selectBrush: id => {
      arrowMode = false;
      arrowSource = null;
      selectedArrowId = null;
      state.selectedToken = null;
      if (id && id !== 'eraser') {
        if (activeTagId === id && brushFilterMode === 'all') {
          brushFilterMode = 'only';
        } else if (activeTagId === id && brushFilterMode === 'only') {
          activeTagId = null;
        } else {
          activeTagId = id;
          brushFilterMode = 'only';
        }
      } else {
        activeTagId = (activeTagId === id) ? null : id;
      }
      render();
    },
    showAllBrushes: () => { selectedArrowId = null; state.selectedToken = null; brushFilterMode = 'all'; render(); },
    toggleIntegralLens: (lid, checked) => { selectedArrowId = null; state.activeLensToggles[lid] = !!checked; saveStorage(); render(); },
    toggleExportMenu: () => { exportMenuOpen = !exportMenuOpen; render(); },
    closeExportMenu: () => { if (exportMenuOpen) { exportMenuOpen = false; render(); } },
    dismissScanNotice: () => { lastScanNotice = null; render(); },
    clearCanvasSelection: () => {
      if (selectedArrowId || state.selectedToken) {
        selectedArrowId = null;
        state.selectedToken = null;
        render();
      }
    },
    loadPreset,
    loadExternalPassage,
    pullFromTopPassageBar,
    startFromCustomText,
    toggleWordTag,
    applyOfflineAutoScan,
    completeCurrentBrushOffline,
    clearReviewHighlights,
    markAllOccurrencesOfWord,
    clearMarksForLens,
    onWordClick,
    onWordContextMenu,
    closeCtxMenu: () => { ctxState = null; render(); },
    addQuestion,
    updateQuestionField,
    updateQuestionAnswer,
    deleteQuestion,
    addManualFinding,
    updateFindingField,
    startOrCompletePairing,
    cancelPairing: () => { pairingSourceId = null; render(); },
    splitFindingPair,
    startOrCompleteMerge,
    cancelMerging: () => { mergingSourceId = null; render(); },
    splitMergedFinding,
    sendFindingToNotebook,
    sendAllFindingsToNotebook,
    sendQuestionToNotebook,
    sendAllQuestionsToNotebook,
    deleteFinding,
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
    drawMarkupArrowsOverlay,
    hoverArrowEndpoints: (fromKey, toKey, on) => {
      const wrap = document.getElementById('mk-canvas-wrap');
      if (!wrap) return;
      [fromKey, toKey].forEach(k => {
        const el = k ? wrap.querySelector(`[data-mk-key="${k}"]`) : null;
        if (el) el.classList.toggle('mp-arrow-hover-hl', Boolean(on));
      });
    },
    getActiveWordTarget,
    findWordTarget,
    appendNoteToWord,
    appendLineToNotebook,
    setCoreIssue: val => { state.coreIssue = String(val || ''); saveStorage(); },
    setContextSummary: (which, val) => {
      if (which === 'before') state.contextBefore = String(val || '');
      else state.contextAfter = String(val || '');
      saveStorage();
    },
    setLensNote: (lid, val) => { state.lensNotes[lid] = val; saveStorage(); },
    openWordNoteModal,
    closeNoteModal: () => { noteModalState = null; render(); },
    saveWordNote,
    runOfflineReview,
    askAiCoach,
    runFullAiAutopilot,
    sendTutorQuestion,
    openWordStrong,
    openConcordanceInLexicon,
    openChapterInterlinear,
    analyzeWordInGrammarTab,
    onInlineGrammarSearch: val => {
      inlineGrammarQuery = val || '';
      render();
      const inp = document.getElementById('mk-inline-gram-inp');
      if (inp) { inp.focus(); try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) {} }
    },
    sendToPhrasingStudio,
    sendToMainAiAssistant,
    jumpToCourseStep,
    openSavedModal: () => { state.savedModalOpen = true; render(); },
    closeSavedModal: () => { state.savedModalOpen = false; render(); },
    saveCurrentToList,
    loadSavedStudy,
    deleteSavedStudy,
    copyPlainReport,
    exportJson,
    importJsonFile,
    exportDocument,
    getState: () => state
  };
})();
