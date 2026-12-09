// ============================================================================
// MEMORIA EXEGÉTICA COMPARTIDA ENTRE MÓDULOS (PASOS 1 AL 5)
// Conecta automáticamente el trabajo real del estudiante cuando estudia el
// MISMO pasaje a través de los módulos (conservando 100% la independencia si
// abre un módulo suelto con otro pasaje):
//
//  1) 1. Morfología (9 Colores + Notas) + 2. Markup (Transiciones/Mandatos)
//     ➔ 3. Fraseo DIALS (colores opcionales en 1 clic, notas heredadas y pistas)
//  2) 3. Fraseo DIALS (Cláusulas + 27/3 Relaciones)
//     ➔ 4. Arqueo / Arcing (importación inteligente de proposiciones + arcos 18+4)
//  3) 1. Morfología (9 Colores) + 3. Fraseo DIALS (9 Tipos de Frases)
//     ➔ 5. Diagramming (Banco de Palabras con tus colores/tags reales +
//        Auto-Diagramación Reed-Kellogg guiada por tus Verbos, Sustantivos y Frases)
// ============================================================================
window.EBICrossContext = (function () {
  const DEFAULT_9_COLORS = {
    sustantivo:   { label: 'Sustantivo', hex: '#dc3545' },
    verbo:        { label: 'Verbo', hex: '#28a745' },
    pronombre:    { label: 'Pronombre', hex: '#6f42c1' },
    determinante: { label: 'Artículo / Det.', hex: '#fd7e14' },
    genitivo:     { label: 'Genitivo', hex: '#007bff' },
    preposicion:  { label: 'Preposición', hex: '#eab308' },
    adjetivo:     { label: 'Adjetivo', hex: '#e91e63' },
    adverbio:     { label: 'Adverbio / Conj.', hex: '#6c757d' },
    secundario:   { label: 'Secundario', hex: '#b19cd9' }
  };

  const COPULATIVE_VERBS = new Set([
    'es', 'son', 'soy', 'eres', 'somos', 'sois', 'era', 'eran', 'fue', 'fueron',
    'sea', 'sean', 'seáis', 'ser', 'siendo', 'sido', 'está', 'están', 'estaba', 'estaban'
  ]);
  const RELATIVE_PRONOUNS = new Set(['quien', 'quienes', 'cual', 'cuales', 'cuyo', 'cuya', 'cuyos', 'cuyas']);
  const COMMON_CONJUNCTIONS = new Set([
    'y', 'e', 'ni', 'o', 'u', 'pero', 'mas', 'sino', 'porque', 'pues', 'aunque',
    'si', 'cuando', 'como', 'que', 'mientras'
  ]);

  function cleanWord(w) {
    return String(w || '').replace(/^[«"“‘'(\[¡¿.,;:!?—\-…]+|[»"”’')\]!?,.;:—\-…]+$/g, '').trim();
  }

  function normalizeRef(ref) {
    return String(ref || '')
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/\([^)]*\)/g, ' ')
      .replace(/[–—]/g, '-')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function extractContentTokens(text) {
    return String(text || '')
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/\b\d+\b/g, ' ')
      .split(/\s+/)
      .map(w => w.replace(/[^a-zñ]/g, ''))
      .filter(w => w.length >= 2);
  }

  // Determina si dos módulos están trabajando sobre el mismo pasaje bíblico
  function isSamePassage(refA, textA, refB, textB) {
    const nA = normalizeRef(refA);
    const nB = normalizeRef(refB);
    if (nA && nB && !/sin pasaje|estudio|personalizado/.test(nA) && !/sin pasaje|estudio|personalizado/.test(nB)) {
      // Comparar cita canónica (ej. "colosenses 1:13-14" y subrangos como "colosenses 1:13")
      const mA = nA.match(/^([1-3]?\s*[a-z]+)\s+(\d+):(\d+)(?:-(\d+))?/);
      const mB = nB.match(/^([1-3]?\s*[a-z]+)\s+(\d+):(\d+)(?:-(\d+))?/);
      if (mA && mB) {
        const bookSame = mA[1].replace(/\s+/g, '') === mB[1].replace(/\s+/g, '');
        const chSame = mA[2] === mB[2];
        if (!bookSame || !chSame) return false;
        const aStart = parseInt(mA[3], 10);
        const aEnd = mA[4] ? parseInt(mA[4], 10) : aStart;
        const bStart = parseInt(mB[3], 10);
        const bEnd = mB[4] ? parseInt(mB[4], 10) : bStart;
        return aStart <= bEnd && bStart <= aEnd;
      }
      if (nA === nB) return true;
    }

    const tA = extractContentTokens(textA);
    const tB = extractContentTokens(textB);
    if (tA.length >= 4 && tB.length >= 4) {
      const setA = new Set(tA);
      const setB = new Set(tB);
      let inter = 0;
      setA.forEach(w => { if (setB.has(w)) inter++; });
      const ratio = inter / Math.min(setA.size, setB.size);
      if (ratio >= 0.65) return true;
    }
    return false;
  }

  function safeGetState(getter, storageKey) {
    try {
      const live = getter();
      if (live && typeof live === 'object') return live;
    } catch (e) {}
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return null;
  }

  function getCustomColorHex(catId) {
    const customMap = (typeof window.getExegesisColorMap === 'function') ? window.getExegesisColorMap() : null;
    if (customMap && customMap[catId] && customMap[catId].hex) return customMap[catId].hex;
    return (DEFAULT_9_COLORS[catId] && DEFAULT_9_COLORS[catId].hex) || '#64748b';
  }

  // Traduce una de las 9 categorías del Paso 1 a la etiqueta sintáctica de 5. Diagramming
  function mapMorphCatToDiagramTag(catId, wordClean, prevCatId) {
    const lw = String(wordClean || '').toLowerCase();
    if (catId === 'verbo') {
      if (COPULATIVE_VERBS.has(lw)) return 'Vl';
      if (/(ando|iendo|yendo)$/i.test(lw)) return 'Part';
      if (/(ar|er|ir|arse|erse|irse)$/i.test(lw) && lw.length > 3) return 'Inf';
      return 'Vt';
    }
    if (catId === 'sustantivo') {
      if (prevCatId === 'preposicion') return 'OP';
      if (prevCatId === 'genitivo') return 'Gen';
      return 'S';
    }
    if (catId === 'pronombre') {
      if (RELATIVE_PRONOUNS.has(lw) || (lw === 'que' && prevCatId === 'preposicion')) return 'Rel';
      return 'S';
    }
    if (catId === 'determinante') return 'Adj';
    if (catId === 'genitivo') return 'Gen';
    if (catId === 'preposicion') return 'Prep';
    if (catId === 'adjetivo') return 'Adj';
    if (catId === 'adverbio') {
      if (COMMON_CONJUNCTIONS.has(lw)) return 'Conj';
      return 'Adv';
    }
    if (catId === 'secundario') {
      if (COPULATIVE_VERBS.has(lw)) return 'Vl';
      return 'Adv';
    }
    return '';
  }

  // ==========================================================================
  // 1. LECTURA ESTRUCTURADA DEL PASO 1: MORFOLOGÍA (9 COLORES + NOTAS)
  // ==========================================================================
  function getMorphologyContext(targetRef, targetRawText, allowEmpty) {
    const mp = safeGetState(() => window.MorphologyStudio?.getState?.(), 'ebi_morphology_studio_v1');
    if (!mp || !Array.isArray(mp.verses) || !mp.verses.length) return null;

    const colorKeys = mp.wordColors ? Object.keys(mp.wordColors) : [];
    const noteKeys = mp.wordNotes ? Object.keys(mp.wordNotes) : [];
    if (!allowEmpty && !colorKeys.length && !noteKeys.length && !(mp.manualNotes && mp.manualNotes.length)) return null;

    if (!isSamePassage(mp.passageRef, mp.rawText, targetRef, targetRawText)) return null;

    const flatTokens = [];
    const byVerseWordQueue = new Map(); // `${verse}|${lower}` -> array of entries
    const byGlobalWordQueue = new Map(); // `${lower}` -> array of entries

    mp.verses.forEach((v, vIdx) => {
      const words = String(v.text || '').trim().split(/\s+/).filter(Boolean);
      let prevCatId = '';
      words.forEach((rw, wIdx) => {
        const clean = cleanWord(rw);
        const lower = clean.toLowerCase();
        const key = `${vIdx}:${wIdx}`;
        const cEntry = mp.wordColors ? mp.wordColors[key] : null;
        const note = (mp.wordNotes && mp.wordNotes[key]) || '';
        const catId = cEntry ? cEntry.catId : '';
        const meta = catId ? DEFAULT_9_COLORS[catId] : null;
        const hex = catId ? getCustomColorHex(catId) : '';
        const dgTag = catId ? mapMorphCatToDiagramTag(catId, clean, prevCatId) : '';

        const item = {
          verse: String(v.verse || ''),
          vIdx,
          wIdx,
          raw: rw,
          clean,
          lower,
          catId,
          catLabel: meta ? meta.label : '',
          hex,
          dgTag,
          note
        };
        flatTokens.push(item);
        if (lower) {
          const vk = `${item.verse}|${lower}`;
          if (!byVerseWordQueue.has(vk)) byVerseWordQueue.set(vk, []);
          byVerseWordQueue.get(vk).push(item);

          if (!byGlobalWordQueue.has(lower)) byGlobalWordQueue.set(lower, []);
          byGlobalWordQueue.get(lower).push(item);
        }
        if (catId) prevCatId = catId;
      });
    });

    return {
      passageRef: mp.passageRef,
      coloredCount: colorKeys.length,
      notesCount: noteKeys.length,
      summaryNote: mp.summaryNote || '',
      manualNotes: mp.manualNotes || [],
      flatTokens,
      byVerseWordQueue,
      byGlobalWordQueue
    };
  }

  // ==========================================================================
  // PUENTE A: PASO 1 (MORFOLOGÍA) + PASO 2 (MARKUP) ➔ PASO 3 (FRASEO DIALS)
  // ==========================================================================
  function syncMorphologyToPhrasingLines(lines, passageRef, rawText) {
    const ctx = getMorphologyContext(passageRef, rawText, true);
    if (!ctx || !Array.isArray(lines) || !lines.length) {
      return { active: false, syncedColors: 0, syncedNotes: 0, clearedColors: 0 };
    }

    // Clonar colas por versículo y globales para consumir ocurrencias en orden exacto incluso tras dividir líneas
    const queues = new Map();
    ctx.byVerseWordQueue.forEach((arr, k) => queues.set(k, arr.slice()));
    const globalQueues = new Map();
    ctx.byGlobalWordQueue.forEach((arr, k) => globalQueues.set(k, arr.slice()));

    let syncedColors = 0;
    let clearedColors = 0;
    let syncedNotes = 0;

    lines.forEach(ln => {
      if (!ln || !ln.text) return;
      if (!ln.wordMarks || typeof ln.wordMarks !== 'object') ln.wordMarks = {};
      const words = String(ln.text).trim().split(/\s+/).filter(Boolean);
      words.forEach((rw, i) => {
        const clean = cleanWord(rw);
        const lower = clean.toLowerCase();
        if (!lower) return;
        const vk = `${String(ln.verse || '')}|${lower}`;
        const q = queues.get(vk);
        let hit = (q && q.length) ? q.shift() : null;
        if (!hit) {
          const gq = globalQueues.get(lower);
          if (gq && gq.length) hit = gq.shift();
        }

        const cur = ln.wordMarks[i] ? Object.assign({}, ln.wordMarks[i]) : {};
        let changed = false;

        if (hit && hit.catId && hit.hex) {
          cur.color = hit.hex;
          cur.catId = hit.catId;
          cur.fromMorphology = true;
          syncedColors++;
          changed = true;
        } else if (cur.fromMorphology) {
          // Si el usuario quitó el color en 1. Morfología, limpiarlo también aquí (sin tocar marcas manuales)
          delete cur.color;
          delete cur.catId;
          delete cur.fromMorphology;
          clearedColors++;
          changed = true;
        }

        if (hit && hit.note) {
          if (!cur.note || cur.noteFromMorphology) {
            cur.note = `[Paso 1] ${hit.note}`;
            cur.noteFromMorphology = true;
            syncedNotes++;
            changed = true;
          }
        } else if (cur.noteFromMorphology) {
          delete cur.note;
          delete cur.noteFromMorphology;
          changed = true;
        }

        if (changed) {
          if (!cur.color && !cur.note) delete ln.wordMarks[i];
          else ln.wordMarks[i] = cur;
        }
      });
    });

    return {
      active: ctx.coloredCount > 0 || ctx.notesCount > 0 || clearedColors > 0,
      hasColors: ctx.coloredCount > 0,
      syncedColors,
      clearedColors,
      syncedNotes,
      summaryNote: ctx.summaryNote
    };
  }

  // ==========================================================================
  // PUENTE D: PASO 1 (MORFOLOGÍA 9 COLORES) ➔ PASO 4 (ARQUEO / ARCING)
  // ==========================================================================
  function buildMorphologyWordMapForPropositions(propositions, passageRef, rawText) {
    const ctx = getMorphologyContext(passageRef, rawText, false);
    if (!ctx || !Array.isArray(propositions) || !propositions.length) {
      return { active: false, coloredCount: 0, matchedWords: 0, map: {} };
    }
    const queues = new Map();
    ctx.byVerseWordQueue.forEach((arr, k) => queues.set(k, arr.slice()));
    const globalQueues = new Map();
    ctx.byGlobalWordQueue.forEach((arr, k) => globalQueues.set(k, arr.slice()));

    const map = {};
    let matchedWords = 0;

    propositions.forEach((p, pIdx) => {
      const words = String(p.text || '').trim().split(/\s+/).filter(Boolean);
      const vStr = String(p.verse || '').replace(/[^0-9]/g, '');
      words.forEach((rw, wIdx) => {
        const lower = cleanWord(rw).toLowerCase();
        if (!lower) return;
        const vk = `${vStr}|${lower}`;
        const q = queues.get(vk);
        let hit = (q && q.length) ? q.shift() : null;
        if (!hit) {
          const gq = globalQueues.get(lower);
          if (gq && gq.length) hit = gq.shift();
        }
        if (hit && hit.catId && hit.hex) {
          map[`${pIdx}:${wIdx}`] = {
            catId: hit.catId,
            catLabel: hit.catLabel || hit.catId,
            hex: hit.hex,
            note: hit.note || ''
          };
          matchedWords++;
        }
      });
    });

    return {
      active: matchedWords > 0,
      coloredCount: ctx.coloredCount,
      matchedWords,
      map
    };
  }

  // ==========================================================================
  // SINCRONIZACIÓN GLOBAL SIN PÉRDIDAS (ACTUALIZA TODOS LOS MÓDULOS DESDE PASO 1)
  // ==========================================================================
  function syncAllModulesFromStep1(silent) {
    const updated = [];
    try {
      if (window.PhrasingStudio && typeof window.PhrasingStudio.syncFromMorphology === 'function') {
        const res = window.PhrasingStudio.syncFromMorphology(true);
        if (res && res.active) {
          updated.push(`3. DIALS (${res.syncedColors} col.${res.clearedColors ? `, -${res.clearedColors}` : ''})`);
        }
      }
    } catch (e) {}

    try {
      if (window.ArcingStudio && typeof window.ArcingStudio.refreshFromMorphology === 'function') {
        const arcRes = window.ArcingStudio.refreshFromMorphology(true);
        if (arcRes && arcRes.active) {
          updated.push(`4. Arcing (${arcRes.matchedWords} pal.)`);
        }
      }
    } catch (e) {}

    try {
      if (window.DiagrammingStudio && typeof window.DiagrammingStudio.getState === 'function') {
        const dgs = window.DiagrammingStudio.getState();
        if (dgs && dgs.rawText && getMorphologyContext(dgs.passageRef, dgs.rawText, true)) {
          if (typeof window.DiagrammingStudio.render === 'function') window.DiagrammingStudio.render();
          updated.push('5. Diagramming');
        }
      }
    } catch (e) {}

    try {
      if (window.CompendiumStudio && typeof window.CompendiumStudio.render === 'function') {
        window.CompendiumStudio.render();
        updated.push('6. Compendio');
      }
    } catch (e) {}

    if (!silent && window.EBIWorkspaceBridge && typeof window.EBIWorkspaceBridge.showToast === 'function') {
      if (updated.length) {
        window.EBIWorkspaceBridge.showToast(`🔄 Cambios sincronizados sin perder avances: ${updated.join(' · ')}`);
      } else {
        window.EBIWorkspaceBridge.showToast('🔄 Módulos actualizados (trabaja el mismo pasaje en 1. Morfología para propagar sus 9 colores)');
      }
    }
    return updated;
  }

  function getMarkupHintsForLine(verse, lineText, passageRef, rawText) {
    const mk = safeGetState(() => window.MarkupStudio?.getState?.(), 'ebi_markup_studio_v1');
    if (!mk || !isSamePassage(mk.passageRef, mk.rawText, passageRef, rawText)) {
      return { active: false, hits: [], coreIssue: '' };
    }
    const MK = window.MARKUP_KNOWLEDGE;
    const normLine = String(lineText || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const vStr = String(verse || '');

    const relSuggestionByTag = {
      cmd_purpose: { id: 'Purpose', es: 'Propósito' },
      cmd_means:   { id: 'Means', es: 'Medio (Instrumento)' },
      cmd_manner:  { id: 'Manner', es: 'Manera / Modo' },
      cmd_cond:    { id: 'Condition', es: 'Condición' },
      cmd_anchor:  { id: 'Ground', es: 'Fundamento / Razón' },
      tr_time:     { id: 'Temporal', es: 'Temporal' },
      tr_place:    { id: 'Locative', es: 'Locativa' },
      att_contrast:{ id: 'Negative', es: 'Contraste Negativo-Positivo' },
      att_simile:  { id: 'Comparison', es: 'Comparación' }
    };

    const hits = [];
    (mk.findings || []).forEach(f => {
      if (!f || (!f.text && !f.note)) return;
      if (f.verse && vStr && String(f.verse) !== vStr) return;
      const fNorm = String(f.text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
      if (fNorm && !normLine.includes(fNorm)) {
        // Probar si al menos la primera palabra significativa coincide en esa frase
        const firstSig = fNorm.split(/\s+/).find(w => w.length >= 3);
        if (!firstSig || !normLine.includes(firstSig)) return;
      }
      const tm = MK && MK.getTagMeta ? MK.getTagMeta(f.tagId) : null;
      hits.push({
        lensId: f.lensId,
        tagId: f.tagId,
        icon: tm ? tm.icon : '🔭',
        label: tm ? tm.label : f.tagId,
        color: tm ? tm.color : '#2563eb',
        text: f.text || '',
        pairText: f.pairText || '',
        category: f.category || '',
        note: f.note || '',
        suggestedRel: relSuggestionByTag[f.tagId] || null
      });
    });

    return {
      active: Boolean((mk.findings && mk.findings.length) || mk.coreIssue),
      coreIssue: mk.coreIssue || '',
      hits
    };
  }

  // ==========================================================================
  // PUENTE B: PASO 3 (FRASEO DIALS) ➔ PASO 4 (ARQUEO / ARCING)
  // ==========================================================================
  function mapDialsRelToArcing(dialsRel, subBeforeAnchor) {
    if (!dialsRel) return null;
    switch (dialsRel) {
      case 'Series':        return { relId: 'S', winner: 'coord' };
      case 'Progression':   return { relId: 'P', winner: 'coord' };
      case 'Alternative':   return { relId: 'A', winner: 'coord' };
      case 'Ground':        return subBeforeAnchor ? { relId: 'Inf', winner: 'bottom' } : { relId: 'G', winner: 'top' };
      case 'Inference':     return { relId: 'Inf', winner: 'bottom' };
      case 'Result':        return { relId: 'Ac/Res', winner: subBeforeAnchor ? 'top' : 'bottom' };
      case 'Purpose':
      case 'Advantage':
      case 'Disadvantage':  return { relId: 'Ac/Pur', winner: subBeforeAnchor ? 'top' : 'bottom' };
      case 'Condition':     return { relId: 'If/Th', winner: subBeforeAnchor ? 'bottom' : 'top' };
      case 'Temporal':      return { relId: 'T', winner: subBeforeAnchor ? 'bottom' : 'top' };
      case 'Locative':
      case 'Source':
      case 'Destination':
      case 'Separation':    return { relId: 'L', winner: subBeforeAnchor ? 'bottom' : 'top' };
      case 'Manner':
      case 'Means':
      case 'Agency':        return { relId: 'Ac/Mn', winner: subBeforeAnchor ? 'bottom' : 'top' };
      case 'Comparison':
      case 'Standard':      return { relId: 'Cf', winner: subBeforeAnchor ? 'bottom' : 'top' };
      case 'Negative':
      case 'Substitution':  return { relId: '-/+', winner: 'bottom' };
      case 'Explanation':
      case 'Content':
      case 'Context':
      case 'Distinction':
      case 'Accompaniment':
      case 'Reference':
      case 'Example':       return { relId: 'Id/Exp', winner: subBeforeAnchor ? 'bottom' : 'top' };
      case 'Answer':        return { relId: 'Q/A', winner: 'bottom' };
      case 'Concessive':    return { relId: 'Csv', winner: subBeforeAnchor ? 'bottom' : 'top' };
      default:              return null;
    }
  }

  function hasDialsForPassage(targetRef, targetRawText) {
    const ps = safeGetState(() => window.PhrasingStudio?.getState?.(), 'biblearc_phrasing_studio_v3');
    if (!ps || !Array.isArray(ps.lines) || !ps.lines.length) return null;
    if (targetRef || targetRawText) {
      if (!isSamePassage(ps.passageRef, ps.rawText, targetRef, targetRawText)) return null;
    }
    const meaningful = ps.lines.length > 1 || ps.lines.some(l => l.type || l.rel || l.genRel || (l.indent || 0) > 0);
    return meaningful ? ps : null;
  }

  function buildArcingFromDials(explicitPull) {
    const ps = safeGetState(() => window.PhrasingStudio?.getState?.(), 'biblearc_phrasing_studio_v3');
    if (!ps || !Array.isArray(ps.lines) || !ps.lines.length || !ps.rawText) return null;
    if (!explicitPull && ps.lines.length <= 1 && !ps.lines.some(l => l.rel || l.type)) return null;

    const propositions = [];
    const lineIdToPropIdx = new Map();

    // 1. Consolidar líneas de DIALS en proposiciones de Arcing (uniendo modificadores genitivos/prep cortos sin relación verbal propia)
    ps.lines.forEach((ln, idx) => {
      const txt = String(ln.text || '').replace(/…/g, '').replace(/\s+/g, ' ').trim();
      if (!txt) return;
      const wordCount = txt.split(/\s+/).length;
      const isPureNominalMod =
        idx > 0 &&
        !ln.rel &&
        (ln.indent || 0) > 0 &&
        (ln.type === 'Genitive' || ((ln.type === 'Prepositional' || ln.type === 'Appositional') && wordCount <= 4)) &&
        propositions.length > 0 &&
        String(propositions[propositions.length - 1].verse) === String(ln.verse);

      if (isPureNominalMod) {
        const host = propositions[propositions.length - 1];
        host.text = `${host.text.replace(/\s+$/, '')} ${txt}`;
        lineIdToPropIdx.set(ln.id, propositions.length - 1);
      } else {
        const pIdx = propositions.length;
        propositions.push({
          id: 'p_dl_' + (pIdx + 1),
          verse: String(ln.verse || '1'),
          label: '',
          text: txt
        });
        lineIdToPropIdx.set(ln.id, pIdx);
      }
    });

    // Numerar etiquetas 13a, 13b, 14a…
    const perVerseCount = {};
    const perVerseTotals = {};
    propositions.forEach(p => { perVerseTotals[p.verse] = (perVerseTotals[p.verse] || 0) + 1; });
    propositions.forEach(p => {
      const idxInV = perVerseCount[p.verse] || 0;
      perVerseCount[p.verse] = idxInV + 1;
      p.label = perVerseTotals[p.verse] > 1
        ? `${p.verse}${String.fromCharCode(97 + (idxInV % 26))}`
        : `${p.verse}`;
    });

    // 2. Traducir relaciones y anclas de DIALS a arcos curvos de Arcing
    const arcs = [];
    const usedSpans = new Set();

    ps.lines.forEach((ln, idx) => {
      if (!ln.rel) return;
      const mapped = mapDialsRelToArcing(ln.rel, false);
      if (!mapped) return;

      const subPropIdx = lineIdToPropIdx.get(ln.id);
      if (subPropIdx === undefined) return;

      let anchorLineId = ln.anchorId;
      if (!anchorLineId) {
        // Buscar la línea anterior con menor sangría (o la inmediatamente previa si es coordinada)
        const myIndent = ln.indent || 0;
        for (let j = idx - 1; j >= 0; j--) {
          const cand = ps.lines[j];
          if (mapped.winner === 'coord' && (cand.indent || 0) === myIndent) {
            anchorLineId = cand.id;
            break;
          }
          if ((cand.indent || 0) < myIndent) {
            anchorLineId = cand.id;
            break;
          }
        }
      }
      if (!anchorLineId) return;
      const anchorPropIdx = lineIdToPropIdx.get(anchorLineId);
      if (anchorPropIdx === undefined || anchorPropIdx === subPropIdx) return;

      const subBeforeAnchor = subPropIdx < anchorPropIdx;
      const dirMapped = mapDialsRelToArcing(ln.rel, subBeforeAnchor);
      if (!dirMapped) return;

      const startIdx = Math.min(subPropIdx, anchorPropIdx);
      const endIdx = Math.max(subPropIdx, anchorPropIdx);
      const spanKey = `${startIdx}:${endIdx}`;
      if (usedSpans.has(spanKey)) return;
      usedSpans.add(spanKey);

      const splitIdx = subBeforeAnchor ? subPropIdx : Math.max(startIdx, subPropIdx - 1);
      arcs.push({
        id: 'arc_dl_' + (arcs.length + 1),
        startIdx,
        endIdx,
        splitIdx: Math.min(endIdx - 1, Math.max(startIdx, splitIdx)),
        relId: dirMapped.relId,
        winner: dirMapped.winner,
        note: `Importado de 3. Fraseo DIALS (${ln.rel})`
      });
    });

    const mk = safeGetState(() => window.MarkupStudio?.getState?.(), 'ebi_markup_studio_v1');
    const mkSame = mk && isSamePassage(mk.passageRef, mk.rawText, ps.passageRef, ps.rawText);
    const mainSummary = (ps.savor && ps.savor.mainIdea && ps.savor.mainIdea.trim())
      || (mkSame && mk.coreIssue && mk.coreIssue.trim())
      || '';

    return {
      passageRef: ps.passageRef,
      rawText: ps.rawText,
      bibleMeta: ps.bibleMeta || null,
      propositions,
      arcs,
      mainSummary,
      dialsLinesCount: ps.lines.length
    };
  }

  // ==========================================================================
  // PUENTE C: PASO 1 (MORFOLOGÍA) + PASO 3 (DIALS) ➔ PASO 5 (DIAGRAMMING)
  // ==========================================================================
  function enrichDiagramWordBankTokens(tokens, passageRef, rawText) {
    const mpCtx = getMorphologyContext(passageRef, rawText);
    const dlState = hasDialsForPassage(passageRef, rawText);

    if (!mpCtx) {
      return {
        hasMorphology: false,
        matchedCount: 0,
        hasDials: Boolean(dlState),
        dialsLinesCount: dlState ? dlState.lines.length : 0,
        tokens
      };
    }

    const queues = new Map();
    mpCtx.byGlobalWordQueue.forEach((arr, k) => queues.set(k, arr.slice()));

    let matchedCount = 0;
    const enriched = (tokens || []).map(t => {
      const lw = String(t.clean || '').toLowerCase();
      const q = queues.get(lw);
      const hit = (q && q.length) ? q.shift() : null;
      if (!hit || !hit.catId) return t;
      matchedCount++;
      return Object.assign({}, t, {
        guessTag: hit.dgTag || t.guessTag,
        morphCatId: hit.catId,
        morphLabel: hit.catLabel,
        morphHex: hit.hex,
        morphNote: hit.note || ''
      });
    });

    return {
      hasMorphology: matchedCount > 0,
      matchedCount,
      hasDials: Boolean(dlState),
      dialsLinesCount: dlState ? dlState.lines.length : 0,
      tokens: enriched
    };
  }

  // Construye un diagrama Reed-Kellogg usando las palabras coloreadas del Paso 1 y las frases del Paso 3
  function buildDiagramFromUpstream(passageRef, rawText) {
    const mpCtx = getMorphologyContext(passageRef, rawText);
    const dlState = hasDialsForPassage(passageRef, rawText);
    if (!mpCtx && !dlState) return null;

    const queues = new Map();
    if (mpCtx) {
      mpCtx.byGlobalWordQueue.forEach((arr, k) => queues.set(k, arr.slice()));
    }

    function tagWordsWithPaso1(textStr) {
      const rawWords = String(textStr || '')
        .replace(/^\s*\d+\s+/, '')
        .replace(/…/g, '')
        .trim()
        .split(/\s+/)
        .filter(Boolean);

      return rawWords.map((rw, idx) => {
        const clean = cleanWord(rw);
        const lower = clean.toLowerCase();
        const q = queues.get(lower);
        const hit = (q && q.length) ? q.shift() : null;
        let catId = hit ? hit.catId : '';
        if (!catId && window.ExegesisLinguistics?.analyzeTokensOffline) {
          const single = window.ExegesisLinguistics.analyzeTokensOffline(clean);
          if (single && single[0] && single[0].catId) catId = single[0].catId;
        }
        return {
          idx,
          raw: rw,
          clean: clean || rw,
          lower,
          catId,
          note: hit ? hit.note : ''
        };
      });
    }

    const nodes = [];
    let seq = 1;
    const nextId = () => 'n_up_' + (seq++);
    let curY = 84;

    function layoutMainClause(clauseText, sourceLabel) {
      const toks = tagWordsWithPaso1(clauseText);
      if (!toks.length) return;

      let work = toks.slice();

      // 1. Conjunción inicial en Estante (Shelf)
      if (work.length > 2 && (COMMON_CONJUNCTIONS.has(work[0].lower) || work[0].catId === 'adverbio' && COMMON_CONJUNCTIONS.has(work[0].lower))) {
        const conjTok = work.shift();
        nodes.push({
          id: nextId(),
          type: 'shelf',
          x: 72,
          y: Math.max(36, curY - 48),
          width: 132,
          slots: [conjTok.clean],
          tags: ['Conj'],
          note: `Conjunción inicial (${sourceLabel})`
        });
      }

      // 2. Localizar el verbo finito priorizando 100% lo que el usuario coloreó como VERBO en el Paso 1
      let verbIdx = work.findIndex(t => t.catId === 'verbo' && !/(ando|iendo|yendo|ar|er|ir)$/i.test(t.lower));
      if (verbIdx < 0) verbIdx = work.findIndex(t => t.catId === 'verbo');
      if (verbIdx < 0) verbIdx = work.findIndex(t => COPULATIVE_VERBS.has(t.lower));

      const prepExtras = [];
      const genExtras = [];
      const adjAdvExtras = [];

      if (verbIdx < 0) {
        // Frase nominal / título sin verbo explícito
        nodes.push({
          id: nextId(),
          type: 'clause-sv',
          x: 72,
          y: curY,
          width: 348,
          slots: [work.map(t => t.clean).join(' '), '(es)'],
          tags: ['S', 'Vl'],
          note: `Expresión nominal (${sourceLabel})`
        });
        curY += 84;
        return;
      }

      const verbTok = work[verbIdx];
      const isCop = COPULATIVE_VERBS.has(verbTok.lower);
      const beforeVerb = work.slice(0, verbIdx);
      const afterVerb = work.slice(verbIdx + 1);

      // Sujeto + clíticos pronominales antepuestos al verbo (ej. "Él nos" -> Sujeto "Él", OD/OI "nos")
      const CLITICS = new Set(['me', 'te', 'se', 'nos', 'os', 'lo', 'la', 'los', 'las', 'le', 'les']);
      const subjTokens = [];
      const cliticObjects = [];
      beforeVerb.forEach(t => {
        if (CLITICS.has(t.lower)) cliticObjects.push(t.clean);
        else if (t.catId === 'adverbio' && !COMMON_CONJUNCTIONS.has(t.lower)) adjAdvExtras.push({ text: t.clean, tag: 'Adv' });
        else subjTokens.push(t);
      });

      // Separar modificadores preposicionales y genitivos posteriores al verbo usando tus colores del Paso 1
      const coreObjTokens = [];
      for (let i = 0; i < afterVerb.length; i++) {
        const t = afterVerb[i];
        const isGenStart = t.catId === 'genitivo' || t.lower === 'de' || t.lower === 'del';
        const isPrepStart = t.catId === 'preposicion' || ['en', 'con', 'por', 'para', 'sobre', 'hacia', 'entre', 'sin', 'ante', 'bajo', 'desde', 'hasta', 'al'].includes(t.lower);

        if (isGenStart && i + 1 < afterVerb.length) {
          const chunk = [t.clean];
          let j = i + 1;
          while (j < afterVerb.length && !COMMON_CONJUNCTIONS.has(afterVerb[j].lower) && afterVerb[j].catId !== 'preposicion' && afterVerb[j].catId !== 'verbo' && chunk.length < 5) {
            chunk.push(afterVerb[j].clean);
            if (afterVerb[j].catId === 'sustantivo' || afterVerb[j].catId === 'adjetivo') {
              if (j + 1 < afterVerb.length && afterVerb[j + 1].catId === 'adjetivo') {
                chunk.push(afterVerb[j + 1].clean);
                j++;
              }
              j++;
              break;
            }
            j++;
          }
          genExtras.push(chunk.join(' '));
          i = j - 1;
        } else if (isPrepStart && !(t.lower === 'a' && coreObjTokens.length === 0) && i + 1 < afterVerb.length) {
          const prepWord = t.clean;
          const opChunk = [];
          let j = i + 1;
          while (j < afterVerb.length && !COMMON_CONJUNCTIONS.has(afterVerb[j].lower) && afterVerb[j].catId !== 'verbo' && afterVerb[j].catId !== 'genitivo' && afterVerb[j].lower !== 'de' && afterVerb[j].lower !== 'del' && opChunk.length < 4) {
            if (opChunk.length > 0 && afterVerb[j].catId === 'preposicion') break;
            opChunk.push(afterVerb[j].clean);
            j++;
          }
          if (opChunk.length) {
            prepExtras.push({ prep: prepWord, op: opChunk.join(' ') });
            i = j - 1;
          } else {
            coreObjTokens.push(t);
          }
        } else if (t.catId === 'adverbio' && !COMMON_CONJUNCTIONS.has(t.lower)) {
          adjAdvExtras.push({ text: t.clean, tag: 'Adv' });
        } else {
          coreObjTokens.push(t);
        }
      }

      // Extraer adjetivos calificativos marcados en Paso 1 del núcleo del sujeto u objeto si hay sustantivo
      const subjNouns = [];
      subjTokens.forEach(t => {
        if (t.catId === 'adjetivo' && subjNouns.length > 0) adjAdvExtras.push({ text: t.clean, tag: 'Adj', onSubject: true });
        else subjNouns.push(t.clean);
      });
      const subjText = subjNouns.join(' ') || '(X)';

      const objNouns = cliticObjects.slice();
      coreObjTokens.forEach(t => {
        if (t.catId === 'adjetivo' && objNouns.length > 0 && !isCop) adjAdvExtras.push({ text: t.clean, tag: 'Adj', onSubject: false });
        else objNouns.push(t.clean);
      });
      const objText = objNouns.join(' ');

      let baseType = 'clause-sv';
      let baseSlots = [subjText, verbTok.clean];
      let baseTags = ['S', 'Vi'];
      if (isCop && objText) {
        baseType = 'clause-svpn';
        baseSlots = [subjText, verbTok.clean, objText];
        baseTags = ['S', 'Vl', 'PN'];
      } else if (objText) {
        baseType = 'clause-svo';
        baseSlots = [subjText, verbTok.clean, objText];
        baseTags = ['S', 'Vt', 'DO'];
      }

      const baseWidth = Math.max(baseType === 'clause-sv' ? 288 : 432, Math.min(600, (subjText.length + verbTok.clean.length + objText.length) * 9 + 150));
      const baseY = curY;
      nodes.push({
        id: nextId(),
        type: baseType,
        x: 72,
        y: baseY,
        width: baseWidth,
        slots: baseSlots,
        tags: baseTags,
        note: `Núcleo construido desde ${sourceLabel}${verbTok.note ? ' · Nota Paso 1: ' + verbTok.note : ''}`
      });

      let terraceY = baseY;
      let rightX = 216;

      adjAdvExtras.forEach(m => {
        nodes.push({
          id: nextId(),
          type: 'left-terrace',
          x: m.onSubject ? 96 : 240,
          y: terraceY,
          width: Math.max(144, m.text.length * 9 + 64),
          slots: [m.text],
          tags: [m.tag],
          note: `${m.tag === 'Adj' ? 'Adjetivo' : 'Adverbio'} identificado en 1. Morfología`
        });
        terraceY += 48;
      });

      prepExtras.forEach(pp => {
        nodes.push({
          id: nextId(),
          type: 'prep-phrase',
          x: rightX,
          y: terraceY,
          width: Math.max(228, (pp.prep.length + pp.op.length) * 8.5 + 84),
          slots: [pp.prep, pp.op],
          tags: ['Prep', 'OP'],
          note: 'Frase preposicional identificada desde 1. Morfología'
        });
        terraceY += 52;
      });

      genExtras.forEach(gt => {
        nodes.push({
          id: nextId(),
          type: 'left-terrace',
          x: rightX + 36,
          y: terraceY,
          width: Math.max(192, gt.length * 8.5 + 64),
          slots: [gt],
          tags: ['Gen'],
          note: 'Construcción genitiva identificada desde 1. Morfología'
        });
        terraceY += 48;
      });

      curY = Math.max(baseY + 84, terraceY + 54);
    }

    // Si existe estructura en 3. Fraseo DIALS, convertir cada línea según su Tipo de Frase DIALS + Morfología Paso 1
    if (dlState && dlState.lines.length >= 2) {
      const srcLbl = mpCtx ? '1. Morfología + 3. Fraseo DIALS' : '3. Fraseo DIALS';
      dlState.lines.forEach(ln => {
        const txt = String(ln.text || '').replace(/…/g, '').trim();
        if (!txt) return;
        const isMain = (ln.indent || 0) === 0 && (!ln.type || ln.type === 'Unmarked' || (ln.type === 'Conjunction' && (!ln.rel || ['Series', 'Progression', 'Alternative'].includes(ln.rel))));

        if (isMain) {
          layoutMainClause(txt, srcLbl);
          return;
        }

        const toks = tagWordsWithPaso1(txt);
        if (!toks.length) return;

        if (ln.type === 'Participle') {
          const partWord = toks[0].clean;
          const rest = toks.slice(1).map(t => t.clean).join(' ');
          nodes.push({
            id: nextId(),
            type: 'vert-terrace',
            x: 204,
            y: Math.max(84, curY - 36),
            width: Math.max(252, (partWord.length + rest.length) * 8.5 + 90),
            slots: [partWord, rest],
            tags: ['Part', rest ? 'DO' : ''],
            note: `Frase de Participio de 3. DIALS${ln.rel ? ' (' + ln.rel + ')' : ''}`
          });
          curY += 58;
        } else if (ln.type === 'Infinitive') {
          const infIdx = toks.findIndex(t => /(ar|er|ir|arse|erse|irse)$/i.test(t.lower));
          const splitAt = infIdx >= 0 ? infIdx + 1 : 1;
          const infHead = toks.slice(0, splitAt).map(t => t.clean).join(' ');
          const rest = toks.slice(splitAt).map(t => t.clean).join(' ');
          nodes.push({
            id: nextId(),
            type: 'inf-terrace',
            x: 204,
            y: Math.max(84, curY - 36),
            width: Math.max(252, (infHead.length + rest.length) * 8.5 + 96),
            slots: [infHead, rest],
            tags: ['Inf', rest ? 'DO' : ''],
            note: `Frase de Infinitivo de 3. DIALS${ln.rel ? ' (' + ln.rel + ')' : ''}`
          });
          curY += 58;
        } else if (ln.type === 'Relative') {
          const vIdx = toks.findIndex((t, i) => i > 0 && t.catId === 'verbo');
          const relHead = vIdx > 0 ? toks.slice(0, vIdx).map(t => t.clean).join(' ') : toks[0].clean;
          const rVerb = vIdx > 0 ? toks[vIdx].clean : (toks[1] ? toks[1].clean : 'verbo');
          const rObj = vIdx > 0 ? toks.slice(vIdx + 1).map(t => t.clean).join(' ') : toks.slice(2).map(t => t.clean).join(' ');
          nodes.push({
            id: nextId(),
            type: 'connector',
            x: 228,
            y: Math.max(84, curY - 30),
            width: Math.max(312, (relHead.length + rVerb.length + rObj.length) * 8.5 + 108),
            slots: [relHead, rVerb, rObj],
            tags: ['Rel', 'Vt', rObj ? 'DO' : ''],
            note: `Cláusula Relativa de 3. DIALS${ln.targetWord ? ' → «' + ln.targetWord + '»' : ''}`
          });
          curY += 66;
        } else if (ln.type === 'Prepositional') {
          const prep = toks[0].clean;
          const op = toks.slice(1).map(t => t.clean).join(' ') || 'objeto';
          nodes.push({
            id: nextId(),
            type: 'prep-phrase',
            x: 228,
            y: Math.max(84, curY - 36),
            width: Math.max(240, (prep.length + op.length) * 8.5 + 84),
            slots: [prep, op],
            tags: ['Prep', 'OP'],
            note: `Frase Preposicional de 3. DIALS${ln.rel ? ' (' + ln.rel + ')' : ''}`
          });
          curY += 54;
        } else if (ln.type === 'Genitive') {
          const genTxt = toks.map(t => t.clean).join(' ');
          nodes.push({
            id: nextId(),
            type: 'left-terrace',
            x: 264,
            y: Math.max(84, curY - 36),
            width: Math.max(192, genTxt.length * 8.5 + 64),
            slots: [genTxt],
            tags: ['Gen'],
            note: `Frase Genitiva de 3. DIALS${ln.genRel ? ' (' + ln.genRel + ')' : ''}`
          });
          curY += 50;
        } else if (ln.type === 'Appositional') {
          const appTxt = toks.map(t => t.clean).join(' ');
          nodes.push({
            id: nextId(),
            type: 'appositive',
            x: 264,
            y: Math.max(84, curY - 36),
            width: Math.max(204, appTxt.length * 8.5 + 64),
            slots: [appTxt],
            tags: ['App'],
            note: 'Frase Aposicional (=) de 3. DIALS'
          });
          curY += 50;
        } else if (ln.type === 'Substantival') {
          const conj = toks[0].clean;
          const vIdx = toks.findIndex((t, i) => i > 0 && t.catId === 'verbo');
          const sTxt = vIdx > 1 ? toks.slice(1, vIdx).map(t => t.clean).join(' ') : '(X)';
          const vTxt = vIdx > 0 ? toks.slice(vIdx).map(t => t.clean).join(' ') : toks.slice(1).map(t => t.clean).join(' ');
          nodes.push({
            id: nextId(),
            type: 'pedestal',
            x: 216,
            y: Math.max(84, curY - 30),
            width: Math.max(300, (conj.length + sTxt.length + vTxt.length) * 8.5 + 96),
            slots: [conj, sTxt, vTxt],
            tags: ['Conj', 'S', 'Vt'],
            note: `Cláusula Sustantival (Pedestal ⏊) de 3. DIALS${ln.rel ? ' (' + ln.rel + ')' : ''}`
          });
          curY += 66;
        } else {
          // Cláusula subordinada con conjunción (Terraza Derecha)
          const conj = toks[0].clean;
          const vIdx = toks.findIndex((t, i) => i > 0 && t.catId === 'verbo');
          const sTxt = vIdx > 1 ? toks.slice(1, vIdx).map(t => t.clean).join(' ') : '(X)';
          const vTxt = vIdx > 0 ? toks.slice(vIdx).map(t => t.clean).join(' ') : toks.slice(1).map(t => t.clean).join(' ');
          nodes.push({
            id: nextId(),
            type: 'right-terrace',
            x: 192,
            y: Math.max(84, curY - 30),
            width: Math.max(336, (conj.length + sTxt.length + vTxt.length) * 8.5 + 108),
            slots: [conj, sTxt, vTxt],
            tags: ['Conj', 'S', 'Vt'],
            note: `Cláusula Subordinada de 3. DIALS${ln.rel ? ' (' + ln.rel + ')' : ''}`
          });
          curY += 66;
        }
      });

      return {
        nodes,
        sourceSummary: mpCtx ? '1. Morfología (9 Colores) + 3. Fraseo DIALS' : '3. Fraseo DIALS'
      };
    }

    // Si solo existe 1. Morfología (sin DIALS), dividir oraciones/cláusulas coordinadas y diagramar con los colores del Paso 1
    const rawClean = String(rawText || '').replace(/^\s*\d+\s+/gm, '').trim();
    const clauseParts = rawClean
      .split(/(?<=[.;:])\s+|\s+(?=y\s+nos\b|pero\b|sino\b|porque\b|para\s+que\b|en\s+quien\b)/i)
      .map(s => s.trim())
      .filter(Boolean);

    clauseParts.forEach(cl => layoutMainClause(cl, '1. Morfología (9 Colores)'));
    return {
      nodes,
      sourceSummary: '1. Morfología (9 Colores)'
    };
  }

  return {
    isSamePassage,
    getMorphologyContext,
    syncMorphologyToPhrasingLines,
    buildMorphologyWordMapForPropositions,
    syncAllModulesFromStep1,
    getMarkupHintsForLine,
    hasDialsForPassage,
    buildArcingFromDials,
    enrichDiagramWordBankTokens,
    buildDiagramFromUpstream
  };
})();
