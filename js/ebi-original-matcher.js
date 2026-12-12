/* ============================================================================
   EBI EXÉGESIS — MOTOR DE PRIORIDAD A IDIOMAS ORIGINALES (v23.12)
   ----------------------------------------------------------------------------
   Resuelve y compara palabras en griego y hebreo/arameo directamente desde los
   interlineales locales (TAGNT+ / TAHOT+ / iNA27+ / iBY+ / WLC_SM / RV1960+)
   vía EBIConcordance, con prioridad absoluta al lema Strong original sobre las
   traducciones en español.

   Mejoras v23.12 (auditoría de exactitud y rendimiento):
   • Caché O(1) en memoria por palabra (wordCache), metadatos Strong
     (strongMetaCache) y contexto de libro/edición (0 escrituras en localStorage).
   • Nunca cachea fallos de carga de versículo de forma permanente (reintenta si
     el catálogo aún estaba inicializándose).
   • Escucha `ebi:catalog-updated` para invalidar caché y re-sincronizar los
     talleres automáticamente cuando llegan TAGNT+ / TAHOT+.
   • En hebreo/griego prioriza el lema léxico de contenido sobre prefijos
     hebreos (H9001–H9009, H853) o artículos (G3588) cuando la palabra española
     es de contenido; y evita falsas coincidencias al comparar frases que solo
     comparten un artículo («la tierra» vs «la cruz»).
   • Rechaza fallbacks puramente posicionales cuando no hay coincidencia real.
   • Limpia el listener `keydown` del modal en todos los cierres (0 fugas).
   • Clic en insignia Strong abre directamente el panel lateral 🔎 Léxico sin
     sacar al usuario de la Mesa de Trabajo.
   Exposición global: window.EBIOriginalMatcher
   ============================================================================ */
