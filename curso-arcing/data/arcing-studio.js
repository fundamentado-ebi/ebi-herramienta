// ============================================================================
// TALLER INTERACTIVO DE ARQUEO BÍBLICO (ARCING STUDIO — PASO 3)
// Motor SVG de Arcos Curvos Multinivel (Curvas Bézier Cúbicas tipo Biblearc)
//  - Paso 0: 9 Biblias Locales + Modelos Santiago 1 / Efesios 2 / Romanos 8 + Puente desde Fraseo
//  - Paso 1: División en Proposiciones (1a, 1b, 1c…) con corte por clic |
//  - Paso 2: Arcos Curvos (Nivel 1, 2, 3+) con las 18 Relaciones + 4 Extendidas
//  - Paso 3: Trazado automático del Punto Principal (★) y Main Point Summary
//  - 3 Modos: 🧭 Offline Pro | 🤝 Co-piloto IA | 🤖 Demo IA (API Keys Globales)
//  - Exportación PNG / PDF Vertical y Horizontal CON ARCOS CURVOS SVG + Texto + JSON
// ============================================================================
window.ArcingStudio = (function () {
  const STUDIO_KEY = 'ebi_arcing_studio_v1';
  const SAVED_KEY = 'ebi_arcing_saved_list_v1';

  const AK = window.ARCING_KNOWLEDGE;
  const Engine = window.ArcingOfflineEngine;

  let returnToStudioFlag = false;
  let undoStack = [];
  let exportMenuOpen = false;
  let aiBusy = false;
  let exportBusy = false;
  let arcPickFirstBlock = null; // { startIdx, endIdx } durante creación de arco curvo
  let editingPropId = null;
  let ctxState = null; // { x, y, word, verse }
  let inlineGrammarQuery = '';
  let bibleCompareCache = { key: '', rows: [], loading: false };
  let lastCrossNotice = null; // null | { tone: 'ok'|'info'|'warn', text: string }
  let reviewWarnArcs = {}; // arcId -> string

  const defaultSample = AK.SAMPLE_PASSAGES[0];
  let state = {
    mode: 'offline', // 'offline' | 'copilot' | 'autopilot'
    currentStep: 2,  // 0=Pasaje, 1=Proposiciones, 2=Arcos Curvos, 3=Idea Central
    showExtended: false,
    rightTab: 'diag', // 'diag' | 'lexicon' | 'tutor'
    passageRef: defaultSample.ref,
    bibleMeta: Object.assign({}, defaultSample.bibleMeta),
    rawText: defaultSample.rawText,
    propositions: JSON.parse(JSON.stringify(defaultSample.workedSolution.propositions)),
    arcs: JSON.parse(JSON.stringify(defaultSample.workedSolution.arcs)),
    selectedArcId: defaultSample.workedSolution.arcs[0].id,
    selectedPropId: defaultSample.workedSolution.propositions[0].id,
    mainSummary: defaultSample.workedSolution.mainSummary,
    application: defaultSample.workedSolution.application,
    feedback: null,
    tutorChat: [],
    savedModalOpen: false
  };

  function getRootEl() {
    return document.getElementById('arcingGuidedStudioMount');
  }

  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function uid(pref) {
    return (pref || 'arc_') + Math.random().toString(36).slice(2, 8);
  }

  function loadStorage() {
    try {
      const raw = localStorage.getItem(STUDIO_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p === 'object') {
          state = Object.assign(state, p);
          if (!Array.isArray(state.propositions)) {
            state.propositions = state.rawText ? [] : JSON.parse(JSON.stringify(defaultSample.workedSolution.propositions));
          }
          if (!Array.isArray(state.arcs)) state.arcs = [];
          if (state.propositions.length) Engine.recomputeLabels(state.propositions);
        }
      }
    } catch (e) {}
  }

  function saveStorage() {
    try { localStorage.setItem(STUDIO_KEY, JSON.stringify(state)); } catch (e) {}
  }

  function pushUndo() {
    undoStack.push(JSON.stringify({
      propositions: state.propositions,
      arcs: state.arcs,
      mainSummary: state.mainSummary,
      application: state.application
    }));
    if (undoStack.length > 30) undoStack.shift();
  }

  function undo() {
    if (!undoStack.length) return;
    const snap = JSON.parse(undoStack.pop());
    state.propositions = snap.propositions || [];
    state.arcs = snap.arcs || [];
    state.mainSummary = snap.mainSummary || '';
    state.application = snap.application || '';
    arcPickFirstBlock = null;
    editingPropId = null;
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
    if (!resp.ok) throw new Error(`Error API (${resp.status})`);
    const data = await resp.json();
    return (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts)
      ? data.candidates[0].content.parts.map(p => p.text || '').join('')
      : '';
  }

  async function callAi(promptText, expectJson) {
    const g = getGlobalAiSettings();
    if (!g.ready) throw new Error('Configura tu API Key en «⚙️ Configuración Global → IA y APIs».');
    try {
      return await callGeminiDirect(g.primaryKey, g.primaryModel, promptText, !!expectJson);
    } catch (e1) {
      if (g.fallbackKey) return await callGeminiDirect(g.fallbackKey, g.fallbackModel, promptText, !!expectJson);
      throw e1;
    }
  }

  // ==========================================================================
  // CARGA DE PASAJES (9 BIBLIAS LOCALES + MODELOS SANTIAGO 1 + PUENTE FRASEO)
  // ==========================================================================
  function loadNewPassage(ref, rawText, bibleMeta, autoBuild) {
    pushUndo();
    const verses = Engine.parseVerses(rawText);
    state.passageRef = ref || 'Pasaje Bíblico';
    state.rawText = String(rawText || '').trim();
    if (bibleMeta) state.bibleMeta = Object.assign({}, bibleMeta);
    if (autoBuild) {
      const draft = Engine.autoArcOffline(verses);
      state.propositions = draft.propositions;
      state.arcs = draft.arcs;
      state.currentStep = 2;
      state.selectedArcId = draft.arcs[0] ? draft.arcs[0].id : null;
    } else {
      state.propositions = Engine.splitIntoPropositionsOffline(verses);
      state.arcs = [];
      state.currentStep = 1;
      state.selectedArcId = null;
    }
    state.selectedPropId = state.propositions[0] ? state.propositions[0].id : null;
    state.mainSummary = '';
    state.application = '';
    state.feedback = null;
    state.tutorChat = [];
    arcPickFirstBlock = null;
    bibleCompareCache = { key: '', rows: [], loading: false };
    saveStorage();
    render();
  }

  function loadPreset(presetId, useSolution) {
    const p = AK.SAMPLE_PASSAGES.find(x => x.id === presetId);
    if (!p) return;
    if (useSolution && p.workedSolution) {
      pushUndo();
      state.passageRef = p.ref;
      state.bibleMeta = Object.assign({}, p.bibleMeta);
      state.rawText = p.rawText;
      state.propositions = JSON.parse(JSON.stringify(p.workedSolution.propositions));
      state.arcs = JSON.parse(JSON.stringify(p.workedSolution.arcs));
      state.mainSummary = p.workedSolution.mainSummary || '';
      state.application = p.workedSolution.application || '';
      state.selectedArcId = state.arcs[0] ? state.arcs[0].id : null;
      state.selectedPropId = state.propositions[0] ? state.propositions[0].id : null;
      state.currentStep = 2;
      state.feedback = null;
      arcPickFirstBlock = null;
      saveStorage();
      render();
      return;
    }
    loadNewPassage(p.ref, p.rawText, p.bibleMeta, !!useSolution);
  }

  async function loadFromLocalBible(bookName, chapter, vStart, vEnd, verKey, autoBuild) {
    if (!window.ExegesisBibleStore || typeof window.ExegesisBibleStore.getVersesForPassage !== 'function') {
      alert('No se pudo acceder a las 9 Biblias locales.');
      return;
    }
    const ver = verKey || 'LBLA';
    const ch = parseInt(chapter, 10) || 1;
    const vs = parseInt(vStart, 10) || 1;
    const ve = Math.max(vs, parseInt(vEnd, 10) || vs);
    const rows = await window.ExegesisBibleStore.getVersesForPassage(ver, bookName, ch, vs, ve);
    if (!rows || !rows.length) {
      alert(`No se halló ${bookName} ${ch}:${vs}–${ve} en ${ver}.`);
      return;
    }
    const raw = rows.map(r => `${r.verse} ${String(r.text || '').replace(/<[^>]*>/g, '').trim()}`).join('\n');
    const rangeStr = vs === ve ? `${vs}` : `${vs}–${ve}`;
    const bookSel = document.getElementById('arc-bible-book') || document.getElementById('bibleBook');
    let testament = 'NT', abbrev = bookName.slice(0, 3);
    if (bookSel) {
      const opt = Array.from(bookSel.options).find(o => o.value.startsWith(bookName + '|'));
      if (opt) {
        const pts = opt.value.split('|');
        testament = pts[1] || 'NT';
        abbrev = pts[2] || abbrev;
      }
    }
    loadNewPassage(`${bookName} ${ch}:${rangeStr} (${ver})`, raw, { bookName, testament, abbrev, chapter: ch, vStart: vs, vEnd: ve, version: ver }, !!autoBuild);
  }

  async function pullFromInlineBibleBar(autoBuild) {
    const ver = document.getElementById('arc-bible-ver')?.value || 'LBLA';
    const bVal = document.getElementById('arc-bible-book')?.value || 'Santiago|NT|Stg';
    const bookName = bVal.split('|')[0];
    const ch = document.getElementById('arc-bible-ch')?.value || 1;
    const vs = document.getElementById('arc-bible-vs')?.value || 2;
    const ve = document.getElementById('arc-bible-ve')?.value || 4;
    await loadFromLocalBible(bookName, ch, vs, ve, ver, !!autoBuild);
  }

  function startFromCustomText(autoBuild) {
    const ref = (document.getElementById('arc-ref-input')?.value || '').trim() || state.passageRef;
    const raw = (document.getElementById('arc-raw-input')?.value || '').trim();
    if (!raw) { alert('Ingresa o carga un pasaje bíblico.'); return; }
    loadNewPassage(ref, raw, state.bibleMeta, !!autoBuild);
  }

  function pullFromPhrasingStudio() {
    if (window.EBICrossContext && typeof window.EBICrossContext.buildArcingFromDials === 'function') {
      const built = window.EBICrossContext.buildArcingFromDials(true);
      if (built && built.propositions && built.propositions.length) {
        if (state.arcs && state.arcs.length > 0) {
          const ok = confirm('Ya tienes arcos trabajados en este pasaje. ¿Deseas reemplazarlos con la sincronización desde 3. Fraseo DIALS? (Podrás deshacer este cambio con ↩ Deshacer).');
          if (!ok) return 0;
        }
        pushUndo();
        state.passageRef = built.passageRef || state.passageRef;
        state.rawText = built.rawText || state.rawText;
        if (built.bibleMeta) state.bibleMeta = Object.assign({}, built.bibleMeta);
        state.propositions = built.propositions;
        state.arcs = built.arcs || [];
        state.mainSummary = built.mainSummary || '';
        state.application = '';
        state.currentStep = state.arcs.length ? 2 : 1;
        state.selectedArcId = state.arcs[0] ? state.arcs[0].id : null;
        state.selectedPropId = state.propositions[0] ? state.propositions[0].id : null;
        state.feedback = null;
        arcPickFirstBlock = null;
        lastCrossNotice = {
          tone: 'ok',
          text: `🔗 Importadas ${state.propositions.length} cláusulas y ${state.arcs.length} arco(s) lógicos traducidos automáticamente desde tu estudio en 3. Fraseo DIALS.`
        };
        saveStorage();
        render();
        return built.propositions.length;
      }
    }
    if (!window.PhrasingStudio || typeof window.PhrasingStudio.getState !== 'function') {
      alert('No se encontró un pasaje activo en Fraseo DIALS.');
      return 0;
    }
    const ps = window.PhrasingStudio.getState();
    if (!ps || !ps.rawText) { alert('Carga primero un pasaje en Fraseo DIALS.'); return 0; }
    loadNewPassage(ps.passageRef, ps.rawText, ps.bibleMeta, false);
    return state.propositions.length;
  }

  // ==========================================================================
  // PASO 1: OPERACIONES DE PROPOSICIONES (DIVIDIR, UNIR, EDITAR)
  // ==========================================================================
  function splitPropAtWord(propId, wordIdx) {
    const idx = state.propositions.findIndex(p => p.id === propId);
    if (idx < 0) return;
    const pr = state.propositions[idx];
    const words = pr.text.trim().split(/\s+/).filter(Boolean);
    if (wordIdx <= 0 || wordIdx >= words.length) return;
    pushUndo();
    pr.text = words.slice(0, wordIdx).join(' ');
    const newP = { id: uid('p_'), verse: pr.verse, label: '', text: words.slice(wordIdx).join(' ') };
    state.propositions.splice(idx + 1, 0, newP);
    // Ajustar índices de arcos existentes tras la inserción
    state.arcs.forEach(a => {
      if (a.startIdx > idx) a.startIdx++;
      if (a.endIdx >= idx) a.endIdx++;
      if (a.splitIdx >= idx) a.splitIdx++;
    });
    Engine.recomputeLabels(state.propositions);
    state.selectedPropId = newP.id;
    saveStorage();
    render();
  }

  function mergePropWithPrev(propId) {
    const idx = state.propositions.findIndex(p => p.id === propId);
    if (idx <= 0) return;
    pushUndo();
    const prev = state.propositions[idx - 1];
    const cur = state.propositions[idx];
    prev.text = `${prev.text.trim()} ${cur.text.trim()}`;
    state.propositions.splice(idx, 1);
    // Eliminar arcos que unían exactamente idx-1 e idx y ajustar los demás
    state.arcs = state.arcs.filter(a => !(a.startIdx === idx - 1 && a.endIdx === idx)).map(a => {
      const copy = Object.assign({}, a);
      if (copy.startIdx >= idx) copy.startIdx--;
      if (copy.endIdx >= idx) copy.endIdx--;
      if (copy.splitIdx >= idx) copy.splitIdx--;
      return copy;
    }).filter(a => a.endIdx > a.startIdx && a.splitIdx >= a.startIdx && a.splitIdx < a.endIdx);
    Engine.recomputeLabels(state.propositions);
    state.selectedPropId = prev.id;
    saveStorage();
    render();
  }

  function saveInlinePropText(propId, newVal) {
    const p = state.propositions.find(x => x.id === propId);
    editingPropId = null;
    const clean = String(newVal || '').replace(/\s+/g, ' ').trim();
    if (p && clean && clean !== p.text) {
      pushUndo();
      p.text = clean;
      saveStorage();
    }
    render();
  }

  // ==========================================================================
  // PASO 2: CREACIÓN Y EDICIÓN DE ARCOS CURVOS MULTINIVEL (NIVEL 1, 2, 3+)
  // ==========================================================================
  // Encuentra el bloque más externo ya formado que contiene al índice `propIdx`
  function getTopContainingBlock(propIdx) {
    let best = { startIdx: propIdx, endIdx: propIdx };
    state.arcs.forEach(a => {
      if (a.startIdx <= propIdx && a.endIdx >= propIdx) {
        if ((a.endIdx - a.startIdx) > (best.endIdx - best.startIdx)) {
          best = { startIdx: a.startIdx, endIdx: a.endIdx };
        }
      }
    });
    return best;
  }

  function createArcBetweenBlocks(blockA, blockB) {
    const left = blockA.startIdx < blockB.startIdx ? blockA : blockB;
    const right = blockA.startIdx < blockB.startIdx ? blockB : blockA;
    // Verificar que sean contiguos y no solapados (arcos bien anidados sin cruces)
    if (left.endIdx + 1 !== right.startIdx) {
      alert(`Para mantener arcos curvos limpios y jerárquicos sin cruces, conecta dos bloques contiguos.\nBloque 1: ${state.propositions[left.startIdx]?.label}–${state.propositions[left.endIdx]?.label} | Bloque 2: ${state.propositions[right.startIdx]?.label}–${state.propositions[right.endIdx]?.label}.\nPrimero une las proposiciones intermedias o selecciona bloques adyacentes.`);
      return;
    }
    const existing = state.arcs.find(a => a.startIdx === left.startIdx && a.endIdx === right.endIdx);
    if (existing) {
      state.selectedArcId = existing.id;
      arcPickFirstBlock = null;
      render();
      return;
    }

    const topHead = state.propositions[left.startIdx]?.text || '';
    const botHead = state.propositions[right.startIdx]?.text || '';
    const sug = Engine.suggestRelationOffline(topHead, botHead);

    pushUndo();
    const newArc = {
      id: uid('arc_'),
      startIdx: left.startIdx,
      endIdx: right.endIdx,
      splitIdx: left.endIdx,
      relId: sug.relId,
      winner: sug.winner,
      note: sug.reason
    };
    state.arcs.push(newArc);
    state.selectedArcId = newArc.id;
    arcPickFirstBlock = null;
    saveStorage();
    render();
  }

  function clickPropForArcing(propIdx) {
    const blk = getTopContainingBlock(propIdx);
    if (!arcPickFirstBlock) {
      arcPickFirstBlock = blk;
      state.selectedPropId = state.propositions[propIdx]?.id || state.selectedPropId;
      render();
      return;
    }
    // Si hace clic dentro del mismo bloque, cancela selección
    if (arcPickFirstBlock.startIdx === blk.startIdx && arcPickFirstBlock.endIdx === blk.endIdx) {
      arcPickFirstBlock = null;
      render();
      return;
    }
    createArcBetweenBlocks(arcPickFirstBlock, blk);
  }

  function quickArcAdjacent(idx) {
    const left = getTopContainingBlock(idx);
    const right = getTopContainingBlock(idx + 1);
    if (left.startIdx === right.startIdx && left.endIdx === right.endIdx) return;
    createArcBetweenBlocks(left, right);
  }

  function updateArcField(arcId, field, value) {
    const a = state.arcs.find(x => x.id === arcId);
    if (!a) return;
    pushUndo();
    delete reviewWarnArcs[arcId];
    a[field] = value;
    if (field === 'relId') {
      const rel = AK.getRelation(value);
      if (rel) {
        if (rel.kind === 'coord') a.winner = 'coord';
        else if (rel.kind === 'dual') a.winner = 'both';
        else if (a.winner === 'coord' || a.winner === 'both') a.winner = rel.defaultWinner || 'top';
      }
    }
    saveStorage();
    render();
  }

  function flipArcWinner(arcId) {
    const a = state.arcs.find(x => x.id === arcId);
    if (!a) return;
    pushUndo();
    a.winner = a.winner === 'top' ? 'bottom' : 'top';
    saveStorage();
    render();
  }

  function deleteArc(arcId) {
    pushUndo();
    state.arcs = state.arcs.filter(x => x.id !== arcId);
    if (state.selectedArcId === arcId) state.selectedArcId = state.arcs[0] ? state.arcs[0].id : null;
    saveStorage();
    render();
  }

  function runOfflineAutoArc() {
    if (!state.rawText || !state.rawText.trim()) {
      alert('Carga primero un pasaje bíblico desde la barra superior 📖 PASAJE o en el Paso 0.');
      return;
    }
    pushUndo();
    const verses = Engine.parseVerses(state.rawText);
    const draft = Engine.autoArcOffline(verses);
    state.propositions = draft.propositions;
    state.arcs = draft.arcs;
    state.selectedArcId = draft.arcs[0] ? draft.arcs[0].id : null;
    state.currentStep = 2;
    arcPickFirstBlock = null;
    saveStorage();
    render();
  }

  function clearAllArcs() {
    if (!confirm('¿Borrar todos los arcos curvos conservando tus proposiciones?')) return;
    pushUndo();
    state.arcs = [];
    state.selectedArcId = null;
    arcPickFirstBlock = null;
    saveStorage();
    render();
  }

  // ==========================================================================
  // MOTOR DE DIBUJO DE ARCOS CURVOS MULTINIVEL (CURVAS BÉZIER CÚBICAS BIBLEARC)
  // ==========================================================================
  function computeArcLevels() {
    const arcs = state.arcs || [];
    const sorted = arcs.slice().sort((a, b) => (a.endIdx - a.startIdx) - (b.endIdx - b.startIdx));
    const levelById = {};
    sorted.forEach(a => {
      let maxChild = -1;
      sorted.forEach(b => {
        if (b.id !== a.id && b.startIdx >= a.startIdx && b.endIdx <= a.endIdx) {
          if ((levelById[b.id] ?? 0) > maxChild) maxChild = levelById[b.id] ?? 0;
        }
      });
      levelById[a.id] = maxChild + 1;
    });
    const maxLevel = Object.values(levelById).reduce((m, v) => Math.max(m, v), -1);
    return { sorted, levelById, maxLevel };
  }

  function getArcGutterWidth() {
    if (state.currentStep < 2) return 0;
    const { maxLevel } = computeArcLevels();
    const cols = Math.max(1, maxLevel + 1);
    return Math.max(118, 42 + cols * 58);
  }

  function buildArcsSvgMarkup(rowMetrics, gutterW, totalH) {
    const { sorted, levelById } = computeArcLevels();
    if (!sorted.length || !rowMetrics.length) return '';

    const rightEdge = gutterW - 8;
    const colStep = 56;
    const anchorByRange = {}; // "startIdx:endIdx" -> { x, y }

    // Puntos base de cada proposición en el borde derecho del canal de arcos
    rowMetrics.forEach((rm, idx) => {
      anchorByRange[`${idx}:${idx}`] = { x: rightEdge, y: rm.midY };
    });

    const markersSeen = new Set();
    let defsHtml = '';
    let pathsHtml = '';
    let badgesHtml = '';

    function ensureMarker(color) {
      const mId = 'arc-arr-' + color.replace('#', '');
      if (!markersSeen.has(mId)) {
        markersSeen.add(mId);
        defsHtml += `
          <marker id="${mId}" markerWidth="9" markerHeight="9" refX="7.5" refY="4.5" orient="auto">
            <path d="M0,1.2 L8,4.5 L0,7.8 Z" fill="${color}"></path>
          </marker>
        `;
      }
      return `url(#${mId})`;
    }

    sorted.forEach(arc => {
      const rel = AK.getRelation(arc.relId) || { code: '?', color: '#64748b', kind: 'sub', es: 'Sin etiqueta' };
      const lvl = levelById[arc.id] || 0;
      const xApex = Math.max(24, rightEdge - 48 - lvl * colStep);

      // Resolver origen superior [startIdx..splitIdx] e inferior [splitIdx+1..endIdx]
      const topKey = `${arc.startIdx}:${arc.splitIdx}`;
      const botKey = `${arc.splitIdx + 1}:${arc.endIdx}`;

      let topPt = anchorByRange[topKey];
      if (!topPt) {
        const rStart = rowMetrics[arc.startIdx];
        const rEnd = rowMetrics[arc.splitIdx];
        if (!rStart || !rEnd) return;
        topPt = { x: rightEdge, y: (rStart.midY + rEnd.midY) / 2 };
      }

      let botPt = anchorByRange[botKey];
      if (!botPt) {
        const rStart = rowMetrics[arc.splitIdx + 1];
        const rEnd = rowMetrics[arc.endIdx];
        if (!rStart || !rEnd) return;
        botPt = { x: rightEdge, y: (rStart.midY + rEnd.midY) / 2 };
      }

      const yTop = topPt.y;
      const yBot = botPt.y;
      const yMid = (yTop + yBot) / 2;
      anchorByRange[`${arc.startIdx}:${arc.endIdx}`] = { x: xApex, y: yMid };

      const isSel = state.selectedArcId === arc.id;
      const stroke = rel.color || '#d97706';
      const sw = isSel ? 3.1 : 2.25;
      const op = isSel ? 1 : 0.9;
      const mUrl = ensureMarker(stroke);

      // Curvas Bézier Cúbicas suaves (arcos curvos auténticos tipo Biblearc!)
      // Mitad superior: desde (xApex, yMid) curvando suavemente hacia (topPt.x, yTop)
      // Mitad inferior: desde (xApex, yMid) curvando suavemente hacia (botPt.x, yBot)
      const cTopX = xApex;
      const cTopY = yTop;
      const cTopMidX = xApex + (topPt.x - xApex) * 0.42;

      const cBotX = xApex;
      const cBotY = yBot;
      const cBotMidX = xApex + (botPt.x - xApex) * 0.42;

      const dToTop = `M ${xApex} ${yMid} C ${cTopX} ${yMid - (yMid - yTop) * 0.62}, ${cTopMidX} ${cTopY}, ${topPt.x - 2} ${yTop}`;
      const dToBot = `M ${xApex} ${yMid} C ${cBotX} ${yMid + (yBot - yMid) * 0.62}, ${cBotMidX} ${cBotY}, ${botPt.x - 2} ${yBot}`;

      const isCoord = rel.kind === 'coord' || arc.winner === 'coord';
      const isDual = rel.kind === 'dual' || arc.winner === 'both';
      const topArrow = (!isCoord && (arc.winner === 'top' || isDual)) ? `marker-end="${mUrl}"` : '';
      const botArrow = (!isCoord && (arc.winner === 'bottom' || isDual)) ? `marker-end="${mUrl}"` : '';

      // Halo suave si está seleccionado
      if (isSel) {
        pathsHtml += `<path d="${dToTop}" fill="none" stroke="${stroke}" stroke-width="7" opacity="0.18"></path>`;
        pathsHtml += `<path d="${dToBot}" fill="none" stroke="${stroke}" stroke-width="7" opacity="0.18"></path>`;
      }

      pathsHtml += `<path d="${dToTop}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" opacity="${op}" ${topArrow} style="cursor:pointer;" onclick="ArcingStudio.selectArc('${esc(arc.id)}')"></path>`;
      pathsHtml += `<path d="${dToBot}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" opacity="${op}" ${botArrow} style="cursor:pointer;" onclick="ArcingStudio.selectArc('${esc(arc.id)}')"></path>`;

      // Puntos terminales suaves en ramas coordinadas o subordinadas sin flecha
      if (!topArrow) {
        pathsHtml += `<circle cx="${topPt.x - 1}" cy="${yTop}" r="2.8" fill="${stroke}" opacity="${op}"></circle>`;
      }
      if (!botArrow) {
        pathsHtml += `<circle cx="${botPt.x - 1}" cy="${yBot}" r="2.8" fill="${stroke}" opacity="${op}"></circle>`;
      }

      // Píldora interactiva con el código oficial (G, ∴, Ac/Pur, S, -/+, etc.) sobre el ápice curvo
      const code = rel.code || '?';
      const warnArcMsg = reviewWarnArcs[arc.id] || '';
      const pillW = Math.max(28, code.length * 7.2 + 12);
      const pillH = 20;
      const rx = xApex - pillW / 2;
      const ry = yMid - pillH / 2;
      badgesHtml += `
        <g class="arc-svg-pill ${isSel ? 'selected' : ''} ${warnArcMsg ? 'ebi-arc-warn' : ''}" style="cursor:pointer;" onclick="ArcingStudio.selectArc('${esc(arc.id)}')">
          <title>${esc((warnArcMsg ? '⚠️ ' + warnArcMsg + ' | ' : '') + rel.es + ' (' + rel.code + ') — Clic para editar relación o invertir dirección')}</title>
          ${warnArcMsg ? `<rect x="${rx - 3}" y="${ry - 3}" width="${pillW + 6}" height="${pillH + 6}" rx="13" fill="none" stroke="#ea580c" stroke-width="2" stroke-dasharray="4 2"></rect>` : ''}
          <rect x="${rx}" y="${ry}" width="${pillW}" height="${pillH}" rx="10" fill="${isSel ? stroke : '#ffffff'}" stroke="${stroke}" stroke-width="${isSel ? 2.2 : 1.8}"></rect>
          <text x="${xApex}" y="${yMid + 4}" text-anchor="middle" font-size="10.5" font-weight="800" font-family="system-ui, sans-serif" fill="${isSel ? '#ffffff' : stroke}">${esc(code)}</text>
          ${warnArcMsg ? `<circle cx="${rx + pillW + 2}" cy="${ry + 2}" r="6.5" fill="#ea580c" stroke="#ffffff" stroke-width="1.2"></circle><text x="${rx + pillW + 2}" y="${ry + 5.2}" text-anchor="middle" font-size="9" font-weight="900" fill="#ffffff">!</text>` : ''}
        </g>
      `;
    });

    return `<defs>${defsHtml}</defs>${pathsHtml}${badgesHtml}`;
  }

  function drawCurvedArcsSvg() {
    const svg = document.getElementById('arc-canvas-svg');
    const wrap = document.getElementById('arc-canvas-wrap');
    if (!svg || !wrap || state.currentStep < 2) {
      if (svg) svg.innerHTML = '';
      return;
    }
    const wrapRect = wrap.getBoundingClientRect();
    if (!wrapRect.height) return;
    const gutterW = getArcGutterWidth();
    const totalH = Math.max(wrap.scrollHeight, wrapRect.height);

    svg.setAttribute('width', gutterW);
    svg.setAttribute('height', totalH);
    svg.setAttribute('viewBox', `0 0 ${gutterW} ${totalH}`);

    const rows = Array.from(wrap.querySelectorAll('.arc-prop-row'));
    const metrics = rows.map(el => {
      const r = el.getBoundingClientRect();
      return { top: r.top - wrapRect.top, height: r.height, midY: (r.top - wrapRect.top) + r.height / 2 };
    });

    svg.innerHTML = buildArcsSvgMarkup(metrics, gutterW, totalH);
  }

  // ==========================================================================
  // REVISOR OFFLINE + TUTOR IA + DEMO COMPLETA IA
  // ==========================================================================
  function runOfflineReview(silentToast) {
    const res = Engine.reviewArcingOffline(state.currentStep, state);
    reviewWarnArcs = Object.assign({}, res.warnArcs || {});
    const warnCount = Object.keys(reviewWarnArcs).length;
    state.feedback = Object.assign({ source: 'offline' }, res);
    state.rightTab = 'tutor';
    if (!silentToast && warnCount > 0) {
      lastCrossNotice = {
        tone: 'warn',
        text: `⚠️ Revisión lista: ${warnCount} arco(s) resaltado(s) con borde naranja para revisar su conector. Haz clic en la píldora curva si quieres cambiarlo, o avanza libremente.`
      };
    }
    saveStorage();
    render();
    return { res, warnCount };
  }

  function completeCurrentStepOffline() {
    if (!state.propositions.length) {
      alert('Carga primero un pasaje bíblico.');
      return 0;
    }
    pushUndo();
    let added = 0;

    if (state.currentStep === 1) {
      const nextProps = [];
      state.propositions.forEach(p => {
        const wc = String(p.text || '').trim().split(/\s+/).filter(Boolean).length;
        if (wc > 15) {
          const splitRes = Engine.splitIntoPropositionsOffline([{ verse: p.verse, text: p.text }]);
          if (splitRes && splitRes.length > 1) {
            splitRes.forEach(sp => nextProps.push({ id: uid('p_'), verse: sp.verse, label: '', text: sp.text }));
            added += (splitRes.length - 1);
            return;
          }
        }
        nextProps.push(p);
      });
      if (added > 0) {
        state.propositions = Engine.recomputeLabels(nextProps);
        state.arcs = [];
      }
    } else {
      const props = state.propositions;
      const blocks = [];
      let cursor = 0;
      while (cursor < props.length) {
        const topBlk = getTopContainingBlock(cursor);
        blocks.push({ startIdx: topBlk.startIdx, endIdx: topBlk.endIdx });
        cursor = topBlk.endIdx + 1;
      }
      while (blocks.length > 1) {
        let merged = false;
        for (let i = 0; i < blocks.length - 1; i++) {
          const left = blocks[i];
          const right = blocks[i + 1];
          const leftHead = props[left.startIdx]?.text || '';
          const rightHead = props[right.startIdx]?.text || '';
          const sug = Engine.suggestRelationOffline(leftHead, rightHead);
          const strongConn = /^(porque|pues|para que|a fin de que|sino|pero|aunque|de modo que|por tanto|así que|es decir|esto es|cuando)\b/i.test(rightHead) || /^(si|aunque|cuando)\b/i.test(leftHead);
          if (strongConn || blocks.length === 2 || i === 0) {
            state.arcs.push({
              id: uid('arc_'),
              startIdx: left.startIdx,
              endIdx: right.endIdx,
              splitIdx: left.endIdx,
              relId: sug.relId,
              winner: sug.winner,
              note: sug.reason
            });
            blocks.splice(i, 2, { startIdx: left.startIdx, endIdx: right.endIdx });
            added++;
            merged = true;
            break;
          }
        }
        if (!merged) break;
      }
    }

    const { warnCount } = runOfflineReview(true);
    lastCrossNotice = {
      tone: warnCount > 0 ? 'warn' : (added > 0 ? 'ok' : 'info'),
      text: `🧩 Completado (Paso ${state.currentStep}): se agregaron ${added} ${state.currentStep === 1 ? 'división(es)' : 'arco(s) faltante(s)'} respetando tu trabajo previo.${warnCount > 0 ? ` Hay ${warnCount} arco(s) resaltado(s) para revisión manual.` : ''} (Puedes avanzar libremente o deshacer con ↶).`
    };
    saveStorage();
    render();
    return added;
  }

  function clearReviewHighlights() {
    reviewWarnArcs = {};
    lastCrossNotice = null;
    render();
  }

  async function askAiCoach(kind) {
    const g = getGlobalAiSettings();
    if (!g.ready) { alert('Configura tu API Key en «⚙️ Configuración Global → IA y APIs».'); return; }
    aiBusy = true;
    state.rightTab = 'tutor';
    render();
    try {
      const propsTxt = state.propositions.map((p, i) => `[${i}] ${p.label}: ${p.text}`).join('\n');
      const arcsTxt = state.arcs.map(a => {
        const r = AK.getRelation(a.relId);
        return `(${state.propositions[a.startIdx]?.label}–${state.propositions[a.splitIdx]?.label}) ←[${r ? r.code + ' ' + r.es : a.relId}, principal=${a.winner}]→ (${state.propositions[a.splitIdx + 1]?.label}–${state.propositions[a.endIdx]?.label})`;
      }).join('\n');
      const prompt = [
        Engine.buildMasterSystemPrompt(),
        `\nPasaje: ${state.passageRef}\nProposiciones:\n${propsTxt}`,
        `\nArcos actuales del estudiante:\n${arcsTxt || '(ninguno aún)'}`,
        `\nPunto Principal escrito: ${state.mainSummary || '(vacío)'}`,
        kind === 'hint'
          ? '\nDa 3 pistas socráticas concretas para mejorar los arcos o descubrir el Punto Principal (sin darlo todo resuelto).'
          : '\nEvalúa rigurosamente este Arqueo: 1) División en proposiciones, 2) Exactitud de las relaciones y dirección de las flechas, 3) Punto Principal.'
      ].join('\n');
      const reply = await callAi(prompt, false);
      state.feedback = { source: 'ai', ok: true, summary: reply.trim(), items: [] };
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
    if (!g.ready) { alert('Configura tu API Key en «⚙️ Configuración Global → IA y APIs».'); return; }
    aiBusy = true;
    state.rightTab = 'tutor';
    render();
    try {
      const prompt = [
        Engine.buildMasterSystemPrompt(),
        `\nPasaje: ${state.passageRef}\n${state.rawText}`,
        '\nDevuelve ÚNICAMENTE un JSON válido (sin markdown) con esta estructura exacta:',
        '{"propositions":[{"verse":"2","text":"..."}],"arcs":[{"startIdx":0,"endIdx":1,"splitIdx":0,"relId":"T","winner":"top","note":"..."}],"mainSummary":"Resumen en una oración...","application":"Aplicación práctica..."}',
        'IMPORTANTE: Los arcos deben formar un árbol jerárquico válido sin cruces hasta cubrir desde startIdx:0 hasta endIdx:(propositions.length-1). relId válidos: S, P, A, G, Inf, BL, Ac/Res, Ac/Pur, If/Th, T, L, Ac/Mn, Cf, -/+, Id/Exp, Q/A, Csv, Sit/R. winner: "top" | "bottom" | "coord" | "both".'
      ].join('\n');
      const raw = await callAi(prompt, true);
      const m = raw.match(/\{[\s\S]*\}/);
      if (m) {
        const d = JSON.parse(m[0]);
        if (Array.isArray(d.propositions) && d.propositions.length >= 2) {
          pushUndo();
          state.propositions = Engine.recomputeLabels(d.propositions.map((p, i) => ({
            id: 'p' + (i + 1), verse: String(p.verse || '1'), label: '', text: String(p.text || '').trim()
          })).filter(p => p.text));
          const maxI = state.propositions.length - 1;
          state.arcs = (Array.isArray(d.arcs) ? d.arcs : [])
            .filter(a => a.startIdx >= 0 && a.endIdx <= maxI && a.endIdx > a.startIdx && a.splitIdx >= a.startIdx && a.splitIdx < a.endIdx)
            .map((a, i) => ({
              id: 'a' + (i + 1),
              startIdx: Number(a.startIdx),
              endIdx: Number(a.endIdx),
              splitIdx: Number(a.splitIdx),
              relId: AK.getRelation(a.relId) ? a.relId : 'S',
              winner: ['top', 'bottom', 'coord', 'both'].includes(a.winner) ? a.winner : 'top',
              note: String(a.note || '')
            }));
          state.mainSummary = String(d.mainSummary || '');
          state.application = String(d.application || '');
          state.selectedArcId = state.arcs[0] ? state.arcs[0].id : null;
          state.currentStep = 2;
          state.feedback = { source: 'ai', ok: true, summary: '¡Arqueo completo con arcos curvos multinivel generado por IA! Haz clic en cualquier etiqueta curva para leer su explicación.', items: [] };
        }
      }
    } catch (err) {
      state.feedback = { source: 'ai', ok: false, summary: 'Error Demo IA: ' + err.message, items: [] };
    } finally {
      aiBusy = false;
      saveStorage();
      render();
    }
  }

  async function sendTutorQuestion() {
    const inp = document.getElementById('arc-tutor-q');
    const q = (inp ? inp.value : '').trim();
    if (!q) return;
    state.tutorChat.push({ role: 'user', text: q });
    if (inp) inp.value = '';
    const g = getGlobalAiSettings();
    if (!g.ready) {
      const winners = Engine.computeMainPropositionIndices(state.propositions, state.arcs).map(i => state.propositions[i]?.label).join(', ');
      state.tutorChat.push({ role: 'bot', text: `Modo Offline: Actualmente tienes ${state.propositions.length} proposiciones y ${state.arcs.length} arcos curvos; tus proposiciones principales trazadas son: ${winners || '—'}. Añade tu API Key en Configuración Global para diálogo libre.` });
      saveStorage();
      render();
      return;
    }
    aiBusy = true;
    render();
    try {
      const reply = await callAi(`${Engine.buildMasterSystemPrompt()}\nPasaje: ${state.passageRef}\nPregunta: ${q}\nResponde claro, breve y anclado al texto.`, false);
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
  // PUENTES: STRONG, INTERLINEAL, GRAMÁTICA, BIBLIAS PARALELAS, CURSO E IA
  // ==========================================================================
  function openWordStrong(word) {
    ctxState = null;
    const clean = String(word || '').replace(/^[,.;:!?«»"“”‘’'(\[]+|[,.;:!?«»"“”‘’')\]}]+$/g, '').trim();
    if (!clean) { render(); return; }
    const isOT = state.bibleMeta && state.bibleMeta.testament === 'AT';
    const url = (isOT ? 'https://logosklogos.com/strong_hebrew?search=' : 'https://logosklogos.com/strongcodes?search=') + encodeURIComponent(clean);
    if (typeof window.openURL === 'function') window.openURL(url);
    else window.open(url, '_blank', 'noopener');
    render();
  }

  function openChapterInterlinear() {
    ctxState = null;
    if (!state.bibleMeta || !state.bibleMeta.abbrev) { alert('Carga un pasaje de tus Biblias locales para abrir el Interlineal.'); render(); return; }
    const url = `https://logosklogos.com/interlinears/${state.bibleMeta.testament || 'NT'}/${state.bibleMeta.abbrev}/${state.bibleMeta.chapter || 1}`;
    if (typeof window.openURL === 'function') window.openURL(url);
    else window.open(url, '_blank', 'noopener');
    render();
  }

  function analyzeWordInGrammarTab(word) {
    ctxState = null;
    render();
    if (typeof window.openGrammarSearchWithQuery === 'function') window.openGrammarSearchWithQuery(word);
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

  function sendToMainAiAssistant() {
    const aiInp = document.getElementById('aiInput');
    if (aiInp) {
      aiInp.value = `${buildPlainTextReport()}\nPor favor evalúa mi Arqueo Bíblico (Etapa 3 — Arcing) y ayúdame a profundizar hacia la Etapa 4.`;
      aiInp.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (typeof window.goToShortcut === 'function') window.goToShortcut('mesaInteractiva', 'mesa-ai');
    if (aiInp) aiInp.focus();
  }

  function jumpToCourseStep(lessonId, stepNum) {
    returnToStudioFlag = true;
    if (typeof window.goToShortcut === 'function') window.goToShortcut('paso3', 'paso3-18rels');
    if (window.ArcingCourseViewer && typeof window.ArcingCourseViewer.openStepByNum === 'function') {
      setTimeout(() => window.ArcingCourseViewer.openStepByNum(lessonId, stepNum), 80);
    }
  }

  // ==========================================================================
  // GUARDADO Y EXPORTACIÓN (PNG/PDF CON ARCOS CURVOS SVG + TEXTO + JSON)
  // ==========================================================================
  function getSavedList() {
    try { return JSON.parse(localStorage.getItem(SAVED_KEY) || '[]') || []; } catch (e) { return []; }
  }
  function saveCurrentToList() {
    const list = getSavedList();
    list.unshift({ id: uid('arcst_'), passageRef: state.passageRef, date: new Date().toLocaleDateString('es-ES'), data: JSON.parse(JSON.stringify(state)) });
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(list.slice(0, 30))); } catch (e) {}
    alert(`Arqueo «${state.passageRef}» guardado en tu biblioteca local.`);
    render();
  }
  function loadSavedStudy(id) {
    const f = getSavedList().find(x => x.id === id);
    if (!f || !f.data) return;
    state = Object.assign(state, f.data, { savedModalOpen: false });
    saveStorage();
    render();
  }
  function deleteSavedStudy(id) {
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(getSavedList().filter(x => x.id !== id))); } catch (e) {}
    render();
  }

  function buildPlainTextReport() {
    const winners = new Set(Engine.computeMainPropositionIndices(state.propositions, state.arcs));
    const out = [`=== ${state.passageRef} — ARQUEO BÍBLICO (ARCING) ===`, ''];
    state.propositions.forEach((p, i) => {
      out.push(`${winners.has(i) ? '★ ' : '  '}[${p.label}] ${p.text}`);
    });
    if (state.arcs.length) {
      out.push('\n--- ARCOS CURVOS Y RELACIONES ---');
      state.arcs.forEach(a => {
        const r = AK.getRelation(a.relId);
        const topRng = a.startIdx === a.splitIdx ? state.propositions[a.startIdx]?.label : `${state.propositions[a.startIdx]?.label}–${state.propositions[a.splitIdx]?.label}`;
        const botRng = (a.splitIdx + 1) === a.endIdx ? state.propositions[a.endIdx]?.label : `${state.propositions[a.splitIdx + 1]?.label}–${state.propositions[a.endIdx]?.label}`;
        const dir = a.winner === 'coord' ? '═' : (a.winner === 'top' ? '▲' : (a.winner === 'bottom' ? '▼' : '↕'));
        out.push(`  (${topRng}) ${dir} [${r ? r.code + ' ' + r.es : a.relId}] (${botRng})${a.note ? ' — ' + a.note : ''}`);
      });
    }
    if (state.mainSummary) out.push('\n🎯 Idea Central (Main Point): ' + state.mainSummary);
    if (state.application) out.push('🤲 Aplicación: ' + state.application);
    return out.join('\n');
  }

  function copyPlainReport() {
    navigator.clipboard.writeText(buildPlainTextReport()).then(
      () => alert('¡Diagrama de Arcing copiado al portapapeles!'),
      () => alert('Usa Exportar JSON.')
    );
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `arcing_${(state.passageRef || 'estudio').replace(/[^a-z0-9]+/gi, '_').toLowerCase()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function importJsonFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const d = JSON.parse(reader.result);
        if (d && Array.isArray(d.propositions)) {
          state = Object.assign(state, d);
          saveStorage();
          render();
        }
      } catch (e) { alert('JSON de Arcing no válido.'); }
    };
    reader.readAsText(file);
  }

  async function exportDocument(format) {
    if (exportBusy) return;
    if (typeof window.html2canvas !== 'function') { alert('html2canvas no está cargado.'); return; }
    exportBusy = true;
    render();
    const winners = new Set(Engine.computeMainPropositionIndices(state.propositions, state.arcs));
    const gutterW = Math.max(130, getArcGutterWidth());
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-9999px;top:0;width:960px;background:#ffffff;color:#0f172a;padding:28px 34px;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;';
    host.innerHTML = `
      <div style="border-bottom:2px solid #1e3c72;padding-bottom:10px;margin-bottom:16px;">
        <div style="font-size:11px;font-weight:800;text-transform:uppercase;color:#b45309;">Estudio Bíblico Inductivo · Paso 3: Arqueo Bíblico (Arcing — Curvas Lógicas)</div>
        <h2 style="margin:4px 0 0;color:#1e3c72;">🏹 ${esc(state.passageRef)}</h2>
      </div>
      <div id="arc-exp-box" style="position:relative;border:1px solid #cbd5e1;border-radius:10px;padding:8px 12px 8px ${gutterW}px;background:#ffffff;">
        <svg id="arc-exp-svg" style="position:absolute;left:0;top:0;pointer-events:none;"></svg>
        ${state.propositions.map((p, i) => `
          <div class="arc-exp-row" style="padding:10px 8px;border-bottom:1px dashed #e2e8f0;font-size:14px;line-height:1.65;${winners.has(i) ? 'background:#fefce8;border-radius:6px;font-weight:700;' : ''}">
            <span style="display:inline-block;font-size:11px;font-weight:800;padding:1px 7px;border-radius:5px;background:${winners.has(i) ? '#eab308' : '#e2e8f0'};color:#0f172a;margin-right:8px;">${winners.has(i) ? '★ ' : ''}${esc(p.label)}</span>
            ${esc(p.text)}
          </div>
        `).join('')}
      </div>
      ${state.mainSummary ? `<div style="margin-top:16px;padding:12px 16px;border-left:4px solid #eab308;background:#fefce8;border-radius:8px;font-size:13.5px;"><strong>🎯 Idea Central (Main Point Summary):</strong><div style="margin-top:4px;">${esc(state.mainSummary)}</div></div>` : ''}
      ${state.application ? `<div style="margin-top:10px;padding:12px 16px;border-left:4px solid #16a34a;background:#f0fdf4;border-radius:8px;font-size:13px;"><strong>🤲 Aplicación:</strong><div style="margin-top:4px;">${esc(state.application)}</div></div>` : ''}
    `;
    document.body.appendChild(host);
    // Dibujar los arcos curvos reales sobre las métricas medidas del contenedor de exportación
    const expBox = host.querySelector('#arc-exp-box');
    const expSvg = host.querySelector('#arc-exp-svg');
    const bRect = expBox.getBoundingClientRect();
    const expMetrics = Array.from(expBox.querySelectorAll('.arc-exp-row')).map(el => {
      const r = el.getBoundingClientRect();
      return { top: r.top - bRect.top, height: r.height, midY: (r.top - bRect.top) + r.height / 2 };
    });
    expSvg.setAttribute('width', gutterW);
    expSvg.setAttribute('height', bRect.height);
    expSvg.setAttribute('viewBox', `0 0 ${gutterW} ${bRect.height}`);
    expSvg.innerHTML = buildArcsSvgMarkup(expMetrics, gutterW, bRect.height);

    try {
      const canvas = await window.html2canvas(host, { scale: 2, backgroundColor: '#ffffff' });
      const fname = `arcing_${(state.passageRef || 'estudio').replace(/[^a-z0-9]+/gi, '_').toLowerCase()}`;
      if (format === 'png') {
        const a = document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = fname + '.png';
        a.click();
      } else if (window.jspdf && window.jspdf.jsPDF) {
        const pdf = new window.jspdf.jsPDF({ orientation: format === 'pdf-landscape' ? 'l' : 'p', unit: 'mm', format: 'a4' });
        const pw = pdf.internal.pageSize.getWidth() - 16;
        const ph = pdf.internal.pageSize.getHeight() - 16;
        const imgH = (canvas.height * pw) / canvas.width;
        const url = canvas.toDataURL('image/png');
        let leftH = imgH, posY = 8;
        pdf.addImage(url, 'PNG', 8, posY, pw, imgH);
        leftH -= ph;
        while (leftH > 0) { posY = leftH - imgH + 8; pdf.addPage(); pdf.addImage(url, 'PNG', 8, posY, pw, imgH); leftH -= ph; }
        pdf.save(fname + '.pdf');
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
  // RENDERIZADO EJECUTIVO DE ARCING STUDIO
  // ==========================================================================
  function renderStep0Setup() {
    const aiReady = getGlobalAiSettings().ready;
    const srcBookEl = document.getElementById('bibleBook');
    const bm = state.bibleMeta || { bookName: 'Santiago', version: 'LBLA', chapter: 1, vStart: 2, vEnd: 4 };
    let bookOptsHtml = srcBookEl
      ? srcBookEl.innerHTML.replace(/\s+selected(?:="[^"]*")?/gi, '')
      : '<option value="Santiago|NT|Stg">Santiago</option><option value="Efesios|NT|Ef">Efesios</option><option value="Romanos|NT|Ro">Romanos</option>';
    if (bm.bookName) bookOptsHtml = bookOptsHtml.replace(`value="${bm.bookName}|`, `selected value="${bm.bookName}|`);
    const versions = ['LBLA', 'NBLA', 'RVR1960', 'NVI', 'NTV', 'RVC', 'DHH94I', 'DHHS94', 'TLAI'];

    return `
      <div class="st-card">
        <div class="st-local-bible-banner" style="flex-direction:column;align-items:stretch;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <div>
              <strong>📚 Cargar desde tus 9 Biblias Locales (100% Offline):</strong>
              <div style="font-size:0.8rem;opacity:0.86;">Ideal para practicar Santiago 1 (Lecciones 2–10) o cualquier párrafo bíblico.</div>
            </div>
            <button type="button" class="st-btn secondary st-xs" onclick="ArcingStudio.pullFromPhrasingStudio()">📐 Traer pasaje activo de Fraseo DIALS</button>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:6px;">
            <select id="arc-bible-ver" class="st-sel" style="font-weight:700;">
              ${versions.map(v => `<option value="${v}" ${bm.version === v ? 'selected' : ''}>${v}</option>`).join('')}
            </select>
            <select id="arc-bible-book" class="st-sel" style="min-width:150px;">${bookOptsHtml}</select>
            <span style="font-size:0.78rem;opacity:0.8;">Cap.</span>
            <input type="number" id="arc-bible-ch" class="st-input" style="width:66px;padding:4px 7px;" min="1" max="150" value="${bm.chapter || 1}" />
            <span style="font-size:0.78rem;opacity:0.8;">v.</span>
            <input type="number" id="arc-bible-vs" class="st-input" style="width:62px;padding:4px 7px;" min="1" max="200" value="${bm.vStart || 2}" />
            <span>—</span>
            <input type="number" id="arc-bible-ve" class="st-input" style="width:62px;padding:4px 7px;" min="1" max="200" value="${bm.vEnd || 4}" />
            <button type="button" class="st-btn primary st-sm" onclick="ArcingStudio.pullFromInlineBibleBar(false)">📥 Cargar (Paso a Paso)</button>
            <button type="button" class="st-btn secondary st-sm" onclick="ArcingStudio.pullFromInlineBibleBar(true)">⚡ Cargar + Auto-arquear</button>
          </div>
        </div>

        <h4 style="margin:14px 0 8px;">Pasajes modelo del Curso Oficial EQUIP de Arcing:</h4>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:8px;margin-bottom:14px;">
          ${AK.SAMPLE_PASSAGES.map(p => `
            <div class="mk-preset-card">
              <div style="font-weight:700;font-size:0.84rem;margin-bottom:6px;">🏹 ${esc(p.title)}</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="st-btn primary st-xs" onclick="ArcingStudio.loadPreset('${esc(p.id)}', false)">Practicar</button>
                <button type="button" class="st-btn secondary st-xs" onclick="ArcingStudio.loadPreset('${esc(p.id)}', true)">${p.workedSolution ? '🎓 Ver Resuelto' : '⚡ Auto-arquear'}</button>
              </div>
            </div>
          `).join('')}
        </div>

        <div style="margin-bottom:10px;">
          <label class="st-lbl">Referencia del pasaje</label>
          <input type="text" id="arc-ref-input" class="st-input" value="${esc(state.passageRef)}" />
        </div>
        <div style="margin-bottom:12px;">
          <label class="st-lbl">Texto bíblico</label>
          <textarea id="arc-raw-input" class="st-input" rows="5" style="line-height:1.6;">${esc(state.rawText)}</textarea>
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button type="button" class="st-btn primary" onclick="ArcingStudio.startFromCustomText(false)">✂️ Paso 1: Dividir en Proposiciones</button>
          <button type="button" class="st-btn secondary" onclick="ArcingStudio.startFromCustomText(true)">⚡ Auto-arquear Offline (Arcos Curvos)</button>
          ${aiReady ? `<button type="button" class="st-btn success" onclick="ArcingStudio.runFullAiAutopilot()" ${aiBusy ? 'disabled' : ''}>${aiBusy ? '⏳ Analizando…' : '🤖 Arquear Todo con IA'}</button>` : ''}
          <label class="st-btn secondary" style="cursor:pointer;">⬆ Importar JSON <input type="file" accept=".json" style="display:none;" onchange="ArcingStudio.importJsonFile(this.files[0])" /></label>
        </div>
      </div>
    `;
  }

  function renderPropositionsAndArcsCanvas() {
    const aiReady = getGlobalAiSettings().ready;
    const isStep1 = state.currentStep === 1;
    const isStep2 = state.currentStep === 2;
    const isStep3 = state.currentStep === 3;
    const gutterW = getArcGutterWidth();
    const winnersSet = new Set(Engine.computeMainPropositionIndices(state.propositions, state.arcs));

    let banner = '';
    if (isStep2 && arcPickFirstBlock) {
      const aLbl = state.propositions[arcPickFirstBlock.startIdx]?.label;
      const bLbl = state.propositions[arcPickFirstBlock.endIdx]?.label;
      const blkStr = aLbl === bLbl ? aLbl : `${aLbl}–${bLbl}`;
      banner = `
        <div class="st-action-banner" style="border-color:#6366f1;">
          <span>🏹 <strong>Trazando Arco Curvo:</strong> Bloque 1 seleccionado (<strong>${esc(blkStr)}</strong>). Haz clic en cualquier proposición del <strong>bloque contiguo</strong> (arriba o abajo) para conectarlos con una curva.</span>
          <button type="button" class="st-btn secondary st-sm" onclick="ArcingStudio.cancelArcPick()">Cancelar</button>
        </div>
      `;
    }

    const toolbar = `
      ${lastCrossNotice ? `
        <div class="mk-scan-toast ${esc(lastCrossNotice.tone || 'ok')}" style="margin-bottom:8px;">
          <span>${esc(lastCrossNotice.text)}</span>
          <button type="button" class="mk-scan-toast-close" onclick="ArcingStudio.dismissCrossNotice()">✕</button>
        </div>
      ` : ''}
      <div class="st-canvas-toolbar st-exec-canvas-bar">
        <div class="st-canvas-tip">
          ${isStep1 ? '✂️ <strong>Proposiciones:</strong> Pasa entre palabras y pulsa <strong>|</strong> para cortar una nueva proposición (1a, 1b…), o <strong>⤴ Unir</strong>.' : ''}
          ${isStep2 ? '🏹 <strong>Arcos Curvos Multinivel:</strong> Haz clic en una proposición/bloque y luego en el bloque contiguo para unirlos con una curva, o haz clic en cualquier <strong>etiqueta curva</strong> a la izquierda para editarla.' : ''}
          ${isStep3 ? '🎯 <strong>Idea Central:</strong> Las proposiciones resaltadas con <strong>★ Principal</strong> emergen al seguir todas tus flechas curvas desde el arco exterior.' : ''}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;flex-shrink:0;">
          ${window.EBICrossContext?.hasDialsForPassage?.(state.passageRef, state.rawText) ? `<button type="button" class="st-btn secondary st-sm" onclick="ArcingStudio.pullFromPhrasingStudio()" title="Importar tus cláusulas ya divididas y traducir tus relaciones desde 3. Fraseo DIALS">📐 Sincronizar de 3. DIALS</button>` : ''}
          ${(isStep1 || isStep2) ? `<button type="button" class="st-btn secondary st-sm st-complete-step" onclick="ArcingStudio.completeCurrentStepOffline()" title="Completar solo lo faltante de este paso conservando tus proposiciones y arcos actuales, y resaltando posibles errores para tu revisión manual">🧩 Completar ${isStep1 ? 'cortes' : 'arcos'}</button>` : ''}
          ${isStep2 ? `<button type="button" class="st-btn secondary st-sm" onclick="ArcingStudio.runOfflineAutoArc()" title="Generar borrador completo de arcos curvos multinivel 100% offline">🪄 Auto-arquear</button>` : ''}
          ${isStep2 && state.arcs.length ? `<button type="button" class="st-btn secondary st-sm" onclick="ArcingStudio.clearAllArcs()" title="Borrar todos los arcos curvos">🗑️ Arcos</button>` : ''}
          <button type="button" class="st-btn secondary st-sm" onclick="ArcingStudio.runOfflineReview()">✅ Revisar (Offline)</button>
          ${(state.mode !== 'offline' || aiReady) ? `
            <button type="button" class="st-btn secondary st-sm" onclick="ArcingStudio.askAiCoach('hint')" ${aiBusy ? 'disabled' : ''}>💡 Pista IA</button>
            <button type="button" class="st-btn primary st-sm" onclick="ArcingStudio.askAiCoach('review')" ${aiBusy ? 'disabled' : ''}>${aiBusy ? '⏳…' : '🧑‍🏫 Evaluar IA'}</button>
          ` : ''}
        </div>
      </div>
    `;

    const rowsHtml = state.propositions.map((p, idx) => {
      const isWinner = state.currentStep >= 2 && state.arcs.length > 0 && winnersSet.has(idx);
      const inPicked = arcPickFirstBlock && idx >= arcPickFirstBlock.startIdx && idx <= arcPickFirstBlock.endIdx;
      const isSelProp = state.selectedPropId === p.id;
      const words = String(p.text || '').trim().split(/\s+/).filter(Boolean);

      let textHtml = '';
      if (editingPropId === p.id) {
        textHtml = `
          <span style="display:inline-flex;gap:5px;align-items:center;width:100%;" onclick="event.stopPropagation()">
            <input type="text" id="arc-edit-prop-inp" class="st-input" style="padding:3px 8px;font-size:0.88rem;" value="${esc(p.text)}"
              onkeydown="if(event.key==='Enter') ArcingStudio.saveInlinePropText('${esc(p.id)}', this.value); if(event.key==='Escape') ArcingStudio.cancelEditProp();" />
            <button type="button" class="st-btn success st-xs" onclick="ArcingStudio.saveInlinePropText('${esc(p.id)}', document.getElementById('arc-edit-prop-inp').value)">✓</button>
          </span>
        `;
      } else {
        textHtml = words.map((w, wi) => {
          const splitBtn = (isStep1 && wi > 0)
            ? `<span class="st-split-gap" title="Dividir nueva proposición aquí" onclick="event.stopPropagation(); ArcingStudio.splitPropAtWord('${esc(p.id)}', ${wi})"><span class="st-split-bar"></span></span>`
            : (wi > 0 ? ' ' : '');
          return `${splitBtn}<span class="st-word-token" oncontextmenu="ArcingStudio.onWordContextMenu(event, '${esc(w)}', '${esc(p.verse)}')">${esc(w)}</span>`;
        }).join('');
      }

      const rowClick = isStep2
        ? `ArcingStudio.clickPropForArcing(${idx})`
        : `ArcingStudio.selectProp('${esc(p.id)}')`;

      const canQuickLinkNext = isStep2 && idx < state.propositions.length - 1 && !arcPickFirstBlock && (() => {
        const b1 = getTopContainingBlock(idx);
        const b2 = getTopContainingBlock(idx + 1);
        return b1.startIdx !== b2.startIdx || b1.endIdx !== b2.endIdx;
      })();

      return `
        <div class="arc-prop-row ${isWinner ? 'is-main-winner' : ''} ${inPicked ? 'arc-picked' : ''} ${isSelProp && !isStep2 ? 'selected' : ''}"
          data-idx="${idx}" onclick="${rowClick}">
          <div class="arc-prop-left">
            <span class="arc-prop-badge ${isWinner ? 'winner' : ''}">${isWinner ? '★ ' : ''}${esc(p.label)}</span>
            <div class="arc-prop-text">${textHtml}</div>
          </div>
          <div class="arc-prop-actions" onclick="event.stopPropagation()">
            ${isStep1 ? `
              <button type="button" class="st-btn secondary st-xs" onclick="ArcingStudio.startEditProp('${esc(p.id)}')" title="Editar texto">✎</button>
              ${idx > 0 ? `<button type="button" class="st-btn secondary st-xs" onclick="ArcingStudio.mergePropWithPrev('${esc(p.id)}')" title="Unir con la proposición superior">⤴ Unir</button>` : ''}
            ` : ''}
            ${canQuickLinkNext ? `<button type="button" class="st-btn secondary st-xs arc-quick-btn" onclick="ArcingStudio.quickArcAdjacent(${idx})" title="Unir con un arco curvo hacia el bloque siguiente">⌒ Unir abajo</button>` : ''}
          </div>
        </div>
      `;
    }).join('');

    const step3SummaryCard = isStep3 ? `
      <div class="st-card" style="margin-top:14px;">
        <h4 style="margin:0 0 8px;">🎯 Resumen del Punto Principal (Main Point Summary — Lección 6)</h4>
        <div style="font-size:0.82rem;margin-bottom:8px;opacity:0.88;">
          Proposición(es) principal(es) trazada(s) automáticamente desde el arco exterior:
          <strong>${Array.from(winnersSet).map(i => `${state.propositions[i]?.label} («${(state.propositions[i]?.text || '').slice(0, 50)}»)`).join(' · ') || 'Traza tus arcos en el Paso 2'}</strong>
        </div>
        <label class="st-lbl">Tesis / Idea Central del Párrafo (1 oración clara)</label>
        <textarea class="st-input" rows="3" placeholder="Resume en una sola oración el argumento central que el autor está defendiendo en todo este pasaje…"
          onchange="ArcingStudio.setSummaryField('mainSummary', this.value)">${esc(state.mainSummary || '')}</textarea>
        <label class="st-lbl" style="margin-top:10px;">🤲 Respuesta de Fe y Aplicación Práctica</label>
        <textarea class="st-input" rows="2" placeholder="¿Cómo responde mi mente, corazón y obediencia a este argumento bíblico?"
          onchange="ArcingStudio.setSummaryField('application', this.value)">${esc(state.application || '')}</textarea>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">
          <button type="button" class="st-btn primary st-sm" onclick="ArcingStudio.exportDocument('png')">📸 Exportar PNG (con arcos curvos)</button>
          <button type="button" class="st-btn secondary st-sm" onclick="ArcingStudio.exportDocument('pdf-portrait')">📄 PDF Vertical</button>
          <button type="button" class="st-btn success st-sm" onclick="ArcingStudio.saveCurrentToList()">💾 Guardar Arqueo</button>
          <button type="button" class="st-btn secondary st-sm" onclick="ArcingStudio.sendToMainAiAssistant()">🧠 Enviar al Asistente IA 5 Etapas</button>
        </div>
      </div>
    ` : '';

    return `
      ${state.mode === 'autopilot' ? `
        <div class="st-action-banner" style="margin-bottom:10px;">
          <span>🤖 <strong>Demostración Completa de Arcing por IA:</strong> Divide en proposiciones, traza arcos curvos multinivel y sintetiza el Punto Principal de <strong>${esc(state.passageRef)}</strong>.</span>
          <button type="button" class="st-btn success st-sm" onclick="ArcingStudio.runFullAiAutopilot()" ${aiBusy ? 'disabled' : ''}>${aiBusy ? '⏳ Procesando…' : '▶ Arquear Todo con IA'}</button>
        </div>
      ` : ''}
      ${banner}
      ${toolbar}
      <div class="st-canvas-box arc-canvas-wrap" id="arc-canvas-wrap" style="padding-left:${gutterW}px;">
        <svg id="arc-canvas-svg" class="arc-canvas-svg"></svg>
        ${rowsHtml}
      </div>
      ${step3SummaryCard}
    `;
  }

  function renderRightPanel(stepInfo) {
    const aiReady = getGlobalAiSettings().ready;
    let body = '';

    if (state.rightTab === 'diag') {
      const selArc = state.arcs.find(a => a.id === state.selectedArcId) || null;
      if (state.currentStep >= 2 && selArc) {
        const rel = AK.getRelation(selArc.relId);
        const topLbl = selArc.startIdx === selArc.splitIdx
          ? state.propositions[selArc.startIdx]?.label
          : `${state.propositions[selArc.startIdx]?.label}–${state.propositions[selArc.splitIdx]?.label}`;
        const botLbl = (selArc.splitIdx + 1) === selArc.endIdx
          ? state.propositions[selArc.endIdx]?.label
          : `${state.propositions[selArc.splitIdx + 1]?.label}–${state.propositions[selArc.endIdx]?.label}`;

        const visibleRels = AK.RELATIONS.filter(r => !r.isExtended || state.showExtended || r.id === selArc.relId);
        const fams = ['coordinada', 'distinta', 'reiteracion', 'contraria', 'extendida'];

        body += `
          <div class="st-side-box highlight st-diag-card">
            <div class="st-diag-head">
              <span class="st-diag-kicker">Arco Curvo Seleccionado · (${esc(topLbl)}) ⌒ (${esc(botLbl)})</span>
              ${rel && rel.greek ? `<span class="st-greek-pill">🏛️ ${esc(rel.greek)}</span>` : ''}
            </div>

            <div style="display:flex;flex-direction:column;gap:6px;">
              <label class="st-lbl" style="margin:0;">Relación Lógica (18 Oficiales${state.showExtended ? ' + 4 Ext.' : ''}):</label>
              <select class="st-input" style="font-size:0.83rem;font-weight:700;" onchange="ArcingStudio.updateArcField('${esc(selArc.id)}', 'relId', this.value)">
                ${fams.map(f => {
                  const list = visibleRels.filter(r => r.family === f);
                  if (!list.length) return '';
                  return `<optgroup label="${esc(list[0].familyEs)}">
                    ${list.map(r => `<option value="${r.id}" ${selArc.relId === r.id ? 'selected' : ''}>${esc(r.code)} — ${esc(r.es)} (${esc(r.en)})</option>`).join('')}
                  </optgroup>`;
                }).join('')}
              </select>

              <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;">
                <button type="button" class="st-btn ${selArc.winner === 'top' ? 'primary' : 'secondary'} st-xs" onclick="ArcingStudio.updateArcField('${esc(selArc.id)}', 'winner', 'top')" title="La proposición o bloque superior lleva el peso principal">▲ Arriba (${esc(topLbl)})</button>
                <button type="button" class="st-btn ${selArc.winner === 'bottom' ? 'primary' : 'secondary'} st-xs" onclick="ArcingStudio.updateArcField('${esc(selArc.id)}', 'winner', 'bottom')" title="La proposición o bloque inferior lleva el peso principal">▼ Abajo (${esc(botLbl)})</button>
                <button type="button" class="st-btn ${selArc.winner === 'coord' ? 'primary' : 'secondary'} st-xs" onclick="ArcingStudio.updateArcField('${esc(selArc.id)}', 'winner', 'coord')" title="Igual peso coordinado (sin flecha)">═ Igual</button>
                <button type="button" class="st-btn secondary st-xs" style="color:#dc2626;margin-left:auto;" onclick="ArcingStudio.deleteArc('${esc(selArc.id)}')" title="Eliminar este arco">🗑️</button>
              </div>
            </div>

            ${rel ? `
              <div class="st-diag-summary" style="font-size:0.8rem;">
                <div><strong>${esc(rel.code)} — ${esc(rel.es)}:</strong> ${esc(rel.summary)}</div>
                <div style="margin-top:4px;opacity:0.88;"><em>🧪 Prueba:</em> ${esc(rel.test)}</div>
                <div style="margin-top:4px;opacity:0.82;"><strong>Conectores:</strong> ${esc(rel.connectorsEs)}</div>
              </div>
            ` : ''}

            <div>
              <label class="st-lbl" style="margin-bottom:3px;">Nota lógica sobre este arco:</label>
              <textarea class="st-input" rows="2" style="font-size:0.8rem;" placeholder="¿Por qué elegiste esta relación y dirección?"
                onchange="ArcingStudio.updateArcField('${esc(selArc.id)}', 'note', this.value)">${esc(selArc.note || '')}</textarea>
            </div>

            <label style="font-size:0.76rem;display:flex;align-items:center;gap:6px;cursor:pointer;opacity:0.85;">
              <input type="checkbox" ${state.showExtended ? 'checked' : ''} onchange="ArcingStudio.toggleExtendedRels(this.checked)" />
              Incluir 4 relaciones extendidas (B/A, Gen/Sp, F/I, Ant/Ful)
            </label>
          </div>
        `;
      } else if (state.currentStep >= 2) {
        body += `
          <div class="st-side-box highlight">
            <strong style="font-size:0.84rem;">🏹 Inspector de Arcos Curvos</strong>
            <p style="font-size:0.8rem;margin:6px 0 0;opacity:0.88;">Haz clic sobre cualquier <strong>etiqueta curva</strong> (ej. <code>G</code>, <code>Ac/Pur</code>, <code>T</code>) para editar su relación o invertir la flecha, o pulsa <strong>⌒ Unir abajo</strong> en una proposición para crear un arco nuevo.</p>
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
          <div style="font-size:0.79rem;font-weight:700;margin-bottom:5px;">🔗 Repasar en Curso EQUIP Arcing (Paso 3):</div>
          <div style="display:flex;flex-wrap:wrap;gap:5px;">
            ${(stepInfo.lessonLinks || []).map(lk => `<button type="button" class="st-chip-link" onclick="ArcingStudio.jumpToCourseStep(${lk.lessonId}, '${lk.stepNum}')">📖 ${esc(lk.label)}</button>`).join('')}
          </div>
        </div>
      `;
    } else if (state.rightTab === 'lexicon') {
      const selP = state.propositions.find(p => p.id === state.selectedPropId) || state.propositions[0];
      const selV = selP ? selP.verse : '1';
      loadParallelVersions(selV);
      const words = selP ? selP.text.split(/\s+/).map(w => w.replace(/^[,.;:!?«»"“”‘’'(\[]+|[,.;:!?«»"“”‘’')\]}]+$/g, '')).filter(Boolean) : [];
      const quickHits = (inlineGrammarQuery.trim() && window.ExegesisGrammarDB) ? window.ExegesisGrammarDB.search(inlineGrammarQuery).slice(0, 5) : [];

      body += `
        <div class="st-side-box highlight">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <strong style="font-size:0.83rem;">🏛️ Strong e Interlineal (v.${esc(selV)})</strong>
            <button type="button" class="st-link-btn" onclick="ArcingStudio.openChapterInterlinear()">📖 Interlineal Cap.</button>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:6px;">
            ${words.slice(0, 22).map(w => `<button type="button" class="st-chip-link" onclick="ArcingStudio.openWordStrong('${esc(w)}')">🔍 ${esc(w)}</button>`).join('')}
          </div>
        </div>
        <div class="st-side-box">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <strong style="font-size:0.83rem;">🔎 Búsqueda Gramatical / Conectores</strong>
            <button type="button" class="st-link-btn" onclick="ArcingStudio.analyzeWordInGrammarTab('${esc(inlineGrammarQuery)}')">↗ Catálogo</button>
          </div>
          <input type="text" id="arc-inline-gram-inp" class="st-input" style="font-size:0.8rem;padding:6px 8px;" value="${esc(inlineGrammarQuery)}"
            placeholder="Ej: porque, por tanto, οὖν, γάρ, bilateral…" oninput="ArcingStudio.onInlineGrammarSearch(this.value)" />
          ${quickHits.length ? `<div style="margin-top:8px;max-height:170px;overflow-y:auto;">${quickHits.map(h => `<div class="st-gram-hit"><strong>${esc(h.title)}</strong><div>${esc(h.description || h.basicMeaning || '')}</div></div>`).join('')}</div>` : ''}
        </div>
        <div class="st-side-box">
          <strong style="font-size:0.83rem;display:block;margin-bottom:4px;">📚 Comparar v.${esc(selV)} en Biblias Locales</strong>
          ${bibleCompareCache.rows.length
            ? `<div style="max-height:190px;overflow-y:auto;display:flex;flex-direction:column;gap:5px;margin-top:6px;">${bibleCompareCache.rows.map(r => `<div class="st-gram-hit"><strong style="color:#2563eb;">${esc(r.ver)}:</strong> ${esc(r.text)}</div>`).join('')}</div>`
            : `<div style="font-size:0.78rem;opacity:0.76;">${bibleCompareCache.loading ? '⏳ Consultando ./biblias/js/…' : 'Selecciona una proposición para comparar LBLA, RVR1960, NBLA, NVI y NTV.'}</div>`}
        </div>
      `;
    } else {
      body += `<div class="st-side-box">`;
      if (state.feedback) {
        body += `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;">
            <strong style="font-size:0.84rem;">${state.feedback.source === 'ai' ? '🤖 Tutor IA Arcing' : '🧭 Revisor Local Offline'}</strong>
            <div style="display:flex;align-items:center;gap:6px;">
              ${Object.keys(reviewWarnArcs).length ? `<button type="button" class="st-btn secondary st-xs" onclick="ArcingStudio.clearReviewHighlights()">✕ Quitar avisos</button>` : ''}
              <span style="font-size:0.75rem;color:${state.feedback.ok ? '#16a34a' : '#d97706'};font-weight:700;">${state.feedback.ok ? '✓ Listo' : 'Observaciones'}</span>
            </div>
          </div>
          <div style="font-size:0.82rem;white-space:pre-line;margin-bottom:8px;">${esc(state.feedback.summary)}</div>
          ${(state.feedback.items || []).map(it => `
            <div class="st-fb-item ${esc(it.level || 'tip')}" ${it.arcId ? `onclick="ArcingStudio.selectArc('${esc(it.arcId)}')" style="cursor:pointer;"` : ''}>
              <div>${it.level === 'ok' ? '✅' : (it.level === 'warn' ? '⚠️' : '💡')} ${esc(it.message)}</div>
              ${it.lessonLink ? `<button type="button" class="st-link-btn" onclick="ArcingStudio.jumpToCourseStep(${it.lessonLink.lessonId}, '${it.lessonLink.stepNum}')">📖 ${esc(it.lessonLink.label)}</button>` : ''}
            </div>
          `).join('')}
        `;
      } else {
        body += `<p style="font-size:0.82rem;opacity:0.85;margin:0;">Pulsa <strong>«✅ Revisar (Offline)»</strong>${aiReady ? ' o <strong>«🧑‍🏫 Evaluar IA»</strong>' : ''} para auditar tus proposiciones, arcos curvos y Punto Principal.</p>`;
      }
      body += `</div>
        <div class="st-side-box">
          <h4 style="margin:0 0 6px;font-size:0.86rem;">💬 Preguntar al Tutor de Arcing</h4>
          <div class="st-chat-list">
            ${state.tutorChat.length === 0 ? `<div style="font-size:0.78rem;opacity:0.78;">Ej.: «¿Por qué 3a–3b es Fundamento (G) y no Inferencia (∴)?»</div>` : ''}
            ${state.tutorChat.slice(-6).map(m => `<div class="st-chat-msg ${m.role === 'user' ? 'usr' : 'bot'}"><strong>${m.role === 'user' ? 'Tú:' : 'Tutor:'}</strong> ${esc(m.text)}</div>`).join('')}
          </div>
          <div style="display:flex;gap:6px;margin-top:8px;">
            <input type="text" id="arc-tutor-q" class="st-input" placeholder="Escribe tu duda sobre relaciones lógicas…" style="flex:1;font-size:0.81rem;"
              onkeydown="if(event.key==='Enter') ArcingStudio.sendTutorQuestion()" />
            <button type="button" class="st-btn primary st-sm" onclick="ArcingStudio.sendTutorQuestion()" ${aiBusy ? 'disabled' : ''}>Enviar</button>
          </div>
        </div>
      `;
    }

    return `
      <div class="st-side-tabs">
        <button type="button" class="st-side-tab ${state.rightTab === 'diag' ? 'active' : ''}" onclick="ArcingStudio.setRightTab('diag')">🧠 Diagnóstico</button>
        <button type="button" class="st-side-tab ${state.rightTab === 'lexicon' ? 'active' : ''}" onclick="ArcingStudio.setRightTab('lexicon')">🔎 Léxico</button>
        <button type="button" class="st-side-tab ${state.rightTab === 'tutor' ? 'active' : ''}" onclick="ArcingStudio.setRightTab('tutor')">🧑‍🏫 Tutor</button>
      </div>
      ${body}
    `;
  }

  function renderCtxMenu() {
    if (!ctxState) return '';
    return `
      <div class="st-ctx-backdrop" onclick="ArcingStudio.closeCtxMenu()">
        <div class="st-ctx-menu" style="left:${ctxState.x}px;top:${ctxState.y}px;" onclick="event.stopPropagation()">
          <div class="st-ctx-head">«${esc(ctxState.word)}» · v.${esc(ctxState.verse)}</div>
          <button type="button" class="st-ctx-item" onclick="ArcingStudio.openWordStrong('${esc(ctxState.word)}')">🔍 Buscar Strong (Hebreo/Griego)</button>
          <button type="button" class="st-ctx-item" onclick="ArcingStudio.openChapterInterlinear()">📖 Ver capítulo en Interlineal</button>
          <button type="button" class="st-ctx-item" onclick="ArcingStudio.analyzeWordInGrammarTab('${esc(ctxState.word)}')">🔎 Analizar en Búsqueda Gramatical</button>
        </div>
      </div>
    `;
  }

  function renderSavedModal() {
    const list = getSavedList();
    return `
      <div class="st-modal-backdrop" onclick="ArcingStudio.closeSavedModal()">
        <div class="st-modal" onclick="event.stopPropagation()">
          <h3 style="margin-top:0;">📂 Mis Estudios de Arcing Guardados</h3>
          ${list.length === 0 ? `<p style="font-size:0.88rem;opacity:0.8;">Aún no has guardado estudios de Arcing.</p>` : `
            <div style="max-height:300px;overflow-y:auto;">
              ${list.map(it => `
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px;border-bottom:1px solid rgba(148,163,184,0.25);">
                  <div><strong>${esc(it.passageRef)}</strong><div style="font-size:0.76rem;opacity:0.75;">${esc(it.date)} • ${(it.data?.arcs || []).length} arcos</div></div>
                  <div style="display:flex;gap:6px;">
                    <button type="button" class="st-btn primary st-xs" onclick="ArcingStudio.loadSavedStudy('${esc(it.id)}')">Abrir</button>
                    <button type="button" class="st-btn secondary st-xs" onclick="ArcingStudio.deleteSavedStudy('${esc(it.id)}')">✕</button>
                  </div>
                </div>
              `).join('')}
            </div>
          `}
          <div style="display:flex;justify-content:space-between;margin-top:14px;">
            <button type="button" class="st-btn success st-sm" onclick="ArcingStudio.saveCurrentToList()">💾 Guardar estudio actual</button>
            <button type="button" class="st-btn secondary st-sm" onclick="ArcingStudio.closeSavedModal()">Cerrar</button>
          </div>
        </div>
      </div>
    `;
  }

  function render() {
    const root = getRootEl();
    if (!root) return;
    const gAi = getGlobalAiSettings();
    const stepInfo = AK.STEPS[state.currentStep] || AK.STEPS[0];
    const hasFullSpan = state.arcs.some(a => a.startIdx === 0 && a.endIdx === state.propositions.length - 1);

    root.innerHTML = `
      <div class="st-shell st-exec" onclick="if(!event.target.closest('.st-dropdown')) ArcingStudio.closeExportMenu()">
        <div class="st-header st-exec-header">
          <div class="st-exec-title">
            <div class="st-kicker">Módulo 4 · Arqueo / Arcing · 18+4 Relaciones · Arcos Curvos</div>
            <h3 class="st-main-title">${window.EBIIcons ? EBIIcons.svg('spline', 19) : ''} ${esc(state.passageRef)}</h3>
            <div class="st-sub-meta">
              <span class="st-meta-chip">${state.propositions.length} proposiciones</span>
              <span class="st-meta-chip">${state.arcs.length} arco${state.arcs.length === 1 ? '' : 's'} curvo${state.arcs.length === 1 ? '' : 's'}</span>
              ${hasFullSpan ? '<span class="st-meta-chip ok">★ Flujo completo</span>' : ''}
              <span class="st-meta-chip ok">Motor Arcing Pro</span>
            </div>
          </div>
          <div class="st-exec-right">
            <div class="st-seg" role="tablist" aria-label="Modo de estudio Arcing">
              <button type="button" class="st-seg-btn ${state.mode === 'offline' ? 'active' : ''}" onclick="ArcingStudio.setMode('offline')">${window.EBIIcons ? EBIIcons.svg('compass', 13) : ''} Modo A · Offline</button>
              <button type="button" class="st-seg-btn ${state.mode === 'copilot' ? 'active' : ''}" onclick="ArcingStudio.setMode('copilot')">${window.EBIIcons ? EBIIcons.svg('users', 13) : ''} B1 · Co-piloto IA</button>
              <button type="button" class="st-seg-btn ${state.mode === 'autopilot' ? 'active' : ''}" onclick="ArcingStudio.setMode('autopilot')">${window.EBIIcons ? EBIIcons.svg('bot', 13) : ''} B2 · Demo IA</button>
            </div>
            <div class="st-top-controls">
              <button type="button" class="st-icon-btn" onclick="ArcingStudio.undo()" ${undoStack.length ? '' : 'disabled'} title="Deshacer">↶</button>
              <div class="st-dropdown ${exportMenuOpen ? 'open' : ''}">
                <button type="button" class="st-btn primary st-sm" onclick="event.stopPropagation(); ArcingStudio.toggleExportMenu()" ${exportBusy ? 'disabled' : ''}>${window.EBIIcons ? EBIIcons.svg('upload', 13) : ''} Exportar ▾</button>
                ${exportMenuOpen ? `
                  <div class="st-dropdown-menu" onclick="event.stopPropagation(); ArcingStudio.closeExportMenu()">
                    <button type="button" onclick="ArcingStudio.exportDocument('png')">📸 Imagen PNG (con arcos curvos)</button>
                    <button type="button" onclick="ArcingStudio.exportDocument('pdf-portrait')">📄 PDF Vertical (A4)</button>
                    <button type="button" onclick="ArcingStudio.exportDocument('pdf-landscape')">📄 PDF Horizontal (A4)</button>
                    <button type="button" onclick="ArcingStudio.copyPlainReport()">📋 Copiar como texto</button>
                    <button type="button" onclick="ArcingStudio.exportJson()">⬇ Archivo JSON</button>
                    <div class="st-dropdown-sep"></div>
                    <button type="button" onclick="ArcingStudio.sendToMainAiAssistant()">🧠 Enviar al Asistente IA 5 Etapas</button>
                  </div>
                ` : ''}
              </div>
              <button type="button" class="st-btn secondary st-sm" onclick="ArcingStudio.openSavedModal()" title="Estudios guardados en la caché de este navegador">${window.EBIIcons ? EBIIcons.svg('database', 13) : ''} En navegador (${getSavedList().length})</button>
              <button type="button" class="st-btn secondary st-sm" onclick="ArcingStudio.jumpToCourseStep(1, '1.1')" title="Ir al Curso Oficial EQUIP de Arcing (11 Lecciones)">${window.EBIIcons ? EBIIcons.svg('graduation-cap', 14) : ''} Curso</button>
              <button type="button" class="st-btn secondary st-sm mesa-danger-btn" onclick="if(window.EBIStudiesStore) EBIStudiesStore.clearCurrentTab('mesa-arcing')" title="Borrar únicamente este módulo (Arcing)">${window.EBIIcons ? EBIIcons.svg('eraser', 13) : ''} Borrar módulo</button>
              <button type="button" class="st-btn secondary st-sm" onclick="if(window.selectMainSection) window.selectMainSection('configGeneral')" title="${esc(gAi.label || 'Configurar API Key Global')}">
                ${window.EBIIcons ? EBIIcons.svg('settings', 13) : ''} <span class="st-ai-dot ${gAi.ready ? 'on' : ''}"></span>${gAi.ready ? (gAi.apiMode === 'paid' ? 'Activa (Pago)' : 'Activa (Global)') : 'Solo Offline'}
              </button>
            </div>
          </div>
        </div>

        ${window.EBIWorkspaceBridge ? window.EBIWorkspaceBridge.renderFlowBar('arcing') : ''}

        <div class="st-stepper st-pipeline">
          ${AK.STEPS.map(s => {
            const done = (s.num === 1 && state.propositions.length >= 2) || (s.num === 2 && hasFullSpan) || (s.num === 3 && state.mainSummary.trim().length >= 15);
            const lbl = s.shortTitle.replace(/^\d+\.\s*/, '');
            return `
              <button type="button" class="st-step-tab ${state.currentStep === s.num ? 'active' : ''} ${done ? 'done' : ''}"
                onclick="ArcingStudio.goToStep(${s.num})">
                <span class="st-step-num">${done && state.currentStep !== s.num ? '✓' : s.num}</span>
                <span class="st-step-lbl">${esc(lbl)}</span>
              </button>
            `;
          }).join('<span class="st-step-link"></span>')}
        </div>

        <div class="st-ribbon arc-ribbon">
          <div class="st-ribbon-group">
            <span class="st-ribbon-label">${window.EBIIcons ? EBIIcons.svg('spline', 13) : ''} Herramientas Arcing</span>
            <label class="st-switch ${state.showExtended ? 'on' : ''}" title="Mostrar u ocultar las 4 relaciones extendidas del Paso 4.5 (B/A, Gen/Sp, F/I, Ant/Ful)">
              <input type="checkbox" ${state.showExtended ? 'checked' : ''} onchange="ArcingStudio.toggleExtendedRels(this.checked)" /> +4 Rels Extendidas
            </label>
          </div>
          <div class="st-ribbon-auto-group">
            <button type="button" class="st-brush-pill st-complete-step" onclick="ArcingStudio.completeCurrentStepOffline()" title="Completar solo lo faltante conservando tus arcos/proposiciones actuales y resaltando avisos">🧩 Completar paso</button>
            <button type="button" class="st-brush-pill st-auto-color" onclick="ArcingStudio.runOfflineAutoArc()" title="Generar borrador completo de arcos curvos multinivel 100% offline">${window.EBIIcons ? EBIIcons.svg('wand', 13) : ''} Auto-arquear</button>
            <button type="button" class="st-brush-pill" onclick="ArcingStudio.runOfflineReview()" title="Revisar estructura lógica y relaciones offline">${window.EBIIcons ? EBIIcons.svg('check', 13) : ''} Revisar</button>
            ${state.arcs.length ? `<button type="button" class="st-brush-pill" onclick="ArcingStudio.clearAllArcs()" title="Borrar solo los arcos curvos conservando proposiciones">${window.EBIIcons ? EBIIcons.svg('trash', 13) : ''}</button>` : ''}
          </div>
        </div>

        <div class="st-workspace">
          <div class="st-main-col">
            ${state.currentStep === 0 ? renderStep0Setup() : renderPropositionsAndArcsCanvas()}
            ${state.currentStep > 0 ? `
              <div class="st-footer-nav">
                <button type="button" class="st-btn secondary" onclick="ArcingStudio.goToStep(${Math.max(0, state.currentStep - 1)})">← Paso anterior</button>
                ${state.currentStep < 3
                  ? `<button type="button" class="st-btn primary" onclick="ArcingStudio.goToStep(${state.currentStep + 1})">Siguiente paso →</button>`
                  : `<button type="button" class="st-btn success" onclick="ArcingStudio.sendToMainAiAssistant()">🧠 Enviar Arqueo al Asistente IA →</button>`}
              </div>
            ` : ''}
          </div>
          <aside class="st-side-col">${renderRightPanel(stepInfo)}</aside>
        </div>
        ${renderCtxMenu()}
        ${state.savedModalOpen ? renderSavedModal() : ''}
      </div>
    `;

    requestAnimationFrame(drawCurvedArcsSvg);
  }

  window.addEventListener('resize', () => requestAnimationFrame(drawCurvedArcsSvg));
  loadStorage();
  document.addEventListener('DOMContentLoaded', render);

  function resetModule() {
    undoStack = [];
    arcPickFirstBlock = null;
    editingPropId = null;
    ctxState = null;
    exportMenuOpen = false;
    state.currentStep = 0;
    state.passageRef = 'Sin pasaje cargado';
    state.bibleMeta = null;
    state.rawText = '';
    state.propositions = [];
    state.arcs = [];
    state.selectedArcId = null;
    state.selectedPropId = null;
    state.mainSummary = '';
    state.application = '';
    state.feedback = null;
    state.tutorChat = [];
    saveStorage();
    render();
  }

  return {
    render,
    resetModule,
    redrawArcs: () => requestAnimationFrame(drawCurvedArcsSvg),
    undo,
    hasReturnContext: () => returnToStudioFlag,
    clearReturnContext: () => { returnToStudioFlag = false; },
    setMode: m => { state.mode = m; saveStorage(); render(); },
    goToStep: n => { state.currentStep = Math.max(0, Math.min(3, Number(n) || 0)); arcPickFirstBlock = null; editingPropId = null; state.feedback = null; saveStorage(); render(); },
    setRightTab: t => { state.rightTab = t; saveStorage(); render(); },
    toggleExportMenu: () => { exportMenuOpen = !exportMenuOpen; render(); },
    closeExportMenu: () => { if (exportMenuOpen) { exportMenuOpen = false; render(); } },
    loadPreset,
    loadExternalPassage: opts => {
      if (!opts || !opts.rawText) return;
      if (String(state.rawText || '').trim() === String(opts.rawText || '').trim() && state.arcs.length > 0) {
        render();
        return;
      }
      if (!opts.autoBuild && window.EBICrossContext?.hasDialsForPassage?.(opts.ref, opts.rawText)) {
        const built = window.EBICrossContext.buildArcingFromDials(true);
        if (built && built.propositions && built.propositions.length) {
          pushUndo();
          state.passageRef = opts.ref || built.passageRef || 'Pasaje Activo';
          state.rawText = String(opts.rawText).trim();
          if (opts.bibleMeta) state.bibleMeta = Object.assign({}, opts.bibleMeta);
          state.propositions = built.propositions;
          state.arcs = built.arcs || [];
          state.mainSummary = built.mainSummary || '';
          state.application = '';
          state.currentStep = state.arcs.length ? 2 : 1;
          state.selectedArcId = state.arcs[0] ? state.arcs[0].id : null;
          state.selectedPropId = state.propositions[0] ? state.propositions[0].id : null;
          state.feedback = null;
          arcPickFirstBlock = null;
          lastCrossNotice = {
            tone: 'ok',
            text: `🔗 Base importada de 3. Fraseo DIALS: ${state.propositions.length} cláusulas y ${state.arcs.length} arco(s) lógicos.`
          };
          saveStorage();
          render();
          return;
        }
      }
      lastCrossNotice = null;
      loadNewPassage(opts.ref || 'Pasaje Activo', opts.rawText, opts.bibleMeta || null, !!opts.autoBuild);
    },
    dismissCrossNotice: () => { lastCrossNotice = null; render(); },
    loadFromLocalBible,
    pullFromInlineBibleBar,
    startFromCustomText,
    pullFromPhrasingStudio,
    splitPropAtWord,
    mergePropWithPrev,
    startEditProp: id => { editingPropId = id; render(); setTimeout(() => document.getElementById('arc-edit-prop-inp')?.focus(), 20); },
    cancelEditProp: () => { editingPropId = null; render(); },
    saveInlinePropText,
    selectProp: id => { state.selectedPropId = id; render(); },
    selectArc: id => { state.selectedArcId = id; state.rightTab = 'diag'; render(); },
    clickPropForArcing,
    cancelArcPick: () => { arcPickFirstBlock = null; render(); },
    quickArcAdjacent,
    updateArcField,
    flipArcWinner,
    deleteArc,
    runOfflineAutoArc,
    completeCurrentStepOffline,
    clearReviewHighlights,
    clearAllArcs,
    toggleExtendedRels: val => { state.showExtended = !!val; saveStorage(); render(); },
    setSummaryField: (k, v) => { state[k] = v; saveStorage(); },
    runOfflineReview,
    askAiCoach,
    runFullAiAutopilot,
    sendTutorQuestion,
    onWordContextMenu: (ev, w, v) => {
      ev.preventDefault(); ev.stopPropagation();
      const clean = String(w || '').replace(/^[,.;:!?«»"“”‘’'(\[]+|[,.;:!?«»"“”‘’')\]}]+$/g, '').trim();
      ctxState = { x: Math.min(window.innerWidth - 260, Math.max(10, ev.clientX)), y: Math.min(window.innerHeight - 200, Math.max(10, ev.clientY)), word: clean, verse: v };
      render();
    },
    closeCtxMenu: () => { ctxState = null; render(); },
    openWordStrong,
    openChapterInterlinear,
    analyzeWordInGrammarTab,
    onInlineGrammarSearch: val => {
      inlineGrammarQuery = val || '';
      render();
      const inp = document.getElementById('arc-inline-gram-inp');
      if (inp) { inp.focus(); try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) {} }
    },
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
