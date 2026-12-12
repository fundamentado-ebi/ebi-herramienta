/* ============================================================================
   EBI EXÉGESIS — UTILIDADES DE IDIOMAS ORIGINALES (v23.14 · MODO MANUAL EXACTO)
   ----------------------------------------------------------------------------
   Opción A (0 % falsos positivos):
   • Sin emparejamiento automático ni adivinación heurística sobre texto plano
     en español (LBLA, RVR1960, NVI, NTV, etc.).
   • Sin precarga de versículos en segundo plano en Markup ni en Morfología.
   • Conserva las utilidades de formato de versículos, normalización Strong,
     priorización de raíz frente a prefijos hebreos (H9001–H9009, H853) y
     apertura directa de códigos Strong en el panel 🔎 Léxico.
   Exposición global: window.EBIOriginalMatcher
   ============================================================================ */
(function (global) {
  'use strict';

  const VERSION = '23.14';
  const MODE = 'manual';

  const HEB_PREFIX_OR_MARKER_STRONGS = new Set([
    'H853', 'H9001', 'H9002', 'H9003', 'H9004', 'H9005', 'H9006', 'H9007', 'H9008', 'H9009'
  ]);

  function isHebrewPrefixStrong(code) {
    if (!code) return false;
    return HEB_PREFIX_OR_MARKER_STRONGS.has(code) || /^H90\d\d$/.test(code);
  }

  function cleanWord(w) {
    return String(w || '')
      .replace(/^[«»"“”‘’'¿¡(\[{•\-–—]+/, '')
      .replace(/[,.;:!?«»"“”‘’')\]}]+$/g, '')
      .trim();
  }

  function normSpanish(w) {
    return cleanWord(w)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeStrong(raw) {
    const m = String(raw || '').trim().match(/^([HGA])0*(\d+)([A-Za-z])?$/i);
    if (!m) return '';
    return `${m[1].toUpperCase()}${parseInt(m[2], 10)}`;
  }

  function parseRefHeader(refStr) {
    const clean = String(refStr || '').replace(/\([^)]*\)/g, '').trim();
    const m = clean.match(/^([1-3]?\s*[a-zA-ZáéíóúÁÉÍÓÚñÑ\.]+)\s+(\d+)/);
    if (!m) return { bookName: '', chapter: 0 };
    return { bookName: m[1].trim(), chapter: parseInt(m[2], 10) || 1 };
  }

  function resolveBookContext(bibleMeta, passageRef) {
    let bookName = (bibleMeta && bibleMeta.bookName) ? String(bibleMeta.bookName).trim() : '';
    let chapter = (bibleMeta && bibleMeta.chapter) ? (parseInt(bibleMeta.chapter, 10) || 1) : 0;
    let version = (bibleMeta && bibleMeta.version) ? String(bibleMeta.version).trim() : 'LBLA';
    let testament = (bibleMeta && bibleMeta.testament) ? String(bibleMeta.testament).toUpperCase() : '';

    if (!bookName && passageRef) {
      const p = parseRefHeader(passageRef);
      bookName = p.bookName;
      chapter = p.chapter;
    }

    if (!testament && bookName && global.ExegesisBibleStore && typeof global.ExegesisBibleStore.resolveBookEntry === 'function') {
      try {
        const ent = global.ExegesisBibleStore.resolveBookEntry(bookName);
        if (ent && ent.testament) testament = String(ent.testament).toUpperCase();
      } catch (e) {}
    }

    const isOT = testament === 'AT' || testament === 'OT';
    return { bookName, chapter: chapter || 1, version, testament: isOT ? 'AT' : 'NT', isOT };
  }

  function pickTaggedId(ctx) {
    if (!ctx || !ctx.bookName) return '';
    const conc = global.EBIConcordance;
    if (!conc) return '';
    if (typeof conc.getRecommendedTaggedBibleId === 'function') {
      try {
        const rec = conc.getRecommendedTaggedBibleId(ctx.bookName, ctx.version, { requireMorph: false });
        if (rec) return rec;
      } catch (e) {}
    }
    return '';
  }

  function selectPrimaryStrongForToken(tok) {
    if (!tok || typeof tok !== 'object') return '';
    const candidates = [];
    const pushList = (arr) => {
      if (!Array.isArray(arr)) return;
      arr.forEach(raw => {
        const c = normalizeStrong(raw);
        if (c && !candidates.includes(c)) candidates.push(c);
      });
    };
    pushList(tok.strongs);
    pushList(tok.dStrongs);
    if (!candidates.length) return '';
    return candidates.find(c => !isHebrewPrefixStrong(c)) || candidates[0];
  }

  function getStrongLemmaInfo(strongCode, fallbackOrig) {
    const code = normalizeStrong(strongCode);
    if (!code) return { code: '', lemma: String(fallbackOrig || '').trim(), translit: '', gloss: '' };
    let lemma = '';
    let translit = '';
    let gloss = '';
    const conc = global.EBIConcordance;
    if (conc && typeof conc.getStrongMeta === 'function') {
      try {
        const meta = conc.getStrongMeta(code);
        if (meta) {
          lemma = String(meta.lemma || meta.orig || meta.word || '').trim();
          translit = String(meta.translit || meta.tr || '').trim();
          gloss = String(meta.gloss || meta.shortDef || '').trim();
        }
      } catch (e) {}
    }
    return { code, lemma: lemma || String(fallbackOrig || '').trim(), translit, gloss };
  }

  function formatVerseList(versesArr) {
    const nums = [];
    const others = [];
    const seen = new Set();
    (versesArr || []).forEach(v => {
      String(v || '').split(/[,\s]+/).forEach(part => {
        const clean = part.replace(/^v\.?\s*/i, '').trim();
        if (!clean || seen.has(clean)) return;
        seen.add(clean);
        if (/^\d+$/.test(clean)) nums.push(parseInt(clean, 10));
        else others.push(clean);
      });
    });
    nums.sort((a, b) => a - b);
    return [...nums.map(String), ...others].join(', ');
  }

  function openStrongInLexicon(code) {
    const clean = normalizeStrong(code);
    if (!clean) return;
    if (global.EBISideRailPro && typeof global.EBISideRailPro.openQuickLexCode === 'function') {
      global.EBISideRailPro.openQuickLexCode(clean);
      return;
    }
    if (global.EBIConcordance && typeof global.EBIConcordance.openStrongCode === 'function') {
      global.EBIConcordance.openStrongCode(clean);
    }
  }

  // API de compatibilidad en modo manual exacto (sin precarga ni emparejamiento heurístico)
  async function preparePassage(verses, bibleMeta, passageRef) {
    const ctx = resolveBookContext(bibleMeta, passageRef);
    return { readyCount: 0, totalCount: 0, taggedId: '', isOT: ctx.isOT, mode: MODE };
  }

  function getPassageStatusSync(verses, bibleMeta, passageRef) {
    const ctx = resolveBookContext(bibleMeta, passageRef);
    return { ready: false, loading: false, readyCount: 0, totalCount: 0, taggedId: '', isOT: ctx.isOT, mode: MODE };
  }

  function resolveWordSync() {
    return { status: 'manual', strong: '', dStrong: '', lemma: '', orig: '', translit: '', morph: '', taggedId: '' };
  }

  function resolveFindingSync() {
    return { status: 'manual', strongs: [], primaryStrong: '', lemma: '', translit: '', allMeta: [], pendingCount: 0 };
  }

  async function resolveFindingAsync() {
    return resolveFindingSync();
  }

  function compareOriginals() {
    return { verdict: 'manual', sharedStrongs: [], primaryStrong: '', lemma: '', translit: '', strongsA: [], strongsB: [], allStrongs: [] };
  }

  function closeMergeConfirmModal() {
    const el = typeof document !== 'undefined' ? document.getElementById('ebiOrigMergeModal') : null;
    if (el && el.parentElement) el.parentElement.removeChild(el);
  }

  function openMergeConfirmModal(opts) {
    if (opts && typeof opts.onConfirmForce === 'function') {
      opts.onConfirmForce();
    }
  }

  function clearCaches() {}
  function onCatalogReady() {}

  global.EBIOriginalMatcher = Object.freeze({
    VERSION,
    MODE,
    normalizeStrong,
    cleanWord,
    normSpanish,
    resolveBookContext,
    pickTaggedId,
    selectPrimaryStrongForToken,
    getStrongLemmaInfo,
    preparePassage,
    getPassageStatusSync,
    resolveWordSync,
    resolveFindingSync,
    resolveFindingAsync,
    compareOriginals,
    formatVerseList,
    openMergeConfirmModal,
    closeMergeConfirmModal,
    openStrongInLexicon,
    clearCaches,
    onCatalogReady
  });
})(typeof window !== 'undefined' ? window : globalThis);
