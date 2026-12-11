/* ============================================================================
   ATELIER EBI — MOTOR LINGÜÍSTICO HÍBRIDO (3 NIVELES) + ADMIN + SYNC GITHUB
   ----------------------------------------------------------------------------
   Jerarquía exacta para Morfología (9 Colores), Fraseo, Gramática y Diagramming:
     1. Base Interlineal / Etiquetada (NT / AT elegida por Admin) + CAMR_AF
     2. Diccionario Personalizado de Admin (offline-linguistics-custom.js + borrador localStorage)
        * Con opción «Forzar sobre interlineal» para excepciones puntuales
     3. Motor Heurístico Base (curso-fraseo/data/offline-linguistics.js)
   ============================================================================ */
(function () {
  'use strict';

  const DRAFT_KEY = 'ebi_linguistics_hybrid_draft_v1';
  const GH_CFG_KEY = 'ebi_linguistics_gh_cfg_v1';
  const GH_TOK_SESSION_KEY = 'ebi_linguistics_gh_tok_sess_v1';

  const EBI_CATEGORIES = [
    { id: 'sustantivo',   label: 'Sustantivo',          short: 'Sustantivos',   hex: '#dc3545', icon: '🔴' },
    { id: 'verbo',        label: 'Verbo',               short: 'Verbos',        hex: '#28a745', icon: '🟢' },
    { id: 'pronombre',    label: 'Pronombre',           short: 'Pronombres',    hex: '#6f42c1', icon: '🟣' },
    { id: 'determinante', label: 'Artículo / Det.',     short: 'Determinantes', hex: '#fd7e14', icon: '🟠' },
    { id: 'genitivo',     label: 'Genitivo (de / del)', short: 'Genitivos',     hex: '#007bff', icon: '🔵' },
    { id: 'preposicion',  label: 'Preposición',         short: 'Preposiciones', hex: '#eab308', icon: '🟡' },
    { id: 'adjetivo',     label: 'Adjetivo',            short: 'Adjetivos',     hex: '#e91e63', icon: '🌸' },
    { id: 'adverbio',     label: 'Adverbio / Conj.',    short: 'Adv. / Conj.',  hex: '#6c757d', icon: '⚪' },
    { id: 'secundario',   label: 'Secundario / Part.',  short: 'Secundarios',   hex: '#b19cd9', icon: '🪻' }
  ];

  // Palabras funcionales en español que no deben ser sobrescritas con Sustantivo/Verbo/Adjetivo
  // cuando una glosa interlineal agrupa varias palabras (ej. «en el principio» -> N-DSM).
  const ES_FUNCTION_WORDS = new Set([
    'el', 'la', 'los', 'las', 'lo', 'un', 'una', 'unos', 'unas',
    'de', 'del', 'al', 'a', 'en', 'por', 'para', 'con', 'sin', 'sobre',
    'entre', 'hacia', 'hasta', 'desde', 'ante', 'bajo', 'contra', 'segun', 'tras',
    'y', 'e', 'o', 'u', 'ni', 'que', 'pero', 'mas', 'sino', 'porque', 'pues',
    'si', 'como', 'cuando', 'donde', 'mientras', 'aunque', 'no', 'tambien',
    'me', 'te', 'se', 'nos', 'os', 'le', 'les', 'mi', 'mis', 'tu', 'tus',
    'su', 'sus', 'nuestro', 'nuestra', 'nuestros', 'nuestras', 'vuestro', 'vuestra'
  ]);

  const NT_BOOK_SLUGS = new Set([
    'mateo', 'marcos', 'lucas', 'juan', 'hechos', 'romanos',
    '1corintios', '2corintios', 'galatas', 'efesios', 'filipenses', 'colosenses',
    '1tesalonicenses', '2tesalonicenses', '1timoteo', '2timoteo', 'tito', 'filemon',
    'hebreos', 'santiago', '1pedro', '2pedro', '1juan', '2juan', '3juan', 'judas', 'apocalipsis',
    'mat', 'mr', 'mc', 'lc', 'jn', 'hch', 'rom', '1co', '2co', 'gal', 'ef', 'fil', 'col',
    '1ts', '2ts', '1ti', '2ti', 'tit', 'flm', 'heb', 'stg', '1p', '2p', '1jn', '2jn', '3jn', 'jud', 'ap'
  ]);

  let baseAnalyzeFn = null;
  let hookedLinguistics = false;
  let adminModalTab = 'dict'; // 'dict' | 'interlinears' | 'github'
  let dictSearchQuery = '';
  let dictFilterCat = 'all';
  let lastTestResultHtml = '';
  let ghStatusMsg = '';
  let ghBusy = false;

  // Caché en memoria: huella de texto de versículo -> arreglo alineado por palabra
  // Map<verseFingerprint, { bookName, chapter, verse, testament, bibleId, bibleShort, tokensMap: Array<hit|null> }>
  const verseInterlinearCache = new Map();
  // Caché de referencias directas: "bookId|chapter|verse" -> resultado
  const refInterlinearCache = new Map();

  let store = {
    version: 1,
    updatedAt: '',
    interlinearPrefs: {
      useInterlinearFirst: true,
      ntBibleId: '',
      atBibleId: ''
    },
    extraTaggedBibles: [],
    entries: [],
    dirty: false
  };

  function uid(p) {
    return (p || 'lh_') + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normWord(s) {
    return String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\u0370-\u03ff\u0590-\u05ff]+/gi, '')
      .trim();
  }

  function normPhrase(s) {
    return String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[«»"“”‘’',.;:!?()[\]{}—–-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function verseFingerprint(text) {
    return normPhrase(text);
  }

  function getCatMeta(catId) {
    return EBI_CATEGORIES.find(c => c.id === catId) || EBI_CATEGORIES[0];
  }

  function toast(msg) {
    if (window.EBIWorkspaceBridge && typeof window.EBIWorkspaceBridge.showToast === 'function') {
      window.EBIWorkspaceBridge.showToast(msg);
      return;
    }
    const old = document.getElementById('ebiHybridToast');
    if (old) old.remove();
    const el = document.createElement('div');
    el.id = 'ebiHybridToast';
    el.className = 'ebi-hybrid-toast';
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => { if (el.parentNode) el.remove(); }, 3400);
  }

  // ==========================================================================
  // 1. DETECCIÓN SEGURA DEL MODO ADMINISTRADOR (EBIAuthGate)
  // ==========================================================================
  function isAdmin() {
    try {
      const gate = window.EBIAuthGate;
      if (gate) {
        if (typeof gate.isAdminUnlocked === 'function') return Boolean(gate.isAdminUnlocked());
        if (typeof gate.isAdmin === 'function') return Boolean(gate.isAdmin());
        if (typeof gate.getState === 'function') {
          const gs = gate.getState();
          if (gs && typeof gs.adminUnlocked === 'boolean') return gs.adminUnlocked;
          if (gs && typeof gs.isAdmin === 'boolean') return gs.isAdmin;
        }
      }
      const pill = document.getElementById('btnAdminSessionToggle');
      if (pill) {
        if (pill.classList.contains('ebi-admin-pill-active')) return true;
        if (pill.classList.contains('ebi-admin-pill-locked')) return false;
      }
      // Si el banner de configuración muestra unlocked
      const banner = document.getElementById('ebiConfigAdminBanner');
      if (banner && banner.querySelector('.ebi-config-admin-banner.unlocked')) return true;
      if (banner && banner.querySelector('.ebi-config-admin-banner.locked')) return false;
    } catch (e) {}
    return false;
  }

  function requireAdmin(actionLabel) {
    if (isAdmin()) return true;
    toast(`🔒 Solo disponible en modo Administrador (${actionLabel || 'desbloquea tu sesión Admin arriba'}).`);
    return false;
  }

  // ==========================================================================
  // 2. CARGA Y PERSISTENCIA (offline-linguistics-custom.js + localStorage)
  // ==========================================================================
  function normalizeEntry(raw) {
    if (!raw || !raw.term) return null;
    const term = String(raw.term).trim();
    const catId = EBI_CATEGORIES.some(c => c.id === raw.catId) ? raw.catId : 'sustantivo';
    return {
      id: raw.id || uid('ent_'),
      term,
      norm: normPhrase(term),
      catId,
      detail: String(raw.detail || '').trim(),
      forceOverInterlinear: Boolean(raw.forceOverInterlinear),
      note: String(raw.note || '').trim(),
      createdAt: raw.createdAt || new Date().toISOString()
    };
  }

  function normalizeExtraBible(raw) {
    if (!raw || !raw.id) return null;
    const id = String(raw.id).trim().replace(/\s+/g, '_');
    return {
      id,
      slug: String(raw.slug || id.toLowerCase()).trim(),
      shortTitle: String(raw.shortTitle || id).trim(),
      name: String(raw.name || raw.shortTitle || id).trim(),
      type: String(raw.type || 'interlinear').trim(),
      testament: String(raw.testament || 'BOTH').toUpperCase(), // 'NT' | 'AT' | 'BOTH'
      hasStrong: raw.hasStrong !== false,
      hasMorph: raw.hasMorph !== false,
      isInterlinear: raw.isInterlinear !== false,
      format: String(raw.format || 'tokenized').trim(),
      globalNs: String(raw.globalNs || '__EXEGESIS_INTERLINEAR__').trim(),
      globalKey: String(raw.globalKey || id).trim(),
      jsonPath: String(raw.jsonPath || '').trim(),
      jsPath: String(raw.jsPath || '').trim()
    };
  }

  function loadStore() {
    const fileData = (window.__EBI_CUSTOM_LINGUISTICS__ && typeof window.__EBI_CUSTOM_LINGUISTICS__ === 'object')
      ? window.__EBI_CUSTOM_LINGUISTICS__
      : {};

    let draftData = null;
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) draftData = JSON.parse(raw);
    } catch (e) {}

    // Si hay borrador local y es más reciente (o marcado dirty), usarlo sobre el archivo base
    const useDraft = Boolean(draftData && (draftData.dirty || !fileData.updatedAt || (draftData.updatedAt && draftData.updatedAt >= fileData.updatedAt)));
    const src = useDraft ? draftData : fileData;

    const prefs = Object.assign(
      { useInterlinearFirst: true, ntBibleId: '', atBibleId: '' },
      fileData.interlinearPrefs || {},
      (src && src.interlinearPrefs) || {}
    );

    const extraMap = new Map();
    (Array.isArray(fileData.extraTaggedBibles) ? fileData.extraTaggedBibles : []).forEach(b => {
      const nb = normalizeExtraBible(b);
      if (nb) extraMap.set(nb.id.toUpperCase(), nb);
    });
    if (useDraft && Array.isArray(draftData.extraTaggedBibles)) {
      extraMap.clear();
      draftData.extraTaggedBibles.forEach(b => {
        const nb = normalizeExtraBible(b);
        if (nb) extraMap.set(nb.id.toUpperCase(), nb);
      });
    }

    const entriesList = (Array.isArray(src.entries) ? src.entries : [])
      .map(normalizeEntry)
      .filter(Boolean);

    store = {
      version: 1,
      updatedAt: String(src.updatedAt || ''),
      interlinearPrefs: prefs,
      extraTaggedBibles: Array.from(extraMap.values()),
      entries: entriesList,
      dirty: Boolean(useDraft && draftData.dirty)
    };
  }

  function saveDraft(markDirty) {
    store.updatedAt = new Date().toISOString();
    if (markDirty !== false) store.dirty = true;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(store));
    } catch (e) {}
    // Actualizar objeto global en vivo para que la sesión refleje cambios al instante
    window.__EBI_CUSTOM_LINGUISTICS__ = buildExportPayload();
    // Limpiar caché de versículos si cambiaron preferencias interlineales
    syncAdminTopbarButton();
  }

  function buildExportPayload() {
    return {
      version: 1,
      updatedAt: store.updatedAt || new Date().toISOString(),
      interlinearPrefs: {
        useInterlinearFirst: Boolean(store.interlinearPrefs.useInterlinearFirst),
        ntBibleId: String(store.interlinearPrefs.ntBibleId || ''),
        atBibleId: String(store.interlinearPrefs.atBibleId || '')
      },
      extraTaggedBibles: (store.extraTaggedBibles || []).map(b => ({
        id: b.id,
        slug: b.slug,
        shortTitle: b.shortTitle,
        name: b.name,
        type: b.type,
        testament: b.testament,
        hasStrong: Boolean(b.hasStrong),
        hasMorph: Boolean(b.hasMorph),
        isInterlinear: Boolean(b.isInterlinear),
        format: b.format,
        globalNs: b.globalNs,
        globalKey: b.globalKey,
        jsonPath: b.jsonPath,
        jsPath: b.jsPath
      })),
      entries: (store.entries || []).map(e => ({
        id: e.id,
        term: e.term,
        catId: e.catId,
        detail: e.detail || '',
        forceOverInterlinear: Boolean(e.forceOverInterlinear),
        note: e.note || '',
        createdAt: e.createdAt || ''
      }))
    };
  }

  function generateCustomJsFileText() {
    const payload = buildExportPayload();
    return [
      '/* ============================================================================',
      '   ATELIER EBI — DICCIONARIO LINGÜÍSTICO PERSONALIZADO Y PREFERENCIAS INTERLINEALES',
      '   Generado y sincronizado desde el Panel de Administrador de Atelier EBI.',
      '   ============================================================================ */',
      `window.__EBI_CUSTOM_LINGUISTICS__ = ${JSON.stringify(payload, null, 2)};`,
      ''
    ].join('\n');
  }

  // ==========================================================================
  // 3. SELECCIÓN DINÁMICA DE INTERLINEALES (NT / AT) Y DECODIFICACIÓN CAMR_AF
  // ==========================================================================
  function getAllTaggedBibles() {
    let base = [];
    if (window.EBIConcordance && typeof window.EBIConcordance.getTaggedBibleCatalog === 'function') {
      base = window.EBIConcordance.getTaggedBibleCatalog() || [];
    } else if (window.EBIBibleRegistry && typeof window.EBIBibleRegistry.getTaggedBibles === 'function') {
      base = window.EBIBibleRegistry.getTaggedBibles() || [];
    }
    const map = new Map();
    base.forEach(b => { if (b && b.id) map.set(String(b.id).toUpperCase(), b); });
    (store.extraTaggedBibles || []).forEach(b => {
      if (b && b.id && !map.has(String(b.id).toUpperCase())) {
        map.set(String(b.id).toUpperCase(), b);
      }
    });
    return Array.from(map.values());
  }

  function detectTestamentFromBook(bookName) {
    if (!bookName) return '';
    const norm = normWord(bookName);
    if (!norm) return '';
    if (window.ExegesisBibleStore && Array.isArray(window.ExegesisBibleStore.BOOK_CATALOG)) {
      const cat = window.ExegesisBibleStore.BOOK_CATALOG;
      const entry = typeof window.ExegesisBibleStore.resolveBookEntry === 'function'
        ? window.ExegesisBibleStore.resolveBookEntry(bookName)
        : null;
      if (entry) {
        if (entry.testament) return String(entry.testament).toUpperCase();
        const idx = cat.findIndex(b => b.id === entry.id);
        if (idx >= 0) return idx >= 39 ? 'NT' : 'AT';
      }
    }
    if (NT_BOOK_SLUGS.has(norm)) return 'NT';
    return 'AT';
  }

  function parseRefString(refStr) {
    const s = String(refStr || '').trim();
    const m = s.match(/^([1-3]?\s*[A-Za-zÁÉÍÓÚáéíóúÑñ\.]+(?:\s+[A-Za-zÁÉÍÓÚáéíóúÑñ\.]+)?)\s+(\d+)/);
    if (!m) return null;
    return { bookName: m[1].trim(), chapter: parseInt(m[2], 10) || 1 };
  }

  function getActiveReadingVersion(overrideVer) {
    if (overrideVer) return String(overrideVer).trim().toUpperCase();
    try {
      const barVer = document.getElementById('phrasingBibleVersion');
      if (barVer && barVer.value) return String(barVer.value).trim().toUpperCase();
    } catch (e) {}
    return 'LBLA';
  }

  function isByzantineReadingVersion(ver) {
    const v = String(ver || '').trim().toUpperCase();
    return v === 'RVR1960' || v === 'RVC' || v === 'RV1960' || v === 'RVR1909' || v === 'RV1909';
  }

  function getPreferredTaggedBibleId(bookNameOrTestament, opts) {
    const list = getAllTaggedBibles();
    if (!list.length) return 'RV1960_SM';

    const o = opts || {};
    const requireMorph = Boolean(o.requireMorph);
    const readingVer = getActiveReadingVersion(o.readingVersion);

    let test = '';
    const raw = String(bookNameOrTestament || '').trim();
    if (raw.toUpperCase() === 'NT' || raw.toUpperCase() === 'AT' || raw.toUpperCase() === 'OT') {
      test = raw.toUpperCase() === 'OT' ? 'AT' : raw.toUpperCase();
    } else if (raw) {
      test = detectTestamentFromBook(raw);
    }

    const prefs = store.interlinearPrefs || {};
    const findById = (id) => id ? list.find(x => String(x.id).toUpperCase() === String(id).toUpperCase()) : null;
    const isScopeCompatible = (b, t) => {
      const sc = String(b.scope || b.testament || 'FULL').toUpperCase();
      if (t === 'NT') return sc !== 'OT' && sc !== 'AT';
      if (t === 'AT') return sc !== 'NT';
      return true;
    };

    if (test === 'NT') {
      const chosen = findById(prefs.ntBibleId);
      if (chosen && (!requireMorph || chosen.hasMorph)) return chosen.id;
      // Familia textual NT: para morfología/auto-coloreado prioriza 1:1 (iBY+/iNA27+); para vista interlineal prioriza TAGNT+
      const preferOrder = requireMorph
        ? (isByzantineReadingVersion(readingVer)
            ? ['IBY', 'INA27', 'TAGNT_SM', 'TGNT_SM', 'RV1960_SM']
            : ['INA27', 'TAGNT_SM', 'IBY', 'TGNT_SM', 'RV1960_SM'])
        : (isByzantineReadingVersion(readingVer)
            ? ['TAGNT_SM', 'IBY', 'INA27', 'TGNT_SM', 'RV1960_SM']
            : ['TAGNT_SM', 'INA27', 'IBY', 'TGNT_SM', 'RV1960_SM']);
      for (let i = 0; i < preferOrder.length; i++) {
        const hit = findById(preferOrder[i]);
        if (hit && (!requireMorph || hit.hasMorph)) return hit.id;
      }
      const autoNt = list.find(b => isScopeCompatible(b, 'NT') && (!requireMorph || b.hasMorph) && (b.isInterlinear || /na27|na28|iby|byz|sbl|tr|greek|grieg|nt/i.test(`${b.id} ${b.shortTitle} ${b.name}`)));
      if (autoNt) return autoNt.id;
    } else if (test === 'AT') {
      const chosen = findById(prefs.atBibleId);
      if (chosen && (!requireMorph || chosen.hasMorph)) return chosen.id;
      if (requireMorph) {
        // Para auto-coloreado morfológico y DIALS en AT: priorizar RV1960_SM (Andersen-Forbes) o cualquier AT con morfología
        const rv = findById('RV1960_SM');
        if (rv && rv.hasMorph) return rv.id;
        const autoAtMorph = list.find(b => isScopeCompatible(b, 'AT') && b.hasMorph && !(/na27|na28|iby|byz|sbl|\bnt\b/i.test(`${b.id} ${b.shortTitle}`)));
        if (autoAtMorph) return autoAtMorph.id;
      } else {
        // Para vista Interlineal / Strong del AT: WLC+ (vocalizado + heRef) -> BHS+ -> RV1960+ -> RV1909
        const preferAt = ['TAHOT_SM', 'WLC_SM', 'BHS_SM', 'RV1960_SM', 'RV1909'];
        for (let i = 0; i < preferAt.length; i++) {
          const hit = findById(preferAt[i]);
          if (hit) return hit.id;
        }
        const autoAtHe = list.find(b => isScopeCompatible(b, 'AT') && (b.r2l || b.lang === 'he' || b.type === 'tagged_he'));
        if (autoAtHe) return autoAtHe.id;
      }
    } else {
      const anyChosen = findById(prefs.atBibleId) || findById(prefs.ntBibleId);
      if (anyChosen && (!requireMorph || anyChosen.hasMorph)) return anyChosen.id;
    }

    const withMorph = list.find(b => isScopeCompatible(b, test) && b.hasMorph);
    if (withMorph) return withMorph.id;
    const anyCompat = list.find(b => isScopeCompatible(b, test));
    return (anyCompat && anyCompat.id) || list[0].id;
  }

  function mapMorphCodeToEbiCat(morphCode) {
    const code = String(morphCode || '').trim();
    if (!code) return null;

    // Si es código dual RV60+ (~), resolver sobre la opción primaria preservando resumen dual completo
    const isDual = code.includes('~');
    const primaryCode = isDual ? code.split('~')[0].trim() : code;

    let decoded = null;
    let primaryDecoded = null;
    if (window.EBIConcordance && typeof window.EBIConcordance.decodeMorphCode === 'function') {
      try { decoded = window.EBIConcordance.decodeMorphCode(code); } catch (e) {}
      if (isDual && primaryCode) {
        try { primaryDecoded = window.EBIConcordance.decodeMorphCode(primaryCode); } catch (e) {}
      }
    }

    const refDec = primaryDecoded || decoded;
    const descPool = [
      refDec && refDec.rows && refDec.rows[0] ? refDec.rows[0].value : '',
      refDec && refDec.rows && refDec.rows[0] ? refDec.rows[0].note : '',
      refDec && refDec.summary ? refDec.summary : ''
    ].join(' ');
    const dNorm = normPhrase(descPool);
    const up = (primaryCode || code).toUpperCase();

    let catId = (refDec && refDec.ebiCat) ? String(refDec.ebiCat) : '';
    // 1) Por descripción decodificada (CAMR_AF / Robinson / Andersen-Forbes / TAHOT)
    if (!catId && dNorm) {
      if (/\b(verbo|participio|infinitivo)\b/.test(dNorm)) catId = 'verbo';
      else if (/\b(sustantivo|nombre)\b/.test(dNorm)) catId = 'sustantivo';
      else if (/\b(adjetivo)\b/.test(dNorm)) catId = 'adjetivo';
      else if (/\b(pronombre)\b/.test(dNorm)) catId = 'pronombre';
      else if (/\b(articulo|determinante)\b/.test(dNorm)) catId = 'determinante';
      else if (/\b(preposicion)\b/.test(dNorm)) catId = 'preposicion';
      else if (/\b(conjuncion|adverbio)\b/.test(dNorm)) catId = 'adverbio';
      else if (/\b(particula|interjeccion|auxiliar|indeclinable)\b/.test(dNorm)) catId = 'secundario';
    }

    // 2) Respaldo directo por código RMAC / AF / GR_COMPACT / OSHB / TAHOT (hebreo H y arameo A)
    if (!catId) {
      if (/^V[-A-Z0-9]?/.test(up) || /^[HA](?:[^/]*\/)*V/.test(up)) catId = 'verbo';
      else if (/^N[-A-Z0-9]?/.test(up) || /^[HA](?:[^/]*\/)*N/.test(up)) catId = 'sustantivo';
      else if (/^(?:A[-A-Z0-9]?|J[NGDAV][SP][MFN])/.test(up) || /^[HA](?:[^/]*\/)*A[ACO]/.test(up)) catId = 'adjetivo';
      else if (/^(P-|R[CDFIKPRS]|R-|D-|C-|F-|S-|I-|K-|Q-|X-|PR)/.test(up) || /^[HA](?:[^/]*\/)*(?:P[PI]|TR)/.test(up)) catId = 'pronombre';
      else if (/^(?:T-|D[NGDAV][SP][MFN]|XD$)/.test(up) || /^[HA](?:[^/]*\/)*T[DAM]/.test(up)) catId = 'determinante';
      else if (/^(PREP|P$|R\b)/.test(up) || /^[HA](?:[^/]*\/)*R/.test(up)) catId = 'preposicion';
      else if (/^(CONJ|ADV|B$|C$)/.test(up) || /^[HA](?:[^/]*\/)*(?:C|D|T[CN])/.test(up)) catId = 'adverbio';
      else if (/^(PRT|INJ|COND|HEB|ARAM|T$|I$|X[FLOP]$)/.test(up) || /^[HA](?:[^/]*\/)*T[OJI]/.test(up)) catId = 'secundario';
    }

    if (!catId) return null;
    const summary = (decoded && decoded.summary) ? decoded.summary : code;
    return { catId, code, summary };
  }

  function alignVerseWithInterlinear(verseText, vObj, bibleShort) {
    const rawWords = String(verseText || '').trim().split(/\s+/).filter(Boolean);
    const result = new Array(rawWords.length).fill(null);
    if (!vObj || !Array.isArray(vObj.tokens) || !vObj.tokens.length) return result;

    // Pre-procesar segmentos interlineales con morfología decodificada
    const segs = [];
    vObj.tokens.forEach((tok, sIdx) => {
      const morphs = Array.isArray(tok.morphs) ? tok.morphs : [];
      if (!morphs.length) return;
      const mappedList = morphs.map(m => mapMorphCodeToEbiCat(m)).filter(Boolean);
      if (!mappedList.length) return;
      const glossNorm = normPhrase(tok.text || '');
      const glossWords = glossNorm ? glossNorm.split(/\s+/).filter(Boolean) : [];
      if (!glossWords.length) return;
      const primary = mappedList[0];
      segs.push({
        sIdx,
        relPos: sIdx / Math.max(1, vObj.tokens.length - 1),
        glossWords,
        isMultiWordGloss: glossWords.length > 1,
        catId: primary.catId,
        code: primary.code,
        summary: primary.summary,
        strong: (Array.isArray(tok.strongs) && tok.strongs[0]) ? tok.strongs[0] : ''
      });
    });

    if (!segs.length) return result;

    const totalW = Math.max(1, rawWords.length - 1);
    rawWords.forEach((rw, wIdx) => {
      const wn = normWord(rw);
      if (!wn) return;
      const isEsFunc = ES_FUNCTION_WORDS.has(wn);
      const wRelPos = wIdx / totalW;

      let bestSeg = null;
      let bestScore = -1;

      for (let i = 0; i < segs.length; i++) {
        const seg = segs[i];
        // Si es una palabra funcional española («en», «el», «de», «y»…) dentro de una glosa multipalabra
        // cuya categoría es léxica (sustantivo/verbo/adjetivo), no sobrescribir esa palabra funcional.
        if (isEsFunc && seg.isMultiWordGloss && (seg.catId === 'sustantivo' || seg.catId === 'verbo' || seg.catId === 'adjetivo')) {
          continue;
        }
        // Para palabras funcionales cortas (<3 chars) exigir coincidencia exacta en glosa de 1 palabra
        const exact = seg.glossWords.includes(wn);
        let matchQuality = 0;
        if (exact) {
          matchQuality = seg.isMultiWordGloss ? 2 : 3;
        } else if (!isEsFunc && wn.length >= 4) {
          const stem = wn.slice(0, wn.length - 1);
          const stemHit = seg.glossWords.some(gw => gw.length >= 4 && (gw.startsWith(stem) || wn.startsWith(gw.slice(0, gw.length - 1))));
          if (stemHit) matchQuality = 1;
        }
        if (matchQuality <= 0) continue;

        const posPenalty = Math.abs(wRelPos - seg.relPos);
        const score = matchQuality * 10 - posPenalty * 3;
        if (score > bestScore) {
          bestScore = score;
          bestSeg = seg;
        }
      }

      if (bestSeg) {
        // Caso especial en español: «de / del» siempre sigue siendo genitivo en los 9 colores EBI
        if (wn === 'de' || wn === 'del') return;
        result[wIdx] = {
          catId: bestSeg.catId,
          code: bestSeg.code,
          strong: bestSeg.strong,
          summary: bestSeg.summary,
          bibleShort: bibleShort || 'Interlineal',
          detail: `${bestSeg.summary} [${bestSeg.code}${bestSeg.strong ? ' · ' + bestSeg.strong : ''} · ${bibleShort || 'Interlineal'}]`
        };
      }
    });

    return result;
  }

  async function preparePassage(verses, bibleMeta, passageRef) {
    if (!store.interlinearPrefs.useInterlinearFirst) return { ok: true, used: false, matchedVerses: 0 };
    if (!window.EBIConcordance || typeof window.EBIConcordance.getVerseInterlinearData !== 'function') {
      return { ok: false, used: false, matchedVerses: 0 };
    }
    if (!Array.isArray(verses) || !verses.length) return { ok: true, used: false, matchedVerses: 0 };

    const parsedRef = parseRefString(passageRef);
    const bookName = (bibleMeta && bibleMeta.bookName) || (parsedRef && parsedRef.bookName) || '';
    const chapter = Number((bibleMeta && bibleMeta.chapter) || (parsedRef && parsedRef.chapter) || 0);
    if (!bookName || !chapter) return { ok: true, used: false, matchedVerses: 0 };

    const testament = detectTestamentFromBook(bookName);
    const readingVersion = (bibleMeta && bibleMeta.version) || getActiveReadingVersion();
    const taggedBibleId = getPreferredTaggedBibleId(testament || bookName, { requireMorph: true, readingVersion });

    // Asegurar diccionario morfológico CAMR_AF cargado
    if (typeof window.EBIConcordance.ensureMorphDictLoaded === 'function') {
      try { await window.EBIConcordance.ensureMorphDictLoaded(); } catch (e) {}
    }

    let matchedVerses = 0;
    let usedBibleShort = taggedBibleId;

    for (let i = 0; i < verses.length; i++) {
      const v = verses[i];
      if (!v || !v.text) continue;
      const vNum = parseInt(String(v.verse || '').replace(/[^0-9]/g, ''), 10);
      if (!vNum) continue;

      try {
        const data = await window.EBIConcordance.getVerseInterlinearData(bookName, chapter, vNum, '', taggedBibleId);
        if (data && data.ok && data.foundVerse && data.vObj) {
          usedBibleShort = (data.bibleStore && data.bibleStore.shortTitle) || taggedBibleId;
          const aligned = alignVerseWithInterlinear(v.text, data.vObj, usedBibleShort);
          const fp = verseFingerprint(v.text);
          const verseRawWords = String(v.text || '').trim().split(/\s+/).filter(Boolean);
          const rec = {
            bookName,
            chapter,
            verse: vNum,
            testament,
            bibleId: taggedBibleId,
            bibleShort: usedBibleShort,
            rawWords: verseRawWords,
            normWords: verseRawWords.map(w => normWord(w)),
            vObj: data.vObj,
            tokensMap: aligned
          };
          if (fp) verseInterlinearCache.set(fp, rec);
          refInterlinearCache.set(`${normWord(bookName)}|${chapter}|${vNum}`, rec);
          matchedVerses++;
        }
      } catch (e) {}
    }

    return { ok: true, used: matchedVerses > 0, matchedVerses, bibleId: taggedBibleId, bibleShort: usedBibleShort, testament };
  }

  function alignSubPhraseFromCache(rawWords, inlRec) {
    if (!inlRec || !Array.isArray(inlRec.tokensMap) || !rawWords.length) return null;
    const vNorm = inlRec.normWords || [];
    const pNorm = rawWords.map(w => normWord(w));

    // Caso rápido: versículo completo con el mismo número de palabras
    if (vNorm.length === pNorm.length) {
      return inlRec.tokensMap;
    }

    // Caso 2: sub-frase contigua dentro del versículo (DIALS / Diagramming)
    const nonEmptyP = pNorm.filter(Boolean);
    if (nonEmptyP.length && vNorm.length >= nonEmptyP.length) {
      let bestStart = -1;
      let bestHits = 0;
      for (let start = 0; start <= vNorm.length - nonEmptyP.length; start++) {
        let hits = 0;
        for (let k = 0; k < nonEmptyP.length; k++) {
          if (vNorm[start + k] === nonEmptyP[k]) hits++;
        }
        if (hits > bestHits) {
          bestHits = hits;
          bestStart = start;
          if (hits === nonEmptyP.length) break;
        }
      }
      if (bestStart >= 0 && bestHits >= Math.max(1, Math.ceil(nonEmptyP.length * 0.6))) {
        const mapped = new Array(rawWords.length).fill(null);
        let cursor = bestStart;
        for (let i = 0; i < rawWords.length; i++) {
          if (!pNorm[i]) continue;
          if (cursor < vNorm.length && vNorm[cursor] === pNorm[i]) {
            mapped[i] = inlRec.tokensMap[cursor] || null;
            cursor++;
          } else {
            // Buscar hacia adelante en ventana pequeña por si hubo «…» de frase extraída
            let foundAt = -1;
            for (let j = cursor; j < Math.min(vNorm.length, cursor + 8); j++) {
              if (vNorm[j] === pNorm[i]) { foundAt = j; break; }
            }
            if (foundAt >= 0) {
              mapped[i] = inlRec.tokensMap[foundAt] || null;
              cursor = foundAt + 1;
            }
          }
        }
        return mapped;
      }
    }

    // Caso 3: alineación directa contra vObj si la frase fue editada o extraída
    if (inlRec.vObj) {
      return alignVerseWithInterlinear(rawWords.join(' '), inlRec.vObj, inlRec.bibleShort);
    }
    return null;
  }

  function classifyMorphSyntacticRole(hit) {
    if (!hit) return null;
    const code = String(hit.code || '').trim();
    const up = code.toUpperCase();
    const sum = normPhrase(hit.summary || '');

    // 1. Verboides vs Verbos finitos (clave para DIALS: Principal vs Subordinada)
    if (sum.includes('participio') || /^V-[A-Z0-9]{1,2}P/.test(up) || /^V[A-Z]{1,2}P/.test(up) || /^[HA](?:[^/]*\/)*V[A-Za-z][rs]/.test(code)) {
      return { role: 'participle', label: 'Participio', icon: '🟣', isVerbal: true };
    }
    if (sum.includes('infinitivo') || /^V-[A-Z0-9]{1,2}N/.test(up) || /^V[A-Z]{1,2}N/.test(up) || /^[HA](?:[^/]*\/)*V[A-Za-z](?:aa|cc)(?:\/|$)/.test(code)) {
      return { role: 'infinitive', label: 'Infinitivo', icon: '🩷', isVerbal: true };
    }
    if (hit.catId === 'verbo' || sum.includes('verbo') || /^V[-A-Z0-9]/.test(up) || /^[HA](?:[^/]*\/)*V/.test(code)) {
      const isImp = sum.includes('imperativo') || /^V-[A-Z0-9]{1,2}M/.test(up) || /^[HA](?:[^/]*\/)*V[A-Za-z]v/.test(code);
      const isSubj = sum.includes('subjuntivo') || sum.includes('yusivo') || sum.includes('cohortativo') || /^V-[A-Z0-9]{1,2}S/.test(up);
      return {
        role: 'finite_verb',
        label: isImp ? 'Verbo Imperativo' : (isSubj ? 'Verbo Subjuntivo' : 'Verbo Principal'),
        icon: '🟢',
        isVerbal: true
      };
    }

    // 2. Relativo (R- en RMAC, CAMR_AF o Tr en TAHOT)
    if (sum.includes('relativo') || sum.includes('relativa') || /^R-/.test(up) || /^RP-/.test(up) || /^[HA](?:[^/]*\/)*Tr(?:\/|$)/.test(code)) {
      return { role: 'relative', label: 'Relativo', icon: '🟩', isVerbal: false };
    }

    // 3. Caso Genitivo en sustantivo/adjetivo o estado constructo hebreo
    if (sum.includes('genitivo') || sum.includes('constructo') || /^[NA]-[A-Z]?G/.test(up)) {
      return { role: 'genitive_case', label: 'Caso Genitivo', icon: '🟦', isVerbal: false };
    }

    // 4. Preposición
    if (hit.catId === 'preposicion' || sum.includes('preposicion') || /^(PREP|P\b)/.test(up) || /^[HA](?:[^/]*\/)*Rd?(?:\/|$)/.test(code)) {
      return { role: 'preposition', label: 'Preposición', icon: '🟡', isVerbal: false };
    }

    // 5. Conjunción
    if (sum.includes('conjuncion') || /^(CONJ|C\b)/.test(up) || /^[HA](?:[^/]*\/)*(?:C|Tc)(?:\/|$)/.test(code)) {
      return { role: 'conjunction', label: 'Conjunción', icon: '🔵', isVerbal: false };
    }

    return null;
  }

  function getDialsClauseInsight(lineText, opts) {
    if (!store.interlinearPrefs.useInterlinearFirst) return null;
    const rawStr = String(lineText || '').trim();
    if (!rawStr) return null;

    let inlRec = null;
    if (opts && opts.bookName && opts.chapter && opts.verse) {
      inlRec = refInterlinearCache.get(`${normWord(opts.bookName)}|${Number(opts.chapter)}|${parseInt(opts.verse, 10)}`) || null;
    }
    if (!inlRec) {
      const fp = verseFingerprint(rawStr);
      if (fp) inlRec = verseInterlinearCache.get(fp) || null;
    }
    if (!inlRec) return null;

    const rawWords = rawStr.split(/\s+/).filter(Boolean);
    const aligned = alignSubPhraseFromCache(rawWords, inlRec);
    if (!aligned) return null;

    const finiteVerbs = [];
    const participles = [];
    const infinitives = [];
    const relatives = [];
    const prepositions = [];
    const genitiveNouns = [];
    const conjunctions = [];
    const badges = [];
    const splitCuts = [];

    let matchedCount = 0;
    let firstRole = null;

    rawWords.forEach((rw, idx) => {
      const hit = aligned[idx];
      if (!hit) return;
      matchedCount++;
      const roleInfo = classifyMorphSyntacticRole(hit);
      if (!roleInfo) return;
      const cleanW = rw.replace(/^[,.;:!?«»"“”‘’'(\[]+|[,.;:!?«»"“”‘’')\]}]+$/g, '');
      const item = {
        idx,
        word: cleanW || rw,
        code: hit.code,
        strong: hit.strong || '',
        summary: hit.summary || hit.code,
        role: roleInfo.role,
        label: roleInfo.label,
        icon: roleInfo.icon
      };
      if (idx <= 1 && !firstRole) firstRole = item;
      if (roleInfo.role === 'finite_verb') finiteVerbs.push(item);
      else if (roleInfo.role === 'participle') participles.push(item);
      else if (roleInfo.role === 'infinitive') infinitives.push(item);
      else if (roleInfo.role === 'relative') relatives.push(item);
      else if (roleInfo.role === 'preposition') prepositions.push(item);
      else if (roleInfo.role === 'genitive_case') genitiveNouns.push(item);
      else if (roleInfo.role === 'conjunction') conjunctions.push(item);

      if (roleInfo.role !== 'genitive_case' || idx <= 2) {
        badges.push(item);
      }

      // Puntos candidatos de corte de cláusula (respetando Regla de Oro: no cortar tras 1 sola palabra)
      if (idx >= 2 && idx < rawWords.length - 1) {
        const wn = normWord(rw);
        if (roleInfo.role === 'participle' && finiteVerbs.some(fv => fv.idx < idx)) {
          splitCuts.push(idx);
        } else if (roleInfo.role === 'relative' && /^(que|quien|quienes|cual|cuyo|cuya|donde)$/.test(wn)) {
          splitCuts.push(idx);
        } else if (roleInfo.role === 'conjunction' && /^(porque|pues|para|aunque|cuando|mientras|pero|mas|sino)$/.test(wn)) {
          splitCuts.push(idx);
        } else if (roleInfo.role === 'preposition' && /^(en|por|para|con|sin|desde|hacia|hasta|sobre|entre|segun|contra)$/.test(wn) && idx >= 3) {
          splitCuts.push(idx);
        }
      }
    });

    if (!matchedCount) return null;

    const cleanLead = rawStr.replace(/^[•\-–—….\s]+/, '').trim();
    const startsWithQue = /^que\b/i.test(cleanLead);
    const startsWithDe = /^(de|del|of)\b/i.test(cleanLead);
    const hasFiniteVerb = finiteVerbs.length > 0;
    const hasParticipleOnly = participles.length > 0 && !hasFiniteVerb;
    const hasInfinitiveOnly = infinitives.length > 0 && !hasFiniteVerb && !participles.length;

    let suggestedType = '';
    let suggestedRel = '';
    let suggestedGen = '';
    let indentHint = hasFiniteVerb ? 'main' : 'subordinate';
    let reason = '';

    // Reglas de alta precisión basadas en morfología original (CAMR_AF / RMAC / AF)
    if (startsWithDe) {
      if (prepositions.some(p => p.idx === 0)) {
        suggestedType = 'Prepositional';
        suggestedRel = 'Source';
        indentHint = 'subordinate';
        reason = `En la interlineal (${inlRec.bibleShort}), «de» corresponde a preposición (${prepositions[0].code}: ${prepositions[0].summary}) → Preposicional (Fuente/Separación).`;
      } else if (genitiveNouns.length > 0) {
        suggestedType = 'Genitive';
        indentHint = 'subordinate';
        reason = `En la interlineal (${inlRec.bibleShort}), el núcleo está en caso genitivo/constructo (${genitiveNouns[0].code}: ${genitiveNouns[0].summary}) → confirma frase Genitiva.`;
      }
    } else if (startsWithQue) {
      if (relatives.some(r => r.idx <= 1)) {
        suggestedType = 'Relative';
        indentHint = 'subordinate';
        reason = `La interlineal (${inlRec.bibleShort}) confirma pronombre relativo (${relatives[0].code}: ${relatives[0].summary}) → Frase Relativa (siempre subordinada).`;
      } else if (conjunctions.some(c => c.idx <= 1)) {
        suggestedType = 'Conjunction';
        indentHint = 'subordinate';
        reason = `La interlineal (${inlRec.bibleShort}) identifica conjunción (${conjunctions[0].code}: ${conjunctions[0].summary}) en vez de pronombre relativo → evalúa Conjunción o Sustantival (Contenido).`;
      }
    } else if (hasParticipleOnly && (participles[0].idx <= 2 || !prepositions.some(p => p.idx === 0))) {
      suggestedType = 'Participle';
      suggestedRel = 'Manner';
      indentHint = 'subordinate';
      reason = `En el original (${inlRec.bibleShort}) esta frase no tiene verbo finito principal, sino Participio (${participles[0].code}: ${participles[0].summary}) → Frase de Participio subordinada.`;
    } else if (hasInfinitiveOnly && (infinitives[0].idx <= 2 || /^(para|a|al)\b/i.test(cleanLead))) {
      suggestedType = 'Infinitive';
      suggestedRel = /^(para|a)\b/i.test(cleanLead) ? 'Purpose' : 'Content';
      indentHint = 'subordinate';
      reason = `En el original (${inlRec.bibleShort}) el núcleo verbal es Infinitivo (${infinitives[0].code}: ${infinitives[0].summary}) → Frase de Infinitivo subordinada.`;
    } else if (firstRole && firstRole.role === 'relative') {
      suggestedType = 'Relative';
      indentHint = 'subordinate';
      reason = `Inicia con pronombre relativo en el original (${firstRole.code}: ${firstRole.summary}) → Frase Relativa (siempre subordinada).`;
    } else if (hasFiniteVerb) {
      reason = `Contiene verbo finito en el original (${finiteVerbs.map(v => `${v.word} [${v.code}]`).join(', ')}) — candidato a cláusula principal si no la introduce una conjunción subordinante o relativo.`;
    } else if (prepositions.some(p => p.idx === 0)) {
      suggestedType = 'Prepositional';
      indentHint = 'subordinate';
      reason = `Frase sin verbo finito encabezada por preposición en el original (${prepositions[0].code}: ${prepositions[0].summary}) → Frase Preposicional subordinada.`;
    }

    return {
      bibleShort: inlRec.bibleShort,
      bibleId: inlRec.bibleId,
      testament: inlRec.testament,
      matchedCount,
      hasFiniteVerb,
      hasParticipleOnly,
      hasInfinitiveOnly,
      finiteVerbs,
      participles,
      infinitives,
      relatives,
      prepositions,
      genitiveNouns,
      conjunctions,
      suggestedType,
      suggestedRel,
      suggestedGen,
      indentHint,
      reason,
      badges: badges.slice(0, 8),
      splitCuts: Array.from(new Set(splitCuts)).sort((a, b) => a - b)
    };
  }

  // ==========================================================================
  // 4. MOTOR HÍBRIDO 3 NIVELES (ENVOLTORIO NO DESTRUCTIVO DE ExegesisLinguistics)
  // ==========================================================================
  function matchCustomEntriesOnTokens(rawWords) {
    const entries = store.entries || [];
    if (!entries.length || !rawWords.length) return { forced: [], normal: [] };

    const normToks = rawWords.map(w => normWord(w));
    const forced = new Array(rawWords.length).fill(null);
    const normal = new Array(rawWords.length).fill(null);

    // Ordenar entradas por cantidad de palabras descendente (frases largas primero)
    const sorted = entries.slice().sort((a, b) => {
      const la = (a.norm || '').split(' ').filter(Boolean).length;
      const lb = (b.norm || '').split(' ').filter(Boolean).length;
      return lb - la;
    });

    for (let eIdx = 0; eIdx < sorted.length; eIdx++) {
      const ent = sorted[eIdx];
      const parts = (ent.norm || normPhrase(ent.term)).split(' ').filter(Boolean);
      if (!parts.length) continue;
      const targetArr = ent.forceOverInterlinear ? forced : normal;

      for (let i = 0; i <= normToks.length - parts.length; i++) {
        let ok = true;
        for (let k = 0; k < parts.length; k++) {
          if (normToks[i + k] !== parts[k]) { ok = false; break; }
        }
        if (ok) {
          for (let k = 0; k < parts.length; k++) {
            if (!targetArr[i + k]) targetArr[i + k] = ent;
          }
        }
      }
    }

    return { forced, normal };
  }

  function hybridAnalyzeTokensOffline(text, opts) {
    const rawStr = String(text || '');
    const baseToks = baseAnalyzeFn
      ? baseAnalyzeFn(rawStr)
      : rawStr.trim().split(/\s+/).filter(Boolean).map((w, idx) => ({ raw: w, clean: normWord(w), idx, catId: null, detail: '' }));

    if (!Array.isArray(baseToks) || !baseToks.length) return baseToks;

    const rawWords = rawStr.trim().split(/\s+/).filter(Boolean);
    const { forced, normal } = matchCustomEntriesOnTokens(rawWords);

    let inlRec = null;
    if (store.interlinearPrefs.useInterlinearFirst) {
      if (opts && opts.bookName && opts.chapter && opts.verse) {
        inlRec = refInterlinearCache.get(`${normWord(opts.bookName)}|${Number(opts.chapter)}|${parseInt(opts.verse, 10)}`) || null;
      }
      if (!inlRec) {
        const fp = verseFingerprint(rawStr);
        if (fp) inlRec = verseInterlinearCache.get(fp) || null;
      }
    }

    // Alinear sub-frases (ej. líneas divididas en DIALS o Diagramming) contra el versículo en caché
    const alignedHits = inlRec ? alignSubPhraseFromCache(rawWords, inlRec) : null;

    return baseToks.map((tok, i) => {
      const out = Object.assign({}, tok);
      // 0. Excepción explícita de Administrador marcada como «Forzar sobre interlineal»
      if (forced[i]) {
        const e = forced[i];
        const cm = getCatMeta(e.catId);
        out.catId = e.catId;
        out.detail = `${e.detail || cm.label} [Diccionario Admin · forzado]`;
        out.ebiSource = 'custom_forced';
        return out;
      }

      // 1. NIVEL 1: Base de datos Interlineal + CAMR_AF (máxima precisión bíblica)
      const inlHit = (alignedHits && alignedHits[i]) ? alignedHits[i] : null;
      if (inlHit && inlHit.catId) {
        out.catId = inlHit.catId;
        out.detail = inlHit.detail;
        out.morphCode = inlHit.code;
        out.strongCode = inlHit.strong;
        out.ebiSource = 'interlinear';
        out.ebiSourceBible = inlHit.bibleShort;
        return out;
      }

      // 2. NIVEL 2: Diccionario Personalizado de Administrador (palabras y frases)
      if (normal[i]) {
        const e = normal[i];
        const cm = getCatMeta(e.catId);
        out.catId = e.catId;
        out.detail = `${e.detail || cm.label} [Diccionario Admin]`;
        out.ebiSource = 'custom';
        return out;
      }

      // 3. NIVEL 3: Motor Heurístico Base (offline-linguistics.js)
      out.ebiSource = 'heuristic';
      return out;
    });
  }

  function installLinguisticsHook() {
    if (hookedLinguistics) return true;
    if (!window.ExegesisLinguistics || typeof window.ExegesisLinguistics.analyzeTokensOffline !== 'function') {
      return false;
    }
    baseAnalyzeFn = window.ExegesisLinguistics.analyzeTokensOffline.bind(window.ExegesisLinguistics);
    window.ExegesisLinguistics.analyzeTokensOffline = hybridAnalyzeTokensOffline;
    window.ExegesisLinguistics._baseAnalyzeTokensOffline = baseAnalyzeFn;
    hookedLinguistics = true;
    return true;
  }

  // ==========================================================================
  // 5. INTEGRACIÓN CON BÚSQUEDA GRAMATICAL (gramatica.js + Acordeón Léxico)
  // ==========================================================================
  function renderHybridGrammarSnippetHtml(query) {
    const q = String(query || '').trim();
    if (!q) return '';
    const toks = hybridAnalyzeTokensOffline(q);
    if (!toks || !toks.length) return '';

    const srcLabels = {
      interlinear: '🏛️ Interlineal',
      custom: '👤 Tu Diccionario',
      custom_forced: '👤 Admin (forzado)',
      heuristic: '⚙️ Motor base'
    };

    const chips = toks.map(t => {
      const cm = t.catId ? getCatMeta(t.catId) : null;
      const src = srcLabels[t.ebiSource] || '⚙️ Base';
      return `
        <div class="ebi-hg-tok" style="border-left-color:${cm ? cm.hex : '#94a3b8'};">
          <div class="ebi-hg-tok-top">
            <strong>«${esc(t.raw || t.clean || '')}»</strong>
            <span class="ebi-hg-cat" style="background:${cm ? cm.hex : '#64748b'};">${cm ? `${cm.icon} ${esc(cm.label)}` : 'Sin clasificar'}</span>
            <span class="ebi-hg-src">${src}</span>
          </div>
          ${t.detail ? `<div class="ebi-hg-det">${esc(t.detail)}</div>` : ''}
        </div>
      `;
    }).join('');

    const adminBtn = isAdmin()
      ? `<button type="button" class="st-btn secondary st-xs" onclick="EBILinguisticsHybrid.openQuickTeachModal('${esc(q)}', '${esc((toks[0] && toks[0].catId) || 'sustantivo')}')">🧠 Enseñar al motor</button>`
      : '';

    return `
      <div class="ebi-hg-box">
        <div class="ebi-hg-head">
          <span>🧠 Análisis Morfológico Híbrido</span>
          ${adminBtn}
        </div>
        <div class="ebi-hg-list">${chips}</div>
      </div>
    `;
  }

  function hookGrammarSearchTab() {
    const inp = document.getElementById('searchInput');
    const host = document.getElementById('identificationResult');
    if (!inp || !host || inp.dataset.ebiHybridHooked) return;
    inp.dataset.ebiHybridHooked = '1';

    const paint = () => {
      const q = String(inp.value || '').trim();
      let box = document.getElementById('ebiHybridGramTabBox');
      if (!q) {
        if (box) box.remove();
        return;
      }
      if (!box) {
        box = document.createElement('div');
        box.id = 'ebiHybridGramTabBox';
        host.appendChild(box);
      }
      box.innerHTML = renderHybridGrammarSnippetHtml(q);
    };

    inp.addEventListener('input', paint);
    if (inp.value) paint();
  }

  // ==========================================================================
  // 6. SINCRONIZACIÓN DIRECTA CON GITHUB (PUT /contents/offline-linguistics-custom.js)
  // ==========================================================================
  function getGithubConfig() {
    const def = {
      owner: 'fundamentado-ebi',
      repo: 'ebi-herramienta',
      branch: 'main',
      path: 'curso-fraseo/data/offline-linguistics-custom.js',
      token: '',
      rememberToken: true
    };
    try {
      const saved = JSON.parse(localStorage.getItem(GH_CFG_KEY) || '{}');
      Object.assign(def, saved);
    } catch (e) {}
    try {
      const sessTok = sessionStorage.getItem(GH_TOK_SESSION_KEY);
      if (sessTok && !def.token) def.token = sessTok;
    } catch (e) {}

    // Intentar heredar automáticamente owner/repo/branch/token de EBIStudiesStore si aún no se configuró aquí
    if (!def.token) {
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i) || '';
          if (!/github|studies|ebi.*cfg|ebi.*store/i.test(k) || k === GH_CFG_KEY) continue;
          const v = localStorage.getItem(k) || '';
          if (!v.startsWith('{')) continue;
          const obj = JSON.parse(v);
          const tok = obj.token || obj.ghToken || obj.githubToken || obj.pat || '';
          if (tok && typeof tok === 'string' && tok.length > 10) {
            def.token = tok;
            if (obj.owner) def.owner = obj.owner;
            if (obj.repo) def.repo = obj.repo;
            if (obj.branch) def.branch = obj.branch;
            break;
          }
        }
      } catch (e) {}
    }
    return def;
  }

  function saveGithubConfig(cfg) {
    const clean = {
      owner: String(cfg.owner || 'fundamentado-ebi').trim(),
      repo: String(cfg.repo || 'ebi-herramienta').trim(),
      branch: String(cfg.branch || 'main').trim() || 'main',
      path: String(cfg.path || 'curso-fraseo/data/offline-linguistics-custom.js').trim().replace(/^\/+/, ''),
      rememberToken: Boolean(cfg.rememberToken)
    };
    const tok = String(cfg.token || '').trim();
    if (clean.rememberToken) {
      clean.token = tok;
      try { sessionStorage.removeItem(GH_TOK_SESSION_KEY); } catch (e) {}
    } else {
      clean.token = '';
      try {
        if (tok) sessionStorage.setItem(GH_TOK_SESSION_KEY, tok);
        else sessionStorage.removeItem(GH_TOK_SESSION_KEY);
      } catch (e) {}
    }
    try { localStorage.setItem(GH_CFG_KEY, JSON.stringify(clean)); } catch (e) {}
  }

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function base64ToUtf8(b64) {
    const bin = atob(String(b64 || '').replace(/\s+/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
  }

  async function testGithubConnection() {
    if (!requireAdmin('probar conexión GitHub')) return;
    const cfg = readGithubFormIntoConfig();
    if (!cfg.owner || !cfg.repo || !cfg.token) {
      ghStatusMsg = '⚠️ Completa Owner, Repositorio y Token PAT de GitHub.';
      renderAdminModalBody();
      return;
    }
    ghBusy = true;
    ghStatusMsg = '⏳ Verificando conexión con GitHub…';
    renderAdminModalBody();
    try {
      const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}`;
      const res = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${cfg.token}`,
          'Accept': 'application/vnd.github+json'
        }
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(`HTTP ${res.status}: ${errData.message || 'Acceso rechazado'}`);
      }
      const data = await res.json();
      const canPush = Boolean(data.permissions && data.permissions.push);
      ghStatusMsg = canPush
        ? `✅ Conexión exitosa con ${data.full_name} (permiso de escritura confirmado).`
        : `⚠️ Conectado a ${data.full_name}, pero el token no reporta permiso de escritura (Contents: Read & write).`;
    } catch (e) {
      ghStatusMsg = `❌ Error de conexión: ${e.message || e}`;
    } finally {
      ghBusy = false;
      renderAdminModalBody();
    }
  }

  async function syncToGithub(isRetry) {
    if (!requireAdmin('sincronizar con GitHub')) return;
    const cfg = readGithubFormIntoConfig();
    if (!cfg.owner || !cfg.repo || !cfg.path || !cfg.token) {
      ghStatusMsg = '⚠️ Completa Owner, Repositorio, Ruta y Token PAT antes de sincronizar.';
      renderAdminModalBody();
      return;
    }

    ghBusy = true;
    ghStatusMsg = '☁️ Sincronizando offline-linguistics-custom.js con GitHub…';
    renderAdminModalBody();

    const apiPath = cfg.path.split('/').map(encodeURIComponent).join('/');
    const baseUrl = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${apiPath}`;
    const headers = {
      'Authorization': `Bearer ${cfg.token}`,
      'Accept': 'application/vnd.github+json',
      'Content-Type': 'application/json'
    };

    try {
      // 1) Obtener SHA actual del archivo (si existe)
      let sha = null;
      const getRes = await fetch(`${baseUrl}?ref=${encodeURIComponent(cfg.branch)}`, { headers });
      if (getRes.ok) {
        const info = await getRes.json();
        sha = info.sha || null;
      } else if (getRes.status !== 404) {
        const errInfo = await getRes.json().catch(() => ({}));
        throw new Error(`Al leer SHA: HTTP ${getRes.status} (${errInfo.message || ''})`);
      }

      // 2) Enviar PUT con contenido UTF-8 en Base64
      store.updatedAt = new Date().toISOString();
      const fileContent = generateCustomJsFileText();
      const body = {
        message: `feat(linguistics): actualizar diccionario offline (${store.entries.length} entradas, ${store.extraTaggedBibles.length} interlineales)`,
        content: utf8ToBase64(fileContent),
        branch: cfg.branch
      };
      if (sha) body.sha = sha;

      const putRes = await fetch(baseUrl, {
        method: 'PUT',
        headers,
        body: JSON.stringify(body)
      });

      if (putRes.status === 409 && !isRetry) {
        ghBusy = false;
        return await syncToGithub(true);
      }

      if (!putRes.ok) {
        const errInfo = await putRes.json().catch(() => ({}));
        throw new Error(`HTTP ${putRes.status}: ${errInfo.message || 'No se pudo guardar en GitHub'}`);
      }

      store.dirty = false;
      saveDraft(false);
      ghStatusMsg = `✅ Guardado en GitHub (${cfg.owner}/${cfg.repo} · ${cfg.branch}) — ${store.entries.length} palabra(s)/frase(s) sincronizadas.`;
      toast('☁️ Diccionario lingüístico sincronizado con GitHub');
    } catch (e) {
      ghStatusMsg = `❌ Error al sincronizar: ${e.message || e}`;
    } finally {
      ghBusy = false;
      renderAdminModalBody();
      syncAdminTopbarButton();
    }
  }

  async function pullFromGithub() {
    if (!requireAdmin('recargar desde GitHub')) return;
    const cfg = readGithubFormIntoConfig();
    if (!cfg.owner || !cfg.repo || !cfg.path || !cfg.token) {
      ghStatusMsg = '⚠️ Completa Owner, Repositorio, Ruta y Token PAT.';
      renderAdminModalBody();
      return;
    }
    ghBusy = true;
    ghStatusMsg = '🔄 Descargando versión desde GitHub…';
    renderAdminModalBody();
    try {
      const apiPath = cfg.path.split('/').map(encodeURIComponent).join('/');
      const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${apiPath}?ref=${encodeURIComponent(cfg.branch)}`;
      const res = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${cfg.token}`,
          'Accept': 'application/vnd.github+json'
        }
      });
      if (!res.ok) {
        const errInfo = await res.json().catch(() => ({}));
        throw new Error(`HTTP ${res.status}: ${errInfo.message || 'No encontrado'}`);
      }
      const info = await res.json();
      const text = base64ToUtf8(info.content || '');
      const m = text.match(/window\.__EBI_CUSTOM_LINGUISTICS__\s*=\s*(\{[\s\S]*\})\s*;?/);
      if (!m) throw new Error('El archivo en GitHub no tiene el formato esperado.');
      const parsed = JSON.parse(m[1]);
      store.updatedAt = parsed.updatedAt || new Date().toISOString();
      store.interlinearPrefs = Object.assign({ useInterlinearFirst: true, ntBibleId: '', atBibleId: '' }, parsed.interlinearPrefs || {});
      store.extraTaggedBibles = (Array.isArray(parsed.extraTaggedBibles) ? parsed.extraTaggedBibles : []).map(normalizeExtraBible).filter(Boolean);
      store.entries = (Array.isArray(parsed.entries) ? parsed.entries : []).map(normalizeEntry).filter(Boolean);
      store.dirty = false;
      saveDraft(false);
      verseInterlinearCache.clear();
      refInterlinearCache.clear();
      refreshDynamicCatalogSelects();
      ghStatusMsg = `✅ Recargado desde GitHub: ${store.entries.length} entrada(s) y ${store.extraTaggedBibles.length} interlineal(es) extra.`;
      toast('🔄 Diccionario recargado desde GitHub');
    } catch (e) {
      ghStatusMsg = `❌ Error al recargar: ${e.message || e}`;
    } finally {
      ghBusy = false;
      renderAdminModalBody();
      syncAdminTopbarButton();
    }
  }

  function downloadCustomJsFile() {
    if (!requireAdmin('descargar archivo .js')) return;
    const text = generateCustomJsFileText();
    const blob = new Blob([text], { type: 'application/javascript;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'offline-linguistics-custom.js';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 800);
    toast('⬇️ Descargado offline-linguistics-custom.js (colócalo en curso-fraseo/data/)');
  }

  function readGithubFormIntoConfig() {
    const cfg = getGithubConfig();
    const ownerEl = document.getElementById('ebiLhGhOwner');
    if (!ownerEl) return cfg;
    const next = {
      owner: ownerEl.value,
      repo: (document.getElementById('ebiLhGhRepo') || {}).value || cfg.repo,
      branch: (document.getElementById('ebiLhGhBranch') || {}).value || cfg.branch,
      path: (document.getElementById('ebiLhGhPath') || {}).value || cfg.path,
      token: (document.getElementById('ebiLhGhToken') || {}).value || cfg.token,
      rememberToken: Boolean((document.getElementById('ebiLhGhRemember') || {}).checked)
    };
    saveGithubConfig(next);
    return getGithubConfig();
  }

  // ==========================================================================
  // 7. CRUD DE ENTRADAS Y DE INTERLINEALES EXTRA (SOLO ADMIN)
  // ==========================================================================
  function upsertEntry(term, catId, detail, forceOverInterlinear, note) {
    if (!requireAdmin('editar diccionario')) return null;
    const cleanTerm = String(term || '').trim();
    const norm = normPhrase(cleanTerm);
    if (!norm) {
      toast('⚠️ Escribe una palabra o frase válida.');
      return null;
    }
    const existing = store.entries.find(e => e.norm === norm);
    const cm = getCatMeta(catId);
    if (existing) {
      existing.term = cleanTerm;
      existing.catId = cm.id;
      existing.detail = String(detail || '').trim();
      existing.forceOverInterlinear = Boolean(forceOverInterlinear);
      existing.note = String(note || '').trim();
      existing.createdAt = new Date().toISOString();
    } else {
      store.entries.unshift(normalizeEntry({
        id: uid('ent_'),
        term: cleanTerm,
        catId: cm.id,
        detail: String(detail || '').trim(),
        forceOverInterlinear: Boolean(forceOverInterlinear),
        note: String(note || '').trim()
      }));
    }
    saveDraft(true);
    toast(`🧠 «${cleanTerm}» → ${cm.icon} ${cm.label} guardado (activo al instante)`);
    return existing || store.entries[0];
  }

  function deleteEntry(id) {
    if (!requireAdmin('eliminar entrada')) return;
    store.entries = store.entries.filter(e => e.id !== id);
    saveDraft(true);
    renderAdminModalBody();
  }

  function updateInterlinearPref(key, val) {
    if (!requireAdmin('configurar interlineal')) return;
    if (key === 'useInterlinearFirst') {
      store.interlinearPrefs.useInterlinearFirst = Boolean(val);
    } else if (key === 'ntBibleId' || key === 'atBibleId') {
      store.interlinearPrefs[key] = String(val || '').trim();
    }
    verseInterlinearCache.clear();
    refInterlinearCache.clear();
    saveDraft(true);
    refreshDynamicCatalogSelects();
    renderAdminModalBody();
    toast('🏛️ Preferencia interlineal actualizada');
  }

  function registerExtraTaggedBibleFromForm() {
    if (!requireAdmin('registrar Biblia interlineal')) return;
    const id = String((document.getElementById('ebiLhNewId') || {}).value || '').trim();
    const shortTitle = String((document.getElementById('ebiLhNewShort') || {}).value || '').trim();
    const name = String((document.getElementById('ebiLhNewName') || {}).value || '').trim();
    const testament = String((document.getElementById('ebiLhNewTest') || {}).value || 'BOTH').toUpperCase();
    const format = String((document.getElementById('ebiLhNewFmt') || {}).value || 'tokenized');
    const jsonPath = String((document.getElementById('ebiLhNewJson') || {}).value || '').trim();
    const jsPath = String((document.getElementById('ebiLhNewJs') || {}).value || '').trim();
    const globalKey = String((document.getElementById('ebiLhNewGKey') || {}).value || id).trim();
    const hasMorph = Boolean((document.getElementById('ebiLhNewMorph') || {}).checked);

    if (!id || (!jsonPath && !jsPath)) {
      toast('⚠️ Indica al menos el ID y la ruta .json o .js de la Biblia interlineal.');
      return;
    }

    const entry = normalizeExtraBible({
      id,
      slug: id.toLowerCase(),
      shortTitle: shortTitle || id,
      name: name || shortTitle || id,
      type: 'interlinear',
      testament,
      hasStrong: true,
      hasMorph,
      isInterlinear: true,
      format,
      globalNs: '__EXEGESIS_INTERLINEAR__',
      globalKey: globalKey || id,
      jsonPath,
      jsPath
    });

    const idx = store.extraTaggedBibles.findIndex(b => b.id.toUpperCase() === entry.id.toUpperCase());
    if (idx >= 0) store.extraTaggedBibles[idx] = entry;
    else store.extraTaggedBibles.push(entry);

    saveDraft(true);
    verseInterlinearCache.clear();
    refInterlinearCache.clear();
    refreshDynamicCatalogSelects();
    renderAdminModalBody();
    toast(`🏛️ Interlineal «${entry.shortTitle}» registrada y disponible en toda la herramienta`);
  }

  function deleteExtraTaggedBible(id) {
    if (!requireAdmin('quitar interlineal')) return;
    store.extraTaggedBibles = store.extraTaggedBibles.filter(b => b.id !== id);
    if (store.interlinearPrefs.ntBibleId === id) store.interlinearPrefs.ntBibleId = '';
    if (store.interlinearPrefs.atBibleId === id) store.interlinearPrefs.atBibleId = '';
    saveDraft(true);
    verseInterlinearCache.clear();
    refInterlinearCache.clear();
    refreshDynamicCatalogSelects();
    renderAdminModalBody();
  }

  function refreshDynamicCatalogSelects() {
    if (window.EBIConcordance && typeof window.EBIConcordance.populateDynamicResourceSelects === 'function') {
      try { window.EBIConcordance.populateDynamicResourceSelects(); } catch (e) {}
    }
    try { window.dispatchEvent(new CustomEvent('ebi:catalog-updated')); } catch (e) {}
  }

  // ==========================================================================
  // 8. ACCESO DIRECTO EN LA MESA (BOTÓN TOPBAR ADMIN + MODAL RÁPIDO + PANEL ADMIN)
  // ==========================================================================
  function syncAdminTopbarButton() {
    const actions = document.querySelector('#mesaInteractiva .mesa-topbar-actions');
    if (!actions) return;
    let btn = document.getElementById('btnAdminLinguisticsMesa');
    if (!isAdmin()) {
      if (btn) btn.style.display = 'none';
      return;
    }
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'btnAdminLinguisticsMesa';
      btn.className = 'st-btn secondary st-sm ebi-admin-ling-btn';
      btn.onclick = () => openAdminModal('dict');
      const refBtn = actions.querySelector('.mesa-shortcuts-btn');
      if (refBtn) actions.insertBefore(btn, refBtn);
      else actions.appendChild(btn);
    }
    btn.style.display = 'inline-flex';
    const badge = store.dirty
      ? `<span class="ebi-lh-dirty-dot" title="Hay cambios locales pendientes de sincronizar con GitHub">●</span>`
      : '';
    btn.innerHTML = `🧠 Lingüística${store.entries.length ? ` <span class="ebi-lh-cnt">${store.entries.length}</span>` : ''}${badge}`;
    btn.title = store.dirty
      ? 'Diccionario Lingüístico e Interlineales (Admin) — tienes cambios locales sin sincronizar a GitHub'
      : 'Diccionario Lingüístico e Interlineales (solo Administrador)';
  }

  function closeQuickTeachModal() {
    const el = document.getElementById('ebiQuickTeachModal');
    if (el) el.remove();
  }

  function openQuickTeachModal(term, suggestedCatId, contextRef) {
    if (!requireAdmin('enseñar palabra o frase')) return;
    closeQuickTeachModal();

    const cleanTerm = String(term || '').trim();
    const existing = cleanTerm ? store.entries.find(e => e.norm === normPhrase(cleanTerm)) : null;
    const initCat = (existing && existing.catId) || (EBI_CATEGORIES.some(c => c.id === suggestedCatId) ? suggestedCatId : 'sustantivo');
    const initDet = (existing && existing.detail) || '';
    const initForce = existing ? Boolean(existing.forceOverInterlinear) : false;

    const wrap = document.createElement('div');
    wrap.id = 'ebiQuickTeachModal';
    wrap.className = 'st-modal-backdrop';
    wrap.onclick = closeQuickTeachModal;
    wrap.innerHTML = `
      <div class="st-modal ebi-lh-quick-modal" onclick="event.stopPropagation()">
        <div class="ebi-lh-mhead">
          <div>
            <h3 style="margin:0;">🧠 Enseñar al Motor Lingüístico Offline</h3>
            <div class="ebi-lh-sub">Solo Administrador · Se activa al instante en Morfología, Fraseo, Gramática y Diagramming${contextRef ? ` · ${esc(contextRef)}` : ''}</div>
          </div>
          <button type="button" class="st-btn secondary st-xs" onclick="EBILinguisticsHybrid.closeQuickTeachModal()">✕</button>
        </div>
        <div class="ebi-lh-form">
          <label class="ebi-lh-lbl">Palabra o frase exacta:</label>
          <input type="text" id="ebiQtTerm" class="st-input" value="${esc(cleanTerm)}" placeholder="Ej.: a fin de que, primogénito, en Cristo…" />

          <label class="ebi-lh-lbl" style="margin-top:8px;">Categoría gramatical (9 Colores EBI):</label>
          <div class="ebi-lh-cat-grid" id="ebiQtCatGrid">
            ${EBI_CATEGORIES.map(c => `
              <button type="button" class="ebi-lh-cat-pill ${c.id === initCat ? 'active' : ''}" data-cat="${c.id}"
                style="--cat-c:${c.hex};" onclick="EBILinguisticsHybrid.pickQuickCat('${c.id}')">
                <span>${c.icon}</span><span>${esc(c.label)}</span>
              </button>
            `).join('')}
          </div>
          <input type="hidden" id="ebiQtCatVal" value="${esc(initCat)}" />

          <label class="ebi-lh-lbl" style="margin-top:8px;">Detalle o función sintáctica (opcional):</label>
          <input type="text" id="ebiQtDetail" class="st-input" value="${esc(initDet)}" placeholder="Ej.: Locución conjuntiva de propósito / Participio sustantivado…" />

          <label class="ebi-lh-check" style="margin-top:8px;">
            <input type="checkbox" id="ebiQtForce" ${initForce ? 'checked' : ''} />
            <span><strong>Forzar sobre Interlineal</strong> <small>(usar solo si la alineación interlineal falló en esta palabra/frase)</small></span>
          </label>
        </div>
        <div class="ebi-lh-mfoot">
          <button type="button" class="st-btn secondary st-sm" onclick="EBILinguisticsHybrid.closeQuickTeachModal(); EBILinguisticsHybrid.openAdminModal('dict');">⚙️ Abrir Gestor Completo</button>
          <div style="display:flex;gap:6px;">
            <button type="button" class="st-btn secondary st-sm" onclick="EBILinguisticsHybrid.closeQuickTeachModal()">Cancelar</button>
            <button type="button" class="st-btn primary st-sm" onclick="EBILinguisticsHybrid.submitQuickTeach()">💾 Guardar y aplicar</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);
    setTimeout(() => {
      const inp = document.getElementById('ebiQtTerm');
      if (inp) inp.focus();
    }, 20);
  }

  function pickQuickCat(catId) {
    const hid = document.getElementById('ebiQtCatVal');
    if (hid) hid.value = catId;
    document.querySelectorAll('#ebiQtCatGrid .ebi-lh-cat-pill').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-cat') === catId);
    });
  }

  function submitQuickTeach() {
    const term = (document.getElementById('ebiQtTerm') || {}).value || '';
    const catId = (document.getElementById('ebiQtCatVal') || {}).value || 'sustantivo';
    const detail = (document.getElementById('ebiQtDetail') || {}).value || '';
    const force = Boolean((document.getElementById('ebiQtForce') || {}).checked);
    const saved = upsertEntry(term, catId, detail, force, '');
    if (saved) closeQuickTeachModal();
  }

  function closeAdminModal() {
    const el = document.getElementById('ebiLingAdminModal');
    if (el) el.remove();
  }

  function setAdminModalTab(tab) {
    adminModalTab = tab || 'dict';
    renderAdminModalBody();
  }

  function openAdminModal(tab) {
    if (!requireAdmin('abrir Gestor Lingüístico')) return;
    if (tab) adminModalTab = tab;
    closeAdminModal();

    const wrap = document.createElement('div');
    wrap.id = 'ebiLingAdminModal';
    wrap.className = 'st-modal-backdrop';
    wrap.onclick = closeAdminModal;
    wrap.innerHTML = `
      <div class="st-modal ebi-lh-admin-modal" onclick="event.stopPropagation()">
        <div class="ebi-lh-mhead">
          <div>
            <h3 style="margin:0;">🧠 Administración Lingüística e Interlineales</h3>
            <div class="ebi-lh-sub">Prioridad: <strong>1. Interlineal + CAMR_AF</strong> → <strong>2. Tu Diccionario (offline-linguistics-custom.js)</strong> → <strong>3. Motor base</strong></div>
          </div>
          <button type="button" class="st-btn secondary st-xs" onclick="EBILinguisticsHybrid.closeAdminModal()">✕</button>
        </div>
        <div id="ebiLhAdminBody" class="ebi-lh-admin-body"></div>
      </div>
    `;
    document.body.appendChild(wrap);
    renderAdminModalBody();
  }

  function renderAdminModalBody() {
    const body = document.getElementById('ebiLhAdminBody');
    if (!body) return;

    const tabsHtml = `
      <div class="ebi-lh-tabs">
        <button type="button" class="ebi-lh-tab ${adminModalTab === 'dict' ? 'active' : ''}" onclick="EBILinguisticsHybrid.setAdminModalTab('dict')">📚 Mi Diccionario (${store.entries.length})</button>
        <button type="button" class="ebi-lh-tab ${adminModalTab === 'interlinears' ? 'active' : ''}" onclick="EBILinguisticsHybrid.setAdminModalTab('interlinears')">🏛️ Interlineales NT / AT</button>
        <button type="button" class="ebi-lh-tab ${adminModalTab === 'github' ? 'active' : ''}" onclick="EBILinguisticsHybrid.setAdminModalTab('github')">☁️ GitHub y Respaldo${store.dirty ? ' ●' : ''}</button>
      </div>
    `;

    let panelHtml = '';

    if (adminModalTab === 'dict') {
      const qNorm = normPhrase(dictSearchQuery);
      const filtered = (store.entries || []).filter(e => {
        if (dictFilterCat !== 'all' && e.catId !== dictFilterCat) return false;
        if (qNorm && !e.norm.includes(qNorm) && !normPhrase(e.detail || '').includes(qNorm)) return false;
        return true;
      });

      panelHtml = `
        <div class="ebi-lh-card">
          <div class="ebi-lh-card-title">➕ Agregar palabra o frase nueva (se aplica al instante en toda la Mesa)</div>
          <div class="ebi-lh-add-grid">
            <input type="text" id="ebiLhAddTerm" class="st-input" placeholder="Palabra o frase (ej. a fin de que, primogénito)…" />
            <select id="ebiLhAddCat" class="st-sel">
              ${EBI_CATEGORIES.map(c => `<option value="${c.id}">${c.icon} ${esc(c.label)}</option>`).join('')}
            </select>
            <input type="text" id="ebiLhAddDet" class="st-input" placeholder="Detalle / función (opcional)…" />
            <button type="button" class="st-btn primary st-sm" onclick="EBILinguisticsHybrid.addEntryFromAdminForm()">+ Agregar</button>
          </div>
          <label class="ebi-lh-check" style="margin-top:6px;">
            <input type="checkbox" id="ebiLhAddForce" />
            <span>Forzar sobre Interlineal (excepción puntual)</span>
          </label>
        </div>

        <div class="ebi-lh-filter-row">
          <input type="text" class="st-input" style="flex:1;" value="${esc(dictSearchQuery)}" placeholder="🔎 Filtrar tus palabras y frases…"
            oninput="EBILinguisticsHybrid.setDictSearch(this.value)" />
          <select class="st-sel" style="max-width:190px;" onchange="EBILinguisticsHybrid.setDictFilterCat(this.value)">
            <option value="all" ${dictFilterCat === 'all' ? 'selected' : ''}>Todas las categorías</option>
            ${EBI_CATEGORIES.map(c => `<option value="${c.id}" ${dictFilterCat === c.id ? 'selected' : ''}>${c.icon} ${esc(c.label)}</option>`).join('')}
          </select>
        </div>

        <div class="ebi-lh-entries-list">
          ${filtered.length ? filtered.map(e => {
            const cm = getCatMeta(e.catId);
            return `
              <div class="ebi-lh-entry-row" style="border-left-color:${cm.hex};">
                <div class="ebi-lh-entry-main">
                  <strong>«${esc(e.term)}»</strong>
                  <span class="ebi-hg-cat" style="background:${cm.hex};">${cm.icon} ${esc(cm.label)}</span>
                  ${e.forceOverInterlinear ? '<span class="ebi-lh-badge warn">Forzado</span>' : ''}
                  ${e.detail ? `<span class="ebi-lh-entry-det">${esc(e.detail)}</span>` : ''}
                </div>
                <div style="display:flex;gap:4px;">
                  <button type="button" class="st-btn secondary st-xs" onclick="EBILinguisticsHybrid.openQuickTeachModal('${esc(e.term)}', '${esc(e.catId)}')" title="Editar">✎</button>
                  <button type="button" class="st-btn secondary st-xs" onclick="EBILinguisticsHybrid.deleteEntry('${esc(e.id)}')" title="Eliminar">✕</button>
                </div>
              </div>
            `;
          }).join('') : `
            <div class="ebi-lh-empty">Aún no has agregado palabras o frases personalizadas${qNorm ? ' que coincidan con el filtro' : ''}. Puedes agregarlas aquí o con <strong>clic derecho → 🧠 Enseñar al motor offline</strong> sobre cualquier palabra del pasaje.</div>
          `}
        </div>

        <div class="ebi-lh-card" style="margin-top:8px;">
          <div class="ebi-lh-card-title">🧪 Probar motor híbrido en vivo</div>
          <div style="display:flex;gap:6px;">
            <input type="text" id="ebiLhTestInput" class="st-input" style="flex:1;" placeholder="Escribe una frase para ver qué nivel clasifica cada palabra…" />
            <button type="button" class="st-btn secondary st-sm" onclick="EBILinguisticsHybrid.runLiveTester()">Probar</button>
          </div>
          <div id="ebiLhTestOut">${lastTestResultHtml}</div>
        </div>
      `;
    } else if (adminModalTab === 'interlinears') {
      const allTagged = getAllTaggedBibles();
      const prefs = store.interlinearPrefs || {};
      const autoNt = getPreferredTaggedBibleId('NT');
      const autoAt = getPreferredTaggedBibleId('AT');
      const autoAtMorph = getPreferredTaggedBibleId('AT', { requireMorph: true });

      panelHtml = `
        <div class="ebi-lh-card">
          <div class="ebi-lh-card-title">🎯 Selección de Interlineal Activa para Auto-colorear, Gramática y Búsqueda Interlineal</div>
          <label class="ebi-lh-check" style="margin-bottom:10px;">
            <input type="checkbox" ${prefs.useInterlinearFirst ? 'checked' : ''} onchange="EBILinguisticsHybrid.updateInterlinearPref('useInterlinearFirst', this.checked)" />
            <span><strong>Usar Base Interlineal + CAMR_AF como Nivel 1</strong> (máxima fidelidad al griego y hebreo)</span>
          </label>
          <div class="ebi-lh-pref-grid">
            <div>
              <label class="ebi-lh-lbl">🏛️ Interlineal para Nuevo Testamento (NT):</label>
              <select class="st-sel" style="width:100%;" onchange="EBILinguisticsHybrid.updateInterlinearPref('ntBibleId', this.value)">
                <option value="" ${!prefs.ntBibleId ? 'selected' : ''}>Automático (actual: ${esc(autoNt)})</option>
                ${allTagged.map(b => `<option value="${esc(b.id)}" ${prefs.ntBibleId === b.id ? 'selected' : ''}>${esc(b.shortTitle || b.name || b.id)}${b.hasMorph ? ' · Morf.' : ''}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="ebi-lh-lbl">📜 Base etiquetada / Interlineal para Antiguo Testamento (AT):</label>
              <select class="st-sel" style="width:100%;" onchange="EBILinguisticsHybrid.updateInterlinearPref('atBibleId', this.value)">
                <option value="" ${!prefs.atBibleId ? 'selected' : ''}>Automático (actual: ${esc(autoAt)})</option>
                ${allTagged.map(b => `<option value="${esc(b.id)}" ${prefs.atBibleId === b.id ? 'selected' : ''}>${esc(b.shortTitle || b.name || b.id)}${b.hasMorph ? ' · Morf.' : ''}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="ebi-lh-hint">En automático: <strong>NT</strong> elige <code>iBY+</code> para RVR1960/RVC y <code>iNA27+</code> para LBLA/NBLA/NVI/NTV; <strong>AT</strong> abre <code>${esc(autoAt)}</code> en Interlineal y usa <code>${esc(autoAtMorph)}</code> (con morfología Andersen-Forbes) para el auto-coloreado gramatical y DIALS.</div>
        </div>

        <div class="ebi-lh-card">
          <div class="ebi-lh-card-title">➕ Registrar nueva Biblia Interlineal / Etiquetada que subas a <code>./biblias/</code></div>
          <div class="ebi-lh-reg-grid">
            <input type="text" id="ebiLhNewId" class="st-input" placeholder="ID único (ej. iNA28_ES)" />
            <input type="text" id="ebiLhNewShort" class="st-input" placeholder="Nombre corto (ej. iNA28+ NT)" />
            <input type="text" id="ebiLhNewName" class="st-input" placeholder="Nombre completo descriptivo" />
            <select id="ebiLhNewTest" class="st-sel">
              <option value="NT">Solo Nuevo Testamento (NT)</option>
              <option value="AT">Solo Antiguo Testamento (AT)</option>
              <option value="BOTH" selected>Toda la Biblia (AT + NT)</option>
            </select>
            <input type="text" id="ebiLhNewJson" class="st-input" placeholder="Ruta JSON (ej. ./biblias/ina28.json)" />
            <input type="text" id="ebiLhNewJs" class="st-input" placeholder="Ruta JS offline (ej. ./biblias/js/ina28.js)" />
            <input type="text" id="ebiLhNewGKey" class="st-input" placeholder="Clave global JS (igual al ID si no aplica)" />
            <select id="ebiLhNewFmt" class="st-sel">
              <option value="tokenized">Formato Tokenizado (RV60+ / Interlineal)</option>
              <option value="inline_braces">Formato llaves {H####}</option>
            </select>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;flex-wrap:wrap;gap:8px;">
            <label class="ebi-lh-check"><input type="checkbox" id="ebiLhNewMorph" checked /><span>Incluye códigos morfológicos</span></label>
            <button type="button" class="st-btn primary st-sm" onclick="EBILinguisticsHybrid.registerExtraTaggedBibleFromForm()">+ Registrar Interlineal</button>
          </div>
        </div>

        ${store.extraTaggedBibles.length ? `
          <div class="ebi-lh-card">
            <div class="ebi-lh-card-title">📦 Interlineales adicionales registradas (${store.extraTaggedBibles.length})</div>
            ${store.extraTaggedBibles.map(b => `
              <div class="ebi-lh-entry-row" style="border-left-color:#0f766e;">
                <div class="ebi-lh-entry-main">
                  <strong>${esc(b.shortTitle)}</strong>
                  <span class="ebi-lh-badge">${esc(b.id)}</span>
                  <span class="ebi-lh-badge">${esc(b.testament)}</span>
                  <span class="ebi-lh-entry-det">${esc(b.jsPath || b.jsonPath)}</span>
                </div>
                <button type="button" class="st-btn secondary st-xs" onclick="EBILinguisticsHybrid.deleteExtraTaggedBible('${esc(b.id)}')" title="Quitar del registro">✕</button>
              </div>
            `).join('')}
          </div>
        ` : ''}
      `;
    } else {
      const cfg = getGithubConfig();
      panelHtml = `
        <div class="ebi-lh-card">
          <div class="ebi-lh-card-title">☁️ Sincronizar <code>curso-fraseo/data/offline-linguistics-custom.js</code> directo con GitHub</div>
          <div class="ebi-lh-hint" style="margin-top:0;margin-bottom:8px;">
            Mientras estudias, todo se guarda al instante en tu navegador (<code>localStorage</code>). Al terminar tu sesión, pulsa <strong>☁️ Sincronizar ahora con GitHub</strong> para subir todas tus palabras, frases e interlineales en 1 solo commit limpio sin tocar <code>offline-linguistics.js</code>.
          </div>
          <div class="ebi-lh-reg-grid">
            <div><label class="ebi-lh-lbl">Usuario / Organización (Owner):</label><input type="text" id="ebiLhGhOwner" class="st-input" value="${esc(cfg.owner)}" /></div>
            <div><label class="ebi-lh-lbl">Repositorio:</label><input type="text" id="ebiLhGhRepo" class="st-input" value="${esc(cfg.repo)}" /></div>
            <div><label class="ebi-lh-lbl">Rama (Branch):</label><input type="text" id="ebiLhGhBranch" class="st-input" value="${esc(cfg.branch)}" /></div>
            <div><label class="ebi-lh-lbl">Ruta del archivo:</label><input type="text" id="ebiLhGhPath" class="st-input" value="${esc(cfg.path)}" /></div>
          </div>
          <div style="margin-top:8px;">
            <label class="ebi-lh-lbl">Token PAT de GitHub (permiso <code>Contents: Read &amp; write</code> · nunca se guarda en el archivo .js):</label>
            <input type="password" id="ebiLhGhToken" class="st-input" value="${esc(cfg.token)}" placeholder="ghp_… o github_pat_…" autocomplete="off" />
          </div>
          <label class="ebi-lh-check" style="margin-top:6px;">
            <input type="checkbox" id="ebiLhGhRemember" ${cfg.rememberToken ? 'checked' : ''} />
            <span>Recordar token en este navegador (desmarca para guardarlo solo en esta sesión)</span>
          </label>

          <div class="ebi-lh-gh-actions">
            <button type="button" class="st-btn primary st-sm" ${ghBusy ? 'disabled' : ''} onclick="EBILinguisticsHybrid.syncToGithub()">☁️ Sincronizar ahora con GitHub${store.dirty ? ' (pendiente)' : ''}</button>
            <button type="button" class="st-btn secondary st-sm" ${ghBusy ? 'disabled' : ''} onclick="EBILinguisticsHybrid.testGithubConnection()">🔍 Probar conexión</button>
            <button type="button" class="st-btn secondary st-sm" ${ghBusy ? 'disabled' : ''} onclick="EBILinguisticsHybrid.pullFromGithub()">🔄 Recargar desde GitHub</button>
            <button type="button" class="st-btn secondary st-sm" onclick="EBILinguisticsHybrid.downloadCustomJsFile()">⬇️ Descargar .js (respaldo offline)</button>
          </div>
          ${ghStatusMsg ? `<div class="ebi-lh-gh-status">${esc(ghStatusMsg)}</div>` : ''}
        </div>
      `;
    }

    body.innerHTML = `${tabsHtml}<div class="ebi-lh-tab-panel">${panelHtml}</div>`;
  }

  function addEntryFromAdminForm() {
    const termEl = document.getElementById('ebiLhAddTerm');
    const catEl = document.getElementById('ebiLhAddCat');
    const detEl = document.getElementById('ebiLhAddDet');
    const forceEl = document.getElementById('ebiLhAddForce');
    if (!termEl) return;
    const saved = upsertEntry(termEl.value, catEl ? catEl.value : 'sustantivo', detEl ? detEl.value : '', Boolean(forceEl && forceEl.checked), '');
    if (saved) {
      renderAdminModalBody();
      const inp = document.getElementById('ebiLhAddTerm');
      if (inp) inp.focus();
    }
  }

  function setDictSearch(val) {
    dictSearchQuery = String(val || '');
    renderAdminModalBody();
  }

  function setDictFilterCat(val) {
    dictFilterCat = String(val || 'all');
    renderAdminModalBody();
  }

  function runLiveTester() {
    const inp = document.getElementById('ebiLhTestInput');
    const out = document.getElementById('ebiLhTestOut');
    if (!inp || !out) return;
    lastTestResultHtml = renderHybridGrammarSnippetHtml(inp.value);
    out.innerHTML = lastTestResultHtml || '<div class="ebi-lh-hint">Escribe una palabra o frase para probar.</div>';
  }

  // ==========================================================================
  // 9. INICIALIZACIÓN Y OBSERVADOR DE SESIÓN ADMIN
  // ==========================================================================
  function init() {
    loadStore();
    installLinguisticsHook();
    hookGrammarSearchTab();
    syncAdminTopbarButton();
    refreshDynamicCatalogSelects();

    // Observar cambios en el botón de sesión Admin (#btnAdminSessionToggle) para mostrar/ocultar
    // automáticamente el botón «🧠 Lingüística» al desbloquear o bloquear el modo Administrador.
    const pill = document.getElementById('btnAdminSessionToggle');
    if (pill && typeof MutationObserver !== 'undefined') {
      const obs = new MutationObserver(() => syncAdminTopbarButton());
      obs.observe(pill, { attributes: true, attributeFilter: ['class', 'style'] });
    }
    const banner = document.getElementById('ebiConfigAdminBanner');
    if (banner && typeof MutationObserver !== 'undefined') {
      const bObs = new MutationObserver(() => syncAdminTopbarButton());
      bObs.observe(banner, { childList: true, subtree: true });
    }
    // Re-intentar hook tardío si algún módulo cargó después
    setTimeout(() => {
      installLinguisticsHook();
      hookGrammarSearchTab();
      syncAdminTopbarButton();
    }, 350);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.EBILinguisticsHybrid = {
    isAdmin,
    preparePassage,
    analyzeTokensOffline: hybridAnalyzeTokensOffline,
    getDialsClauseInsight,
    hasVerseCached: (bookName, chapter, verse) => {
      if (!bookName || !chapter || !verse) return false;
      return refInterlinearCache.has(`${normWord(bookName)}|${Number(chapter)}|${parseInt(verse, 10)}`);
    },
    getPreferredTaggedBibleId,
    getExtraTaggedBibles: () => (store.extraTaggedBibles || []).slice(),
    getInterlinearPrefs: () => Object.assign({}, store.interlinearPrefs),
    getEntries: () => (store.entries || []).slice(),
    isDirty: () => Boolean(store.dirty),
    renderHybridGrammarSnippetHtml,
    openQuickTeachModal,
    closeQuickTeachModal,
    pickQuickCat,
    submitQuickTeach,
    openAdminModal,
    closeAdminModal,
    setAdminModalTab,
    addEntryFromAdminForm,
    upsertEntry,
    deleteEntry,
    setDictSearch,
    setDictFilterCat,
    runLiveTester,
    updateInterlinearPref,
    registerExtraTaggedBibleFromForm,
    deleteExtraTaggedBible,
    testGithubConnection,
    syncToGithub,
    pullFromGithub,
    downloadCustomJsFile,
    syncAdminTopbarButton
  };
})();