(function (global) {
  'use strict';

  const VERSION = '23.13';
  const MODAL_ID = 'ebiOrigMergeModal';

  // Cachés 100 % en memoria
  const verseCache = new Map();      // "book|ch|v|taggedId" -> { ready: true, vObj, hebrewGlosses, isOT, taggedId }
  const inflightVerse = new Map();   // "book|ch|v|taggedId" -> Promise
  const wordCache = new Map();       // "verseKey|wIdx|total|cw" -> resolvedWordObj
  const strongMetaCache = new Map(); // "G3956" -> { code, lemma, translit, gloss }
  const catalogListeners = new Set();
  let activeModalKeyHandler = null;
  let lastCatalogSig = '';

  // Palabras funcionales breves en español (artículos, preposiciones, conjunciones básicas)
  const ES_FUNCTION_WORDS = new Set([
    'el', 'la', 'los', 'las', 'lo', 'al', 'del', 'de', 'un', 'una', 'unos', 'unas',
    'y', 'e', 'o', 'u', 'ni', 'en', 'a', 'con', 'por', 'para', 'hacia', 'desde',
    'hasta', 'sin', 'sobre', 'bajo', 'entre', 'ante', 'tras', 'que', 'como'
  ]);

  // Códigos Strong puramente funcionales/artículos/prefijos que NO deben generar falsos
  // positivos al comparar frases multi-palabra de contenido (ej. "la tierra" vs "la cruz")
  const FUNCTION_STRONGS = new Set([
    'G3588', // ὁ, ἡ, τό (artículo definido)
    'G2532', // καί (y)
    'G1161', // δέ (y/pero partícula)
    'G5037', // τέ (y)
    'H853',  // אֵת (marcador de objeto directo)
    'H9001', 'H9002', 'H9003', 'H9004', 'H9005', 'H9006', 'H9007', 'H9008', 'H9009'
  ]);

  function isFunctionStrong(code) {
    if (!code) return false;
    if (FUNCTION_STRONGS.has(code)) return true;
    return /^H90\d\d$/.test(code);
  }

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normBook(name) {
    return String(name || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .trim();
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
    const cat = typeof conc.getTaggedBibleCatalog === 'function' ? (conc.getTaggedBibleCatalog() || []) : [];
    const findId = (id) => cat.find(c => String(c.id || '').toUpperCase() === id);
    const order = ctx.isOT
      ? ['TAHOT_SM', 'WLC_SM', 'BHS_SM', 'RV1960_SM', 'RV1909']
      : ['TAGNT_SM', 'INA27', 'IBY', 'TGNT_SM', 'RV1960_SM', 'RV1909'];
    for (let i = 0; i < order.length; i++) {
      const hit = findId(order[i]);
      if (hit) return hit.id;
    }
    return cat[0] ? cat[0].id : '';
  }

  function verseCacheKey(bookName, chapter, verse, taggedId) {
    return `${normBook(bookName)}|${Number(chapter) || 1}|${String(verse || '').trim()}|${String(taggedId || '').toUpperCase()}`;
  }

  function getStrongLemmaInfo(strongCode, fallbackOrig) {
    const code = normalizeStrong(strongCode);
    if (!code) {
      return { code: '', lemma: String(fallbackOrig || '').trim(), translit: '', gloss: '' };
    }
    if (strongMetaCache.has(code)) {
      const hit = strongMetaCache.get(code);
      if (hit.lemma || !fallbackOrig) return hit;
      return Object.assign({}, hit, { lemma: String(fallbackOrig || '').trim() });
    }

    let lemma = '';
    let translit = '';
    let gloss = '';
    const conc = global.EBIConcordance;
    if (conc) {
      if (typeof conc.getStrongMeta === 'function') {
        try {
          const meta = conc.getStrongMeta(code);
          if (meta) {
            lemma = String(meta.lemma || meta.orig || meta.word || '').trim();
            translit = String(meta.translit || meta.tr || '').trim();
            gloss = String(meta.gloss || meta.shortDef || '').trim();
          }
        } catch (e) {}
      }
      if ((!lemma || !gloss) && typeof conc.getHoverPreview === 'function') {
        try {
          const prev = conc.getHoverPreview('strong', code);
          if (prev) {
            if (!lemma && prev.lemma) lemma = String(prev.lemma).trim();
            if (!translit && prev.translit) translit = String(prev.translit).trim();
            if (!gloss && prev.snippet) gloss = String(prev.snippet).trim();
          }
        } catch (e) {}
      }
    }

    const res = {
      code,
      lemma: lemma || String(fallbackOrig || '').trim(),
      translit,
      gloss
    };
    if (lemma || translit || gloss) {
      strongMetaCache.set(code, res);
    }
    return res;
  }

  function selectPrimaryStrongForToken(tok, cw, matchRes) {
    const candidates = [];
    const pushList = (arr) => {
      if (!Array.isArray(arr)) return;
      arr.forEach(raw => {
        const c = normalizeStrong(raw);
        if (c && !candidates.includes(c)) candidates.push(c);
      });
    };
    pushList(tok && tok.strongs);
    pushList(tok && tok.dStrongs);
    pushList(matchRes && matchRes.matchedCodes);
    if (!candidates.length) return '';

    const esNorm = normSpanish(cw);
    const wordIsFunction = ES_FUNCTION_WORDS.has(esNorm);
    if (!wordIsFunction) {
      const contentHit = candidates.find(c => !isFunctionStrong(c));
      if (contentHit) return contentHit;
    }
    return candidates[0];
  }

  async function ensureVerseLoaded(bookName, chapter, verse, taggedId, isOT) {
    const conc = global.EBIConcordance;
    if (!conc || typeof conc.getVerseInterlinearData !== 'function' || !bookName || !taggedId) {
      return null;
    }
    const key = verseCacheKey(bookName, chapter, verse, taggedId);
    if (verseCache.has(key)) return verseCache.get(key);
    if (inflightVerse.has(key)) return inflightVerse.get(key);

    const prom = (async () => {
      try {
        const res = await conc.getVerseInterlinearData(bookName, Number(chapter) || 1, Number(verse) || 1, '', taggedId);
        const ready = Boolean(res && res.vObj && Array.isArray(res.vObj.tokens) && res.vObj.tokens.length);
        const entry = {
          ready,
          vObj: (res && res.vObj) ? res.vObj : null,
          hebrewGlosses: Array.isArray(res && res.hebrewGlosses) ? res.hebrewGlosses : [],
          isOT: Boolean(isOT || (res && res.vObj && res.vObj.isRtl)),
          taggedId
        };
        // IMPORTANTE: Solo cachear resultados exitosos (ready=true) para no congelar fallos transitorios
        if (ready) {
          verseCache.set(key, entry);
        }
        return entry;
      } catch (e) {
        return { ready: false, vObj: null, hebrewGlosses: [], isOT: Boolean(isOT), taggedId };
      } finally {
        inflightVerse.delete(key);
      }
    })();

    inflightVerse.set(key, prom);
    return prom;
  }

  async function preparePassage(verses, bibleMeta, passageRef, onReady) {
    const ctx = resolveBookContext(bibleMeta, passageRef);
    const taggedId = pickTaggedId(ctx);
    if (!ctx.bookName || !taggedId || !Array.isArray(verses) || !verses.length) {
      return { readyCount: 0, totalCount: 0, taggedId: '', isOT: ctx.isOT };
    }

    const uniqueVerses = Array.from(new Set(verses.map(v => String(v && v.verse ? v.verse : '').trim()).filter(Boolean)));
    let hadUncached = false;
    uniqueVerses.forEach(v => {
      if (!verseCache.has(verseCacheKey(ctx.bookName, ctx.chapter, v, taggedId))) hadUncached = true;
    });

    const results = await Promise.all(
      uniqueVerses.map(v => ensureVerseLoaded(ctx.bookName, ctx.chapter, v, taggedId, ctx.isOT))
    );
    const readyCount = results.filter(r => r && r.ready).length;

    if (hadUncached && readyCount > 0 && typeof onReady === 'function') {
      try { onReady({ readyCount, totalCount: uniqueVerses.length, taggedId, isOT: ctx.isOT }); } catch (e) {}
    }
    return { readyCount, totalCount: uniqueVerses.length, taggedId, isOT: ctx.isOT };
  }

  function getPassageStatusSync(verses, bibleMeta, passageRef) {
    const ctx = resolveBookContext(bibleMeta, passageRef);
    const taggedId = pickTaggedId(ctx);
    if (!ctx.bookName || !taggedId || !Array.isArray(verses) || !verses.length) {
      return { ready: false, loading: false, readyCount: 0, totalCount: 0, taggedId: '', isOT: ctx.isOT };
    }
    const uniqueVerses = Array.from(new Set(verses.map(v => String(v && v.verse ? v.verse : '').trim()).filter(Boolean)));
    let readyCount = 0;
    let inflightCount = 0;
    uniqueVerses.forEach(v => {
      const k = verseCacheKey(ctx.bookName, ctx.chapter, v, taggedId);
      const ent = verseCache.get(k);
      if (ent && ent.ready) readyCount++;
      else if (inflightVerse.has(k)) inflightCount++;
    });
    return {
      ready: readyCount > 0,
      loading: inflightCount > 0 && readyCount < uniqueVerses.length,
      readyCount,
      totalCount: uniqueVerses.length,
      taggedId,
      isOT: ctx.isOT
    };
  }

  function resolveWordSync(verseNum, wIdx, rawWord, totalWords, bibleMeta, passageRef, verseWords) {
    const ctx = resolveBookContext(bibleMeta, passageRef);
    const taggedId = pickTaggedId(ctx);
    const cw = cleanWord(rawWord);
    if (!ctx.bookName || !taggedId || !cw) {
      return { status: 'pending', strong: '', dStrong: '', lemma: '', orig: '', translit: '', morph: '', taggedId: '' };
    }
    const vKey = verseCacheKey(ctx.bookName, ctx.chapter, verseNum, taggedId);
    const cached = verseCache.get(vKey);
    if (!cached) {
      return { status: 'pending', strong: '', dStrong: '', lemma: '', orig: '', translit: '', morph: '', taggedId };
    }

    const prevCtxW = (Array.isArray(verseWords) && wIdx > 0) ? cleanWord(verseWords[wIdx - 1]).toLowerCase() : '';
    const nextCtxW = (Array.isArray(verseWords) && wIdx >= 0 && wIdx + 1 < verseWords.length) ? cleanWord(verseWords[wIdx + 1]).toLowerCase() : '';
    const wKey = `${vKey}|${wIdx}|${totalWords}|${cw.toLowerCase()}|${prevCtxW}|${nextCtxW}`;
    if (wordCache.has(wKey)) return wordCache.get(wKey);

    if (!cached.ready || !cached.vObj || !Array.isArray(cached.vObj.tokens)) {
      const unm = { status: 'unmatched', strong: '', dStrong: '', lemma: '', orig: '', translit: '', morph: '', taggedId };
      wordCache.set(wKey, unm);
      return unm;
    }

    const conc = global.EBIConcordance;
    if (!conc || typeof conc.matchInterlinearTokens !== 'function') {
      return { status: 'unmatched', strong: '', dStrong: '', lemma: '', orig: '', translit: '', morph: '', taggedId };
    }

    const relPos = (typeof wIdx === 'number' && typeof totalWords === 'number' && totalWords > 1)
      ? Math.max(0, Math.min(1, wIdx / (totalWords - 1)))
      : null;

    let matchRes = null;
    try {
      const matchCtx = Array.isArray(verseWords) ? { words: verseWords, wordIdx: wIdx } : null;
      matchRes = conc.matchInterlinearTokens(cached.vObj, cw, relPos, cached.isOT, cached.hebrewGlosses, matchCtx);
    } catch (e) {}

    // Proteger contra cualquier coincidencia puramente posicional o vacía
    const hasMatchedList = Array.isArray(matchRes && matchRes.matchedTokenIndices);
    const isPositionalOnly = Boolean(
      !matchRes ||
      matchRes.isFallback ||
      matchRes.fallback ||
      matchRes.matchKind === 'positional' ||
      matchRes.matchKind === 'none' ||
      matchRes.matchType === 'positional' ||
      (hasMatchedList && matchRes.matchedTokenIndices.length === 0)
    );

    const tokens = cached.vObj.tokens;
    const pIdx = isPositionalOnly
      ? -1
      : ((matchRes && typeof matchRes.primaryTokenIndex === 'number' && matchRes.primaryTokenIndex >= 0)
          ? matchRes.primaryTokenIndex
          : (hasMatchedList && matchRes.matchedTokenIndices.length ? matchRes.matchedTokenIndices[0] : -1));

    if (pIdx < 0 || !tokens[pIdx]) {
      const unm = { status: 'unmatched', strong: '', dStrong: '', lemma: '', orig: '', translit: '', morph: '', taggedId };
      wordCache.set(wKey, unm);
      return unm;
    }

    const tok = tokens[pIdx];
    const strong = selectPrimaryStrongForToken(tok, cw, matchRes);
    if (!strong) {
      const unm = { status: 'unmatched', strong: '', dStrong: '', lemma: '', orig: '', translit: '', morph: '', taggedId };
      wordCache.set(wKey, unm);
      return unm;
    }

    const orig = String(tok.orig || (cached.isOT ? tok.text : '') || '').trim();
    const info = getStrongLemmaInfo(strong, orig);
    const out = {
      status: 'matched',
      strong,
      dStrong: (tok.dStrongs && tok.dStrongs[0]) || strong,
      lemma: info.lemma || orig,
      orig,
      translit: info.translit || String(tok.tr || '').trim(),
      gloss: info.gloss || '',
      morph: (tok.morphs && tok.morphs[0]) || (matchRes && matchRes.matchedMorphs && matchRes.matchedMorphs[0]) || '',
      taggedId
    };
    wordCache.set(wKey, out);
    return out;
  }

  function extractCoordsFromFinding(finding, verses) {
    const coords = [];
    if (finding && Array.isArray(finding.repTokenKeys) && finding.repTokenKeys.length) {
      finding.repTokenKeys.forEach(k => {
        const [vi, wi] = String(k).split(':').map(Number);
        if (!Number.isNaN(vi) && !Number.isNaN(wi)) coords.push({ vIdx: vi, wIdx: wi });
      });
    } else if (finding && Array.isArray(finding.groupSpans) && finding.groupSpans.length) {
      finding.groupSpans.forEach(sc => {
        for (let wi = sc.startW; wi <= sc.endW; wi++) coords.push({ vIdx: sc.vIdx, wIdx: wi });
      });
    } else if (finding && finding.spanCoords && typeof finding.spanCoords.vIdx === 'number') {
      for (let wi = finding.spanCoords.startW; wi <= finding.spanCoords.endW; wi++) {
        coords.push({ vIdx: finding.spanCoords.vIdx, wIdx: wi });
      }
    }

    // Respaldo para filas manuales o texto editado sin spanCoords
    if (!coords.length && finding && finding.text && Array.isArray(verses) && verses.length) {
      const targetText = String(finding.text || '').replace(/\s*\(\d+×\)\s*$/, '').trim();
      const firstPart = targetText.split('/')[0].trim();
      const targetNorm = normSpanish(firstPart);
      const wordsToMatch = targetNorm.split(/\s+/).filter(Boolean);
      const vNums = String(finding.verse || '').match(/\d+/g) || [];
      if (wordsToMatch.length) {
        const mainWord = wordsToMatch.find(w => !ES_FUNCTION_WORDS.has(w)) || wordsToMatch[0];
        verses.forEach((v, vi) => {
          if (vNums.length && !vNums.includes(String(v.verse))) return;
          const ws = String(v.text || '').trim().split(/\s+/).filter(Boolean);
          ws.forEach((rw, wi) => {
            if (normSpanish(rw) === mainWord) coords.push({ vIdx: vi, wIdx: wi });
          });
        });
      }
    }
    return coords;
  }

  function resolveFindingSync(finding, verses, bibleMeta, passageRef) {
    const coords = extractCoordsFromFinding(finding, verses);
    const strongCounts = new Map();
    const strongMetaMap = new Map();
    let pendingCount = 0;
    let matchedCount = 0;
    let unmatchedCount = 0;

    // Pre-split de versículos usados para no re-dividir el mismo texto múltiples veces
    const splitCache = new Map();
    coords.forEach(({ vIdx, wIdx }) => {
      const vObj = Array.isArray(verses) ? verses[vIdx] : null;
      if (!vObj) return;
      let ws = splitCache.get(vIdx);
      if (!ws) {
        ws = String(vObj.text || '').trim().split(/\s+/).filter(Boolean);
        splitCache.set(vIdx, ws);
      }
      const rawW = ws[wIdx];
      if (!rawW) return;
      const res = resolveWordSync(vObj.verse, wIdx, rawW, ws.length, bibleMeta, passageRef, ws);
      if (res.status === 'pending') {
        pendingCount++;
      } else if (res.status === 'matched' && res.strong) {
        matchedCount++;
        strongCounts.set(res.strong, (strongCounts.get(res.strong) || 0) + 1);
        if (!strongMetaMap.has(res.strong)) strongMetaMap.set(res.strong, res);
      } else {
        unmatchedCount++;
      }
    });

    const allSorted = Array.from(strongCounts.entries())
      .sort((a, b) => {
        const aFunc = isFunctionStrong(a[0]) ? 1 : 0;
        const bFunc = isFunctionStrong(b[0]) ? 1 : 0;
        if (aFunc !== bFunc) return aFunc - bFunc; // Palabras de contenido primero
        return b[1] - a[1];
      })
      .map(([code]) => code);

    // Si hay lemas de contenido en una frase multi-palabra, no dejar que artículos (G3588) dominen
    const contentStrongs = allSorted.filter(c => !isFunctionStrong(c));
    const strongs = contentStrongs.length > 0 ? contentStrongs : allSorted;
    const primaryStrong = strongs[0] || '';
    const primaryMeta = primaryStrong ? strongMetaMap.get(primaryStrong) : null;

    let status = 'unmatched';
    if (strongs.length > 0) status = 'matched';
    else if (pendingCount > 0) status = 'pending';

    return {
      status,
      strongs,
      allStrongsRaw: allSorted,
      primaryStrong,
      lemma: primaryMeta ? primaryMeta.lemma : '',
      orig: primaryMeta ? primaryMeta.orig : '',
      translit: primaryMeta ? primaryMeta.translit : '',
      gloss: primaryMeta ? primaryMeta.gloss : '',
      morph: primaryMeta ? primaryMeta.morph : '',
      taggedId: primaryMeta ? primaryMeta.taggedId : pickTaggedId(resolveBookContext(bibleMeta, passageRef)),
      matchedCount,
      unmatchedCount,
      pendingCount,
      allMeta: strongs.map(c => strongMetaMap.get(c)).filter(Boolean)
    };
  }

  async function resolveFindingAsync(finding, verses, bibleMeta, passageRef) {
    await preparePassage(verses, bibleMeta, passageRef);
    return resolveFindingSync(finding, verses, bibleMeta, passageRef);
  }

  function compareOriginals(origA, origB) {
    const rawA = Array.isArray(origA && origA.strongs) ? origA.strongs.filter(Boolean) : [];
    const rawB = Array.isArray(origB && origB.strongs) ? origB.strongs.filter(Boolean) : [];

    // Priorizar siempre lemas de contenido (evita falsos positivos por artículo G3588 compartido)
    const contentA = rawA.filter(c => !isFunctionStrong(c));
    const contentB = rawB.filter(c => !isFunctionStrong(c));
    const sA = contentA.length ? contentA : rawA;
    const sB = contentB.length ? contentB : rawB;

    if (sA.length && sB.length) {
      const setB = new Set(sB);
      const shared = sA.filter(c => setB.has(c));
      if (shared.length > 0) {
        const info = getStrongLemmaInfo(shared[0], (origA && origA.orig) || (origB && origB.orig) || '');
        return {
          verdict: 'match',
          sharedStrongs: shared,
          primaryStrong: shared[0],
          lemma: info.lemma,
          translit: info.translit,
          strongsA: sA,
          strongsB: sB,
          allStrongs: Array.from(new Set([...sA, ...sB]))
        };
      }
      return {
        verdict: 'mismatch',
        sharedStrongs: [],
        primaryStrong: '',
        lemma: '',
        translit: '',
        strongsA: sA,
        strongsB: sB,
        allStrongs: Array.from(new Set([...sA, ...sB]))
      };
    }

    return {
      verdict: 'unverified',
      sharedStrongs: [],
      primaryStrong: sA[0] || sB[0] || '',
      lemma: (origA && origA.lemma) || (origB && origB.lemma) || '',
      translit: (origA && origA.translit) || (origB && origB.translit) || '',
      strongsA: sA,
      strongsB: sB,
      allStrongs: Array.from(new Set([...sA, ...sB]))
    };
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

  // ============================================================================
  // MODAL DE ADVERTENCIA / VERIFICACIÓN EN IDIOMA ORIGINAL AL UNIR LÍNEAS
  // ============================================================================
  function closeMergeConfirmModal() {
    if (activeModalKeyHandler) {
      global.removeEventListener('keydown', activeModalKeyHandler);
      activeModalKeyHandler = null;
    }
    const el = document.getElementById(MODAL_ID);
    if (el && el.parentElement) el.parentElement.removeChild(el);
  }

  function openMergeConfirmModal(opts) {
    closeMergeConfirmModal();
    const { itemA, itemB, origA, origB, comparison, onConfirmForce, onCancel } = opts || {};
    const isMismatch = comparison && comparison.verdict === 'mismatch';

    const renderSideBox = (label, item, orig) => {
      const hasS = orig && orig.strongs && orig.strongs.length > 0;
      return `
        <div class="eom-compare-card ${hasS ? 'has-orig' : 'no-orig'}">
          <div class="eom-compare-kicker">${esc(label)} · v.${esc(item.verse || '?')}</div>
          <div class="eom-compare-es">«${esc(item.text || '')}»</div>
          ${hasS ? `
            <div class="eom-compare-orig">
              ${(orig.allMeta || []).map(m => `
                <div class="eom-orig-line">
                  <span class="eom-strong-pill">${esc(m.strong)}</span>
                  <strong class="eom-lemma">${esc(m.lemma || m.orig || '')}</strong>
                  ${m.translit ? `<span class="eom-translit">(${esc(m.translit)})</span>` : ''}
                </div>
              `).join('')}
            </div>
          ` : `
            <div class="eom-compare-missing">Sin equivalencia directa 1:1 en el interlineal (traducción implícita en español o pasaje sin libro/capítulo).</div>
          `}
        </div>
      `;
    };

    const backdrop = document.createElement('div');
    backdrop.id = MODAL_ID;
    backdrop.className = 'eom-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.innerHTML = `
      <div class="eom-modal">
        <div class="eom-head ${isMismatch ? 'is-warn' : 'is-info'}">
          <div class="eom-title-wrap">
            <span>${isMismatch ? '⚠️ Palabras distintas en el idioma original' : 'ℹ️ Verificación en idioma original incompleta'}</span>
          </div>
          <button type="button" class="eom-btn" data-eom-act="cancel" title="Cerrar (Esc)">✕</button>
        </div>
        <div class="eom-body">
          <p class="eom-lead">
            ${isMismatch
              ? 'Aunque estas palabras se parezcan o se traduzcan de forma similar en español, en el <strong>idioma original (griego/hebreo)</strong> corresponden a <strong>lemas diferentes</strong>. Para mantener la fidelidad textual, se recomienda <strong>no unirlas</strong>.'
              : 'Una o ambas palabras no tienen un token directo 1:1 en el interlineal (por ejemplo, palabras añadidas por la traducción española como <em>«cosas»</em> o un pasaje pegado sin referencia de libro y capítulo).'}
          </p>
          <div class="eom-compare-grid">
            ${renderSideBox('Línea 1', itemA || {}, origA || {})}
            ${renderSideBox('Línea 2', itemB || {}, origB || {})}
          </div>
          ${isMismatch ? `
            <div class="eom-hint">
              💡 Si realmente deseas agruparlas como <strong>familia léxica relacionada</strong> (por ejemplo un verbo y su sustantivo derivado), puedes elegir <em>«Unir de todos modos»</em> y la línea quedará marcada en ámbar mostrando ambos códigos Strong.
            </div>
          ` : ''}
        </div>
        <div class="eom-foot">
          <button type="button" class="eom-btn secondary" data-eom-act="force">
            ${isMismatch ? '🔗 Unir de todos modos (Familia léxica)' : '⊕ Unir de todos modos'}
          </button>
          <button type="button" class="eom-btn primary" data-eom-act="cancel">
            ✕ Mantener separadas (Recomendado)
          </button>
        </div>
      </div>
    `;

    backdrop.onclick = (ev) => {
      if (ev.target === backdrop) {
        closeMergeConfirmModal();
        if (typeof onCancel === 'function') onCancel();
        return;
      }
      const btn = ev.target.closest('[data-eom-act]');
      if (!btn) return;
      const act = btn.dataset.eomAct;
      closeMergeConfirmModal();
      if (act === 'force') {
        if (typeof onConfirmForce === 'function') onConfirmForce();
      } else {
        if (typeof onCancel === 'function') onCancel();
      }
    };

    document.body.appendChild(backdrop);

    activeModalKeyHandler = (ev) => {
      if (ev.key === 'Escape' && document.getElementById(MODAL_ID)) {
        ev.preventDefault();
        closeMergeConfirmModal();
        if (typeof onCancel === 'function') onCancel();
      }
    };
    global.addEventListener('keydown', activeModalKeyHandler);
  }

  function openStrongInLexicon(code) {
    const clean = normalizeStrong(code);
    if (!clean) return;
    // Preferir panel lateral 🔎 Léxico sin sacar al usuario de la Mesa de Trabajo
    if (global.EBISideRailPro && typeof global.EBISideRailPro.openQuickLexCode === 'function') {
      global.EBISideRailPro.openQuickLexCode(clean);
      return;
    }
    if (global.EBIConcordance && typeof global.EBIConcordance.openStrongCode === 'function') {
      global.EBIConcordance.openStrongCode(clean);
    }
  }

  function clearCaches() {
    verseCache.clear();
    wordCache.clear();
    strongMetaCache.clear();
  }

  function onCatalogReady(fn) {
    if (typeof fn === 'function') catalogListeners.add(fn);
  }

  if (typeof global.addEventListener === 'function') {
    global.addEventListener('ebi:catalog-updated', () => {
      const cat = (global.EBIConcordance && typeof global.EBIConcordance.getTaggedBibleCatalog === 'function')
        ? (global.EBIConcordance.getTaggedBibleCatalog() || [])
        : [];
      const sig = cat.map(c => c.id).join(',');
      if (sig && sig !== lastCatalogSig) {
        lastCatalogSig = sig;
        wordCache.clear();
        strongMetaCache.clear();
        catalogListeners.forEach(fn => {
          try { fn(); } catch (e) {}
        });
      }
    });
  }

  global.EBIOriginalMatcher = Object.freeze({
    VERSION,
    normalizeStrong,
    cleanWord,
    normSpanish,
    resolveBookContext,
    pickTaggedId,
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
