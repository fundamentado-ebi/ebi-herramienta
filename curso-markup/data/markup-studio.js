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
  let exportMenuOpen = false;
  let aiBusy = false;
  let exportBusy = false;
  let ctxState = null; // { x, y, vIdx, wIdx, verse, word }
  let noteModalState = null; // { vIdx, wIdx, verse, word, text }
  let inlineGrammarQuery = '';
  let bibleCompareCache = { key: '', rows: [], loading: false };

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
    marks: {}, // "vIdx:wIdx" -> [{ lensId, tagId, color, label, icon }]
    wordNotes: {}, // "vIdx:wIdx" -> "nota de observación"
    questions: [], // [{ id, verse, word, qType, text, answer }]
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
          if (!Array.isArray(state.verses) || (!state.verses.length && state.rawText)) {
            state.verses = state.rawText ? Engine.parseVerses(state.rawText) : [];
          }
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
    state.lensNotes = snap.lensNotes || state.lensNotes;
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
    state.lensNotes = { attention: '', questions: '', topics: '', commands: '', context: '', transitions: '', theology: '' };
    state.selectedToken = null;
    state.feedback = null;
    state.tutorChat = [];
    bibleCompareCache = { key: '', rows: [], loading: false };
    state.currentStep = autoPreMark ? 8 : 1;
    activeTagId = MK.LENSES[0].tags[0].id;
    if (autoPreMark) applyOfflineAutoScan('all', true);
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
  // MARCAJE DE LOS 7 LENTES + ESCÁNER OFFLINE + PREGUNTAS + NOTAS
  // ==========================================================================
  function toggleWordTag(vIdx, wIdx, tagId) {
    const key = `${vIdx}:${wIdx}`;
    pushUndo();
    if (tagId === 'eraser') {
      const curLens = MK.getLensByNum(state.currentStep);
      if (curLens && state.currentStep >= 1 && state.currentStep <= 7) {
        const arr = (state.marks[key] || []).filter(m => m.lensId !== curLens.id);
        if (arr.length) state.marks[key] = arr;
        else delete state.marks[key];
      } else {
        delete state.marks[key];
      }
      saveStorage();
      render();
      return;
    }

    const meta = MK.getTagMeta(tagId);
    if (!meta) return;
    const arr = Array.isArray(state.marks[key]) ? state.marks[key].slice() : [];
    const existingIdx = arr.findIndex(m => m.tagId === tagId);
    if (existingIdx >= 0) {
      arr.splice(existingIdx, 1);
    } else {
      // Si ya tiene otro sub-tag del mismo lente, reemplazarlo por el nuevo sub-tag
      const sameLensIdx = arr.findIndex(m => m.lensId === meta.lensId);
      const entry = { lensId: meta.lensId, tagId: meta.id, color: meta.color, label: meta.label, icon: meta.icon };
      if (sameLensIdx >= 0) arr[sameLensIdx] = entry;
      else arr.push(entry);
    }
    if (arr.length) state.marks[key] = arr;
    else delete state.marks[key];
    saveStorage();
    render();
  }

  function applyOfflineAutoScan(lensScope, silent) {
    const scan = Engine.scanPassageOffline(state.verses);
    const targetLensIds = lensScope === 'all'
      ? MK.LENSES.map(l => l.id)
      : [lensScope];

    if (!silent) pushUndo();
    let count = 0;

    targetLensIds.forEach(lid => {
      const list = scan.hits[lid] || [];
      list.forEach(h => {
        const key = `${h.vIdx}:${h.wIdx}`;
        const meta = MK.getTagMeta(h.tagId);
        if (!meta) return;
        const arr = Array.isArray(state.marks[key]) ? state.marks[key].slice() : [];
        if (!arr.some(m => m.lensId === lid)) {
          arr.push({ lensId: lid, tagId: meta.id, color: meta.color, label: meta.label, icon: meta.icon });
          state.marks[key] = arr;
          count++;
        }
      });
    });

    if ((lensScope === 'all' || lensScope === 'questions') && state.questions.length === 0 && scan.suggestedQuestions.length) {
      scan.suggestedQuestions.forEach(sq => {
        state.questions.push({ id: uid('q_'), verse: state.verses[0] ? state.verses[0].verse : '1', word: '', qType: sq.type, text: sq.text, answer: '' });
      });
    }

    if (!silent) {
      saveStorage();
      render();
    }
    return count;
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
            arr.push({ lensId: meta.lensId, tagId: meta.id, color: meta.color, label: meta.label, icon: meta.icon });
            state.marks[key] = arr;
          }
        }
      });
    });
    saveStorage();
    render();
  }

  function clearMarksForLens(lensId) {
    const msg = lensId === 'all'
      ? '¿Limpiar TODAS las marcas de los 7 Lentes de este pasaje?'
      : `¿Limpiar las marcas del lente actual?`;
    if (!confirm(msg)) return;
    pushUndo();
    if (lensId === 'all') {
      state.marks = {};
      state.wordNotes = {};
    } else {
      Object.keys(state.marks).forEach(k => {
        const kept = (state.marks[k] || []).filter(m => m.lensId !== lensId);
        if (kept.length) state.marks[k] = kept;
        else delete state.marks[k];
      });
    }
    saveStorage();
    render();
  }

  function applyRangeWordTag(vIdx, startW, endW, tagId) {
    const s = Math.min(startW, endW);
    const e = Math.max(startW, endW);
    pushUndo();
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
        const entry = { lensId: meta.lensId, tagId: meta.id, color: meta.color, label: meta.label, icon: meta.icon };
        if (sameLensIdx >= 0) arr[sameLensIdx] = entry;
        else arr.push(entry);
        state.marks[key] = arr;
      }
    }
    saveStorage();
    render();
  }

  function onWordClick(ev, vIdx, wIdx, verse, cleanW) {
    ev.stopPropagation();
    const prevSel = state.selectedToken;
    state.selectedToken = { vIdx, wIdx, verse, word: cleanW };
    if (activeTagId) {
      // Shift+Clic marca toda la frase/cláusula desde la última palabra seleccionada en el mismo versículo
      if (ev.shiftKey && prevSel && prevSel.vIdx === vIdx && prevSel.wIdx !== wIdx) {
        applyRangeWordTag(vIdx, prevSel.wIdx, wIdx, activeTagId);
        return;
      }
      toggleWordTag(vIdx, wIdx, activeTagId);
      if (state.currentStep === 2 && activeTagId !== 'eraser') {
        const inp = document.getElementById('mk-new-q-text');
        if (inp && !inp.value.trim()) {
          inp.value = `¿Qué significa «${cleanW}» en el v.${verse}?`;
          inp.focus();
        }
      }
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
    state.questions.push({ id: uid('q_'), verse, word, qType, text: qText, answer: '' });
    saveStorage();
    render();
  }

  function updateQuestionAnswer(qId, ans) {
    const q = state.questions.find(x => x.id === qId);
    if (!q) return;
    q.answer = ans;
    saveStorage();
  }

  function deleteQuestion(qId) {
    pushUndo();
    state.questions = state.questions.filter(x => x.id !== qId);
    saveStorage();
    render();
  }

  function openWordNoteModal(vIdx, wIdx, verse, word) {
    const key = `${vIdx}:${wIdx}`;
    noteModalState = { vIdx, wIdx, verse, word, text: state.wordNotes[key] || '' };
    ctxState = null;
    render();
    setTimeout(() => document.getElementById('mk-word-note-inp')?.focus(), 20);
  }

  function saveWordNote(remove) {
    if (!noteModalState) return;
    const key = `${noteModalState.vIdx}:${noteModalState.wIdx}`;
    pushUndo();
    if (remove) {
      delete state.wordNotes[key];
    } else {
      const txt = (document.getElementById('mk-word-note-inp')?.value || '').trim();
      if (txt) state.wordNotes[key] = txt;
      else delete state.wordNotes[key];
    }
    noteModalState = null;
    saveStorage();
    render();
  }

  // ==========================================================================
  // REVISOR OFFLINE + TUTOR IA + DEMO COMPLETA IA
  // ==========================================================================
  function runOfflineReview() {
    const res = Engine.reviewCurrentLens(state.currentStep, state);
    state.feedback = Object.assign({ source: 'offline' }, res);
    state.rightTab = 'tutor';
    saveStorage();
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

      const prompt = [
        Engine.buildMasterSystemPrompt(),
        `\nPasaje: ${state.passageRef}\n${state.rawText}`,
        `\nLente activo: ${lensTitle}`,
        `\nMarcas del estudiante:\n${summaryMarks || '(ninguna aún)'}`,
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
        '{"attention":"Síntesis de captadores de atención...","topics":"Asunto Central (Core Issue) y temas...","commands":"Mandatos, Anclas, Fines, Medios y Manera...","context":"Contexto literario, género e histórico...","transitions":"Estructura y giros clave...","theology":"Verdades sobre Dios, Cristo, el evangelio y respuesta...","questions":[{"verse":"1","qType":"¿Por qué / Cómo?","text":"Pregunta concreta anclada al texto"}]}'
      ].join('\n');
      const raw = await callAi(prompt, true);
      const m = raw.match(/\{[\s\S]*\}/);
      if (m) {
        const data = JSON.parse(m[0]);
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
      const scan = Engine.scanPassageOffline(state.verses);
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
    state = Object.assign(state, found.data, { savedModalOpen: false });
    saveStorage();
    render();
  }
  function deleteSavedStudy(id) {
    const list = getSavedList().filter(x => x.id !== id);
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(list)); } catch (e) {}
    render();
  }

  function buildPlainTextReport() {
    const out = [`=== ${state.passageRef} — MARKUP (LOS 7 LENTES) ===`, ''];
    state.verses.forEach((v, vi) => {
      out.push(`v.${v.verse} ${v.text}`);
    });
    out.push('');
    MK.LENSES.forEach(l => {
      const tagged = [];
      Object.entries(state.marks).forEach(([k, arr]) => {
        const hit = (arr || []).find(m => m.lensId === l.id);
        if (hit) {
          const [vi, wi] = k.split(':').map(Number);
          const w = Engine.cleanWord((state.verses[vi]?.text || '').split(/\s+/)[wi] || '');
          tagged.push(`«${w}» (v.${state.verses[vi]?.verse || '?'} · ${hit.label})`);
        }
      });
      const note = (state.lensNotes[l.id] || '').trim();
      if (tagged.length || note || (l.id === 'questions' && state.questions.length)) {
        out.push(`${l.icon} ${l.name}`);
        if (tagged.length) out.push('  Marcas: ' + tagged.join(', '));
        if (l.id === 'questions' && state.questions.length) {
          state.questions.forEach((q, idx) => out.push(`  P${idx + 1} [v.${q.verse} · ${q.qType}]: ${q.text}${q.answer ? ' → ' + q.answer : ''}`));
        }
        if (note) out.push('  Síntesis: ' + note);
        out.push('');
      }
    });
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
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `markup_${(state.passageRef || 'estudio').replace(/[^a-z0-9]+/gi, '_').toLowerCase()}.json`;
    a.click();
  }

  function importJsonFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const d = JSON.parse(reader.result);
        if (d && Array.isArray(d.verses)) {
          state = Object.assign(state, d);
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
        const sty = primary ? `background:${primary.color}26;border-bottom:2.5px solid ${primary.color};padding:1px 4px;border-radius:4px;font-weight:700;` : '';
        return `<span style="${sty}">${esc(w)}</span>`;
      }).join(' ');
      return `<div style="margin-bottom:10px;font-size:15px;line-height:1.9;"><strong style="color:#1e3c72;margin-right:6px;">${esc(v.verse)}</strong>${wHtml}</div>`;
    }).join('');

    const lensesHtml = MK.LENSES.map(l => {
      const n = (state.lensNotes[l.id] || '').trim();
      const qs = l.id === 'questions' ? state.questions : [];
      if (!n && !qs.length) return '';
      return `
        <div style="margin-top:10px;padding:10px 12px;border-left:4px solid ${l.color};background:#f8fafc;border-radius:6px;">
          <strong style="color:${l.color};">${l.icon} ${esc(l.name)}</strong>
          ${qs.length ? `<ul style="margin:6px 0 0;padding-left:18px;font-size:13px;">${qs.map(q => `<li><strong>[v.${esc(q.verse)}]</strong> ${esc(q.text)}${q.answer ? ` <em>→ ${esc(q.answer)}</em>` : ''}</li>`).join('')}</ul>` : ''}
          ${n ? `<div style="margin-top:4px;font-size:13px;white-space:pre-line;">${esc(n)}</div>` : ''}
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
    const hasNote = !!(state.lensNotes[lens.id] && state.lensNotes[lens.id].trim().length >= 8);
    return hasMark || hasNote;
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
        { id: 'att_rep', icon: '👁️', label: 'Atención', color: '#f59e0b' },
        { id: 'q_def', icon: '❓', label: 'Pregunta', color: '#0ea5e9' },
        { id: 'top_core', icon: '🏷️', label: 'Tema', color: '#10b981' },
        { id: 'cmd_imp', icon: '📣', label: 'Mandato', color: '#dc2626' },
        { id: 'cmd_anchor', icon: '⚓', label: 'Ancla', color: '#b45309' },
        { id: 'cmd_aim', icon: '🎯', label: 'Fin', color: '#7c3aed' },
        { id: 'ctx_ref', icon: '🗺️', label: 'Contexto', color: '#6366f1' },
        { id: 'tr_contrast', icon: '🔀', label: 'Transición', color: '#ea580c' },
        { id: 'theo_god', icon: '✝️', label: 'Teología', color: '#9333ea' }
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
                style="${isAct ? `background:${qt.color};color:#fff;border-color:${qt.color};` : `border-color:${qt.color}55;`}"
                onclick="MarkupStudio.selectBrush('${qt.id}')">
                <span class="st-brush-dot" style="background:${qt.color};"></span>${qt.icon} ${esc(qt.label)}
              </button>`;
            }).join('')}
            <button type="button" class="st-brush-pill ${activeTagId === 'eraser' ? 'active eraser' : ''}" onclick="MarkupStudio.selectBrush('eraser')" title="Borrador">🧹</button>
            ${activeTagId ? `<button type="button" class="st-brush-pill" onclick="MarkupStudio.selectBrush(null)" title="Soltar pincel">✋</button>` : ''}
          </div>
        </div>
      `;
    }

    const lens = MK.getLensByNum(state.currentStep);
    if (!lens) return '';
    return `
      <div class="st-ribbon mk-ribbon">
        <div class="st-ribbon-group">
          <span class="st-ribbon-label" style="color:${lens.color};">${lens.icon} Pinceles · ${esc(lens.shortTitle)}</span>
          ${lens.tags.map(t => {
            const isAct = activeTagId === t.id;
            return `
              <button type="button" class="st-brush-pill ${isAct ? 'active' : ''}"
                style="${isAct ? `background:${t.color};color:#fff;border-color:${t.color};` : `border-color:${t.color}66;`}"
                onclick="MarkupStudio.selectBrush('${t.id}')" title="Clic en cualquier palabra para marcar como ${esc(t.label)}">
                <span class="st-brush-dot" style="background:${t.color};"></span>${t.icon} ${esc(t.label)}
              </button>
            `;
          }).join('')}
          <span class="st-ribbon-sep"></span>
          <button type="button" class="st-brush-pill ${activeTagId === 'eraser' ? 'active eraser' : ''}" onclick="MarkupStudio.selectBrush('eraser')" title="Quitar marca de este lente en una palabra">🧹</button>
          ${activeTagId ? `<button type="button" class="st-brush-pill" onclick="MarkupStudio.selectBrush(null)" title="Soltar pincel (modo lectura)">✋</button>` : ''}
        </div>
        <div class="st-ribbon-auto-group">
          <button type="button" class="st-brush-pill st-auto-color" onclick="MarkupStudio.applyOfflineAutoScan('${lens.id}', false)" title="Pre-marcar sugerencias de ${esc(lens.name)} con el motor offline">${window.EBIIcons ? EBIIcons.svg('wand', 13) : ''} Pre-marcar este Lente</button>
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

  function renderCanvasAndNotebook() {
    const curLens = state.currentStep >= 1 && state.currentStep <= 7 ? MK.getLensByNum(state.currentStep) : null;
    const isIntegral = state.currentStep === 8;
    const aiReady = getGlobalAiSettings().ready;

    let versesHtml = state.verses.map((v, vIdx) => {
      const words = String(v.text || '').trim().split(/\s+/).filter(Boolean);
      const tokensHtml = words.map((rawW, wIdx) => {
        const cleanW = Engine.cleanWord(rawW);
        const key = `${vIdx}:${wIdx}`;
        const allMarks = state.marks[key] || [];
        const visibleMarks = isIntegral
          ? allMarks.filter(m => state.activeLensToggles[m.lensId])
          : (curLens ? allMarks.filter(m => m.lensId === curLens.id) : allMarks);
        const primary = visibleMarks[0] || null;
        const note = state.wordNotes[key] || '';
        const isSel = state.selectedToken && state.selectedToken.vIdx === vIdx && state.selectedToken.wIdx === wIdx;

        let styleStr = '';
        if (primary) {
          styleStr = `background:${primary.color}28;border-bottom:2.5px solid ${primary.color};color:inherit;`;
        }
        const multiDots = visibleMarks.length > 1
          ? `<span class="mk-multi-dots">${visibleMarks.map(m => `<i style="background:${m.color};" title="${esc(m.label)}"></i>`).join('')}</span>`
          : '';
        const titleTip = [
          visibleMarks.map(m => `${m.icon} ${m.label}`).join(' · '),
          note ? `📝 ${note}` : ''
        ].filter(Boolean).join(' | ');

        return `<span class="mk-word ${primary ? 'marked' : ''} ${isSel ? 'sel' : ''} ${activeTagId ? 'brush-on' : ''} ${note ? 'has-note' : ''}"
          style="${styleStr}" title="${esc(titleTip || 'Clic para marcar · Clic derecho para Strong/Preguntas/Notas')}"
          onclick="MarkupStudio.onWordClick(event, ${vIdx}, ${wIdx}, '${esc(v.verse)}', '${esc(cleanW)}')"
          oncontextmenu="MarkupStudio.onWordContextMenu(event, ${vIdx}, ${wIdx}, '${esc(v.verse)}', '${esc(rawW)}')">${esc(rawW)}${multiDots}${note ? '<sup class="st-note-dot">✦</sup>' : ''}</span>`;
      }).join(' ');

      return `
        <div class="mk-verse-row">
          <span class="st-v-tag mk-v-num">v.${esc(v.verse)}</span>
          <div class="mk-verse-text">${tokensHtml}</div>
        </div>
      `;
    }).join('');

    // Cuaderno del Lente activo (o resumen en Vista Integral)
    let notebookHtml = '';
    if (curLens && curLens.id === 'questions') {
      notebookHtml = `
        <div class="st-card mk-notebook">
          <h4 style="margin:0 0 8px;color:${curLens.color};">❓ Cuaderno de Preguntas de Observación (Lente 2 · L3)</h4>
          <div class="mk-q-form">
            <select id="mk-new-q-type" class="st-sel">
              <option value="¿Qué significa?">¿Qué significa?</option>
              <option value="¿Por qué / Cómo?">¿Por qué / Cómo?</option>
              <option value="¿Quién / Cuándo / Dónde?">¿Quién / Cuándo / Dónde?</option>
              <option value="¿Qué revela de Dios?">¿Qué revela de Dios?</option>
            </select>
            <input type="text" id="mk-new-q-text" class="st-input" style="flex:1;"
              placeholder="Escribe una pregunta anclada al texto (o haz clic en cualquier palabra arriba)…"
              onkeydown="if(event.key==='Enter') MarkupStudio.addQuestion()" />
            <button type="button" class="st-btn primary st-sm" onclick="MarkupStudio.addQuestion()">+ Añadir</button>
          </div>
          ${state.questions.length ? `
            <div class="mk-q-list">
              ${state.questions.map((q, idx) => `
                <div class="mk-q-item">
                  <div class="mk-q-head">
                    <span class="st-v-tag">v.${esc(q.verse)}</span>
                    <span class="st-diag-badge">${esc(q.qType)}</span>
                    ${q.word ? `<span class="st-diag-badge">«${esc(q.word)}»</span>` : ''}
                    <strong style="flex:1;">P${idx + 1}. ${esc(q.text)}</strong>
                    <button type="button" class="st-btn secondary st-xs" onclick="MarkupStudio.deleteQuestion('${esc(q.id)}')" title="Eliminar pregunta">✕</button>
                  </div>
                  <input type="text" class="st-input" style="margin-top:6px;font-size:0.81rem;" value="${esc(q.answer || '')}"
                    placeholder="Respuesta tentativa anclada al texto (opcional; puedes completarla tras Fraseo y Contexto)…"
                    onchange="MarkupStudio.updateQuestionAnswer('${esc(q.id)}', this.value)" />
                </div>
              `).join('')}
            </div>
          ` : `<div style="font-size:0.82rem;opacity:0.75;margin-top:8px;">Aún no tienes preguntas. Escribe arriba o agrega con 1 clic las preguntas sugeridas del panel <strong>🧠 Diagnóstico</strong>.</div>`}
        </div>
      `;
    } else if (curLens) {
      const prompts = {
        attention: 'Registra tus observaciones descriptivas (sin interpretar aún): ¿qué repeticiones, contrastes o imágenes te llamaron la atención?',
        topics: '1) Lista los 2–4 temas principales del pasaje.\n2) Redacta en UNA oración el Asunto Central (Core Issue) que unifica todo el texto:',
        commands: 'Conecta cada Mandato (imperativo) con su Ancla (gracia/fundamento), su Fin (propósito), su Medio y su Manera:',
        context: '1) Género literario: ...\n2) Contexto inmediato (antes y después): ...\n3) Contexto histórico / citas del AT:',
        transitions: 'Divide el pasaje en sus movimientos estructurales usando las bisagras («pero», «porque», «por tanto»):',
        theology: '¿Qué revela este pasaje acerca de Dios Padre, Cristo, el Espíritu, la humanidad y el Evangelio? ¿Cómo responde tu corazón?'
      };
      notebookHtml = `
        <div class="st-card mk-notebook">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
            <h4 style="margin:0;color:${curLens.color};">${curLens.icon} Cuaderno de Observación · ${esc(curLens.name)}</h4>
            <button type="button" class="st-link-btn" onclick="MarkupStudio.jumpToCourseStep(${curLens.lessonId}, '${curLens.stepNum}')">📖 Ver Lección L${curLens.lessonId} →</button>
          </div>
          <textarea class="st-input" rows="4" placeholder="${esc(prompts[curLens.id] || '')}"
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
          <div class="mk-summary-grid">
            ${MK.LENSES.map(l => {
              const txt = l.id === 'questions'
                ? (state.questions.length ? `${state.questions.length} pregunta(s): ` + state.questions.slice(0, 2).map(q => q.text).join(' · ') : '')
                : (state.lensNotes[l.id] || '').trim();
              return `
                <div class="mk-sum-item" style="border-left-color:${l.color};" onclick="MarkupStudio.goToStep(${l.num})">
                  <strong style="color:${l.color};">${l.icon} ${esc(l.shortTitle)}</strong>
                  <div style="font-size:0.79rem;margin-top:3px;opacity:${txt ? '0.92' : '0.6'};">${esc(txt || 'Clic para completar este lente…')}</div>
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
      <div class="st-canvas-toolbar st-exec-canvas-bar">
        <div class="st-canvas-tip">
          ${curLens ? `<strong>${curLens.icon} ${esc(curLens.name)}:</strong> <strong>Clic</strong> = 1 palabra · <strong>Shift+Clic</strong> = marcar frase completa · <strong>Clic derecho</strong> → Strong, Pregunta o Nota.` : '⚡ <strong>Vista Integral:</strong> Enciende/apaga lentes arriba · <strong>Clic</strong> o <strong>Shift+Clic</strong> con un pincel rápido para marcar frases completas.'}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;flex-shrink:0;">
          <button type="button" class="st-btn secondary st-sm" onclick="MarkupStudio.runOfflineReview()">✅ Revisar (Offline)</button>
          ${(state.mode !== 'offline' || aiReady) ? `
            <button type="button" class="st-btn secondary st-sm" onclick="MarkupStudio.askAiCoach('hint')" ${aiBusy ? 'disabled' : ''}>💡 Pista IA</button>
            <button type="button" class="st-btn primary st-sm" onclick="MarkupStudio.askAiCoach('review')" ${aiBusy ? 'disabled' : ''}>${aiBusy ? '⏳…' : '🧑‍🏫 Evaluar IA'}</button>
          ` : ''}
        </div>
      </div>
      <div class="st-canvas-box mk-canvas">${versesHtml}</div>
      ${notebookHtml}
    `;
  }

  function renderRightPanel(stepInfo) {
    const scan = Engine.scanPassageOffline(state.verses);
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
              <strong style="font-size:0.8rem;">❓ Preguntas inductivas sugeridas (clic para añadir):</strong>
              <div style="display:flex;flex-direction:column;gap:6px;margin-top:6px;">
                ${scan.suggestedQuestions.map(sq => `
                  <div class="st-gram-hit" style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
                    <div style="font-size:0.78rem;"><strong>${esc(sq.type)}:</strong> ${esc(sq.text)}</div>
                    <button type="button" class="st-btn primary st-xs" onclick="MarkupStudio.addQuestion('${esc(sq.text)}', '${esc(sq.type)}', '${esc(state.verses[0]?.verse || '1')}', '')">+</button>
                  </div>
                `).join('')}
              </div>
            </div>
          `;
        }
        if (curLens && ['commands', 'context', 'transitions', 'theology'].includes(curLens.id)) {
          const list = (scan.hits[curLens.id] || []).slice(0, 14);
          radarHtml += `
            <div class="st-diag-summary">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;">
                <strong style="font-size:0.8rem;">${curLens.icon} Hallazgos offline (${scan.hits[curLens.id].length}):</strong>
                ${list.length ? `<button type="button" class="st-btn primary st-xs" onclick="MarkupStudio.applyOfflineAutoScan('${curLens.id}', false)">✓ Pre-marcar</button>` : ''}
              </div>
              ${list.length ? `
                <div style="display:flex;flex-direction:column;gap:4px;max-height:210px;overflow-y:auto;">
                  ${list.map(h => {
                    const tm = MK.getTagMeta(h.tagId);
                    return `<div class="st-gram-hit" style="font-size:0.77rem;">
                      <span class="st-v-tag">v.${esc(h.verse)}</span>
                      <strong style="color:${tm ? tm.color : 'inherit'};">«${esc(h.word)}»</strong> — ${esc(h.detail)}
                    </div>`;
                  }).join('')}
                </div>
              ` : `<div style="font-size:0.78rem;opacity:0.78;">No se detectaron pistas automáticas obvias en este lente; revisa manualmente el texto con las reglas de abajo.</div>`}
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
      loadParallelVersions(selVerse);
      const words = vObj ? String(vObj.text || '').split(/\s+/).map(Engine.cleanWord).filter(Boolean) : [];
      const quickHits = (inlineGrammarQuery.trim() && window.ExegesisGrammarDB)
        ? window.ExegesisGrammarDB.search(inlineGrammarQuery).slice(0, 5)
        : [];

      body += `
        <div class="st-side-box highlight">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <strong style="font-size:0.83rem;">🏛️ Strong e Interlineal (v.${esc(selVerse)})</strong>
            <button type="button" class="st-link-btn" onclick="MarkupStudio.openChapterInterlinear()">📖 Interlineal Cap.</button>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:6px;">
            ${words.slice(0, 24).map(w => `<button type="button" class="st-chip-link" onclick="MarkupStudio.openWordStrong('${esc(w)}')">🔍 ${esc(w)}</button>`).join('')}
          </div>
        </div>
        <div class="st-side-box">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <strong style="font-size:0.83rem;">🔎 Búsqueda Gramatical</strong>
            <button type="button" class="st-link-btn" onclick="MarkupStudio.analyzeWordInGrammarTab('${esc(inlineGrammarQuery)}')">↗ Catálogo</button>
          </div>
          <input type="text" id="mk-inline-gram-inp" class="st-input" style="font-size:0.8rem;padding:6px 8px;" value="${esc(inlineGrammarQuery)}"
            placeholder="Ej: pero, porque, para que, διά, imperativo…" oninput="MarkupStudio.onInlineGrammarSearch(this.value)" />
          ${quickHits.length ? `<div style="margin-top:8px;max-height:170px;overflow-y:auto;">
            ${quickHits.map(h => `<div class="st-gram-hit"><strong>${esc(h.title)}</strong><div>${esc(h.description || h.basicMeaning || '')}</div></div>`).join('')}
          </div>` : ''}
        </div>
        <div class="st-side-box">
          <strong style="font-size:0.83rem;display:block;margin-bottom:4px;">📚 Comparar v.${esc(selVerse)} en Biblias Locales</strong>
          ${bibleCompareCache.rows.length ? `
            <div style="max-height:190px;overflow-y:auto;display:flex;flex-direction:column;gap:5px;margin-top:6px;">
              ${bibleCompareCache.rows.map(r => `<div class="st-gram-hit"><strong style="color:#2563eb;">${esc(r.ver)}:</strong> ${esc(r.text)}</div>`).join('')}
            </div>
          ` : `<div style="font-size:0.78rem;opacity:0.76;">${bibleCompareCache.loading ? '⏳ Consultando ./biblias/js/…' : 'Haz clic en una palabra o carga un pasaje de tus 9 Biblias locales.'}</div>`}
        </div>
      `;
    } else {
      body += `<div class="st-side-box">`;
      if (state.feedback) {
        body += `
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <strong style="font-size:0.84rem;">${state.feedback.source === 'ai' ? '🤖 Tutor IA Markup' : '🧭 Revisor Local Offline'}</strong>
            <span style="font-size:0.75rem;color:${state.feedback.ok ? '#16a34a' : '#d97706'};font-weight:700;">${state.feedback.ok ? '✓ Listo' : 'Observaciones'}</span>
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
          <button type="button" class="st-ctx-item" onclick="MarkupStudio.openWordNoteModal(${ctxState.vIdx}, ${ctxState.wIdx}, '${esc(ctxState.verse)}', '${esc(ctxState.word)}')">📝 Nota de observación en esta palabra</button>
          <div class="st-ctx-sep"></div>
          <button type="button" class="st-ctx-item" onclick="MarkupStudio.openWordStrong('${esc(ctxState.word)}')">🔍 Buscar Strong (Hebreo/Griego)</button>
          <button type="button" class="st-ctx-item" onclick="MarkupStudio.openChapterInterlinear()">📖 Ver capítulo en Interlineal</button>
          <button type="button" class="st-ctx-item" onclick="MarkupStudio.analyzeWordInGrammarTab('${esc(ctxState.word)}')">🔎 Analizar en Búsqueda Gramatical</button>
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
  }

  function goToStep(n) {
    state.currentStep = Math.max(0, Math.min(8, Number(n) || 0));
    const lens = MK.getLensByNum(state.currentStep);
    if (lens && lens.tags && lens.tags[0]) activeTagId = lens.tags[0].id;
    state.feedback = null;
    saveStorage();
    render();
  }

  loadStorage();
  document.addEventListener('DOMContentLoaded', render);

  function resetModule() {
    undoStack = [];
    ctxState = null;
    noteModalState = null;
    exportMenuOpen = false;
    state.currentStep = 0;
    state.passageRef = 'Sin pasaje cargado';
    state.bibleMeta = null;
    state.rawText = '';
    state.verses = [];
    state.marks = {};
    state.wordNotes = {};
    state.questions = [];
    state.lensNotes = { attention: '', questions: '', topics: '', commands: '', context: '', transitions: '', theology: '' };
    state.selectedToken = null;
    state.feedback = null;
    state.tutorChat = [];
    saveStorage();
    render();
  }

  return {
    render,
    resetModule,
    undo,
    hasReturnContext: () => returnToStudioFlag,
    clearReturnContext: () => { returnToStudioFlag = false; },
    setMode: m => { state.mode = m; saveStorage(); render(); },
    goToStep,
    setRightTab: t => { state.rightTab = t; saveStorage(); render(); },
    selectBrush: id => { activeTagId = (activeTagId === id) ? null : id; render(); },
    toggleIntegralLens: (lid, checked) => { state.activeLensToggles[lid] = !!checked; saveStorage(); render(); },
    toggleExportMenu: () => { exportMenuOpen = !exportMenuOpen; render(); },
    closeExportMenu: () => { if (exportMenuOpen) { exportMenuOpen = false; render(); } },
    loadPreset,
    loadExternalPassage,
    pullFromTopPassageBar,
    startFromCustomText,
    toggleWordTag,
    applyOfflineAutoScan,
    markAllOccurrencesOfWord,
    clearMarksForLens,
    onWordClick,
    onWordContextMenu,
    closeCtxMenu: () => { ctxState = null; render(); },
    addQuestion,
    updateQuestionAnswer,
    deleteQuestion,
    setLensNote: (lid, val) => { state.lensNotes[lid] = val; saveStorage(); },
    openWordNoteModal,
    closeNoteModal: () => { noteModalState = null; render(); },
    saveWordNote,
    runOfflineReview,
    askAiCoach,
    runFullAiAutopilot,
    sendTutorQuestion,
    openWordStrong,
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
