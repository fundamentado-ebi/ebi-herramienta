// ============================================================================
// MOTOR UNIFICADO DE CONCORDANCIA BÍBLICA (9 BIBLIAS), STRONG LOCAL
// (RV1909 + LÉXICO STRONG), NOMENCLATURA MORFOLÓGICA Y PREFIJOS/RAÍZ/SUFIJOS
// Funciona 100% offline tanto abriendo index.html en carpeta local (file://)
// mediante biblias/js/*.js como en servidor web (Node/Coolify) vía fetch().
// Conserva 100% intactos todos los botones externos hacia logosklogos.com.
// ============================================================================
(function () {
    'use strict';

    // =========================================================================
    // UTILIDADES GENERALES
    // =========================================================================
    function escHtml(s) {
        return String(s ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function stripAccents(s) {
        return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    }

    function normSearch(s) {
        return stripAccents(s).toLowerCase().replace(/\s+/g, ' ').trim();
    }

    function cleanTokenWord(w) {
        return String(w || '')
            .replace(/^[,.;:!?«»"“”‘’'(\[{—–\-¶•·¡¿]+|[,.;:!?«»"“”‘’')\]}—–\-¶•·]+$/g, '')
            .trim();
    }

    function escapeRegex(s) {
        return String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    function normalizeStrongCode(raw) {
        const m = String(raw || '').trim().match(/^([HGhg])0*(\d+)([A-Za-z])?$/);
        if (!m) return '';
        return m[1].toUpperCase() + String(parseInt(m[2], 10));
    }

    function normalizeExtendedStrongCode(raw) {
        const m = String(raw || '').trim().match(/^([HAGhag])0*(\d+)([A-Za-z])?$/);
        if (!m) return '';
        const p = m[1].toUpperCase();
        const n = parseInt(m[2], 10);
        const suf = m[3] || '';
        const pad = n < 10000 ? String(n).padStart(4, '0') : String(n);
        return p + pad + suf;
    }

    function highlightNormalized(text, query, wholeWord) {
        const raw = String(text || '');
        const qNorm = normSearch(query);
        if (!qNorm) return escHtml(raw);

        const accentMap = {
            a: '[aáàäâ]', e: '[eéèëê]', i: '[iíìïî]',
            o: '[oóòöô]', u: '[uúùüû]', n: '[nñ]'
        };
        const tokens = qNorm.split(' ').filter(Boolean);
        const patternParts = tokens.map(tok =>
            tok.split('').map(ch => accentMap[ch] || escapeRegex(ch)).join('')
        );
        const core = patternParts.join('\\s+');
        const pat = wholeWord
            ? `(?<![\\p{L}\\p{N}_])(${core})(?![\\p{L}\\p{N}_])`
            : `(${core})`;

        try {
            const re = new RegExp(pat, 'giu');
            let out = '';
            let lastIdx = 0;
            let m;
            while ((m = re.exec(raw)) !== null) {
                if (m.index > lastIdx) out += escHtml(raw.slice(lastIdx, m.index));
                out += `<mark class="ebi-conc-hl">${escHtml(m[0])}</mark>`;
                lastIdx = m.index + m[0].length;
                if (m[0].length === 0) re.lastIndex++;
            }
            if (lastIdx < raw.length) out += escHtml(raw.slice(lastIdx));
            return out;
        } catch (e) {
            return escHtml(raw);
        }
    }

    function getBookCatalog() {
        if (window.ExegesisBibleStore && Array.isArray(window.ExegesisBibleStore.BOOK_CATALOG)) {
            return window.ExegesisBibleStore.BOOK_CATALOG;
        }
        return [];
    }

    function loadScriptAsset(src, getter) {
        return new Promise((resolve) => {
            try {
                const existing = getter();
                if (existing) { resolve(existing); return; }
            } catch (e) {}
            const script = document.createElement('script');
            script.src = src;
            script.async = true;
            script.onload = () => {
                try { resolve(getter() || null); } catch (e) { resolve(null); }
            };
            script.onerror = () => resolve(null);
            document.head.appendChild(script);
        });
    }

    async function fetchJsonCandidates(urls) {
        let lastErr = '';
        for (let i = 0; i < urls.length; i++) {
            try {
                const res = await fetch(urls[i]);
                if (!res.ok) {
                    lastErr = `HTTP ${res.status} (${urls[i]})`;
                    continue;
                }
                const data = await res.json();
                if (data) return { data, error: '' };
            } catch (e) {
                lastErr = e && e.message ? e.message : 'Error de red';
            }
        }
        return { data: null, error: lastErr || 'No se pudo cargar el archivo JSON.' };
    }

    // =========================================================================
    // 1. INDEXADOR Y BUSCADOR DE CONCORDANCIA EN ESPAÑOL (9 BIBLIAS LOCALES)
    // =========================================================================
    const indexedBibleCache = {};

    function buildVersionIndex(verKey, bibleMap) {
        if (indexedBibleCache[verKey]) return indexedBibleCache[verKey];
        const catalog = getBookCatalog();
        const keyToBook = {};
        const bookOrder = {};
        catalog.forEach((b, idx) => {
            bookOrder[b.id] = idx;
            (b.jsonKeys || [b.id]).forEach(jk => { keyToBook[jk] = b; });
            keyToBook[b.id] = b;
        });

        const entries = [];
        const seen = new Set();

        for (const rawKey of Object.keys(bibleMap || {})) {
            const m = rawKey.match(/^(.+?)\s+(\d+):(\d+)$/);
            if (!m) continue;
            const bkRaw = m[1].trim();
            const ch = parseInt(m[2], 10);
            const vs = parseInt(m[3], 10);
            const book = keyToBook[bkRaw] || (window.ExegesisBibleStore && window.ExegesisBibleStore.resolveBookEntry(bkRaw));
            if (!book) continue;
            const dedupKey = `${book.id}|${ch}|${vs}`;
            if (seen.has(dedupKey)) continue;
            seen.add(dedupKey);
            const text = String(bibleMap[rawKey] || '').trim();
            if (!text) continue;

            entries.push({
                bookId: book.id,
                bookDisplay: book.display,
                testament: book.testament,
                abbrev: book.abbrev,
                bookOrder: bookOrder[book.id] ?? 999,
                chapter: ch,
                verse: vs,
                text,
                norm: normSearch(text)
            });
        }

        entries.sort((a, b) => (a.bookOrder - b.bookOrder) || (a.chapter - b.chapter) || (a.verse - b.verse));
        indexedBibleCache[verKey] = entries;
        return entries;
    }

    function countMatchesInNorm(normText, qNorm, wholeWord) {
        if (!qNorm) return 0;
        if (!wholeWord) {
            let count = 0;
            let pos = 0;
            while ((pos = normText.indexOf(qNorm, pos)) !== -1) {
                count++;
                pos += qNorm.length;
            }
            return count;
        }
        try {
            const re = new RegExp(`(?<![a-z0-9_])${escapeRegex(qNorm)}(?![a-z0-9_])`, 'g');
            const m = normText.match(re);
            return m ? m.length : 0;
        } catch (e) {
            return normText.includes(qNorm) ? 1 : 0;
        }
    }

    async function querySpanishConcordance({ query, version = 'LBLA', scope = 'ALL', bookId = '', wholeWord = true }) {
        const q = String(query || '').trim();
        if (!q || q.length < 2) {
            return { ok: false, error: 'Escribe al menos 2 letras para buscar.' };
        }
        if (!window.ExegesisBibleStore || typeof window.ExegesisBibleStore.ensureBibleLoaded !== 'function') {
            return { ok: false, error: 'El motor de Biblias locales aún no está listo.' };
        }
        const bibleMap = await window.ExegesisBibleStore.ensureBibleLoaded(version);
        if (!bibleMap || Object.keys(bibleMap).length === 0) {
            return { ok: false, error: `No se pudo cargar ${version} desde ./biblias/ ni ./biblias/js/.` };
        }

        const entries = buildVersionIndex(version, bibleMap);
        const qNorm = normSearch(q);
        const matched = [];
        const perBook = new Map();
        let totalOcc = 0;

        for (let i = 0; i < entries.length; i++) {
            const e = entries[i];
            if (scope === 'AT' && e.testament !== 'AT') continue;
            if (scope === 'NT' && e.testament !== 'NT') continue;
            if (scope === 'BOOK' && bookId && e.bookId !== bookId) continue;

            if (!e.norm.includes(qNorm)) continue;
            const occ = countMatchesInNorm(e.norm, qNorm, wholeWord);
            if (occ <= 0) continue;

            totalOcc += occ;
            matched.push({ entry: e, occ });
            const prev = perBook.get(e.bookId) || {
                bookId: e.bookId, display: e.bookDisplay, testament: e.testament,
                order: e.bookOrder, verses: 0, occ: 0
            };
            prev.verses += 1;
            prev.occ += occ;
            perBook.set(e.bookId, prev);
        }

        const bookCounts = Array.from(perBook.values()).sort((a, b) => (b.occ - a.occ) || (a.order - b.order));
        return {
            ok: true,
            query: q,
            version,
            scope,
            bookId,
            wholeWord,
            results: matched,
            bookCounts,
            totalOccurrences: totalOcc
        };
    }

    // =========================================================================
    // 2. MOTOR UNIVERSAL MULTI-BIBLIA (STRONG / INTERLINEALES), MULTI-LÉXICO
    //    Y DICCIONARIOS MORFOLÓGICOS (100% OFFLINE + SERVIDOR AUTO-DETECT)
    // =========================================================================
    const taggedBibleCache = new Map();     // id -> { id, meta, hasStrong, hasMorph, isInterlinear, versesList, verseByRef, byCodeIndex, byMorphIndex }
    const taggedBibleLoading = new Map();
    const lexiconCache = new Map();         // id -> { id, meta, isMultilexicon, dictionaries, entriesMap }
    const lexiconLoading = new Map();
    const morphDictCache = new Map();       // id -> { id, meta, exactMap, upperMap }
    const morphDictLoading = new Map();

    // Compatibilidad heredada para código que lea strongStore.error
    const strongStore = { loaded: false, error: '' };

    function decodeHtmlEntities(str) {
        const s = String(str || '');
        if (!s.includes('&')) return s;
        const txt = document.createElement('textarea');
        txt.innerHTML = s;
        return txt.value;
    }

    function getPlainVersionsList() {
        if (window.EBIBibleRegistry && typeof window.EBIBibleRegistry.getPlainBibles === 'function') {
            const list = window.EBIBibleRegistry.getPlainBibles().map(x => String(x.id).toUpperCase());
            if (list.length) return list;
        }
        if (window.ExegesisBibleStore && typeof window.ExegesisBibleStore.getAvailableVersions === 'function') {
            const list = window.ExegesisBibleStore.getAvailableVersions();
            if (list.length) return list;
        }
        return ['LBLA', 'NBLA', 'RVR1960', 'NVI', 'NTV', 'RVC', 'DHH94I', 'DHHS94', 'TLAI'];
    }

    function getTaggedBibleCatalog() {
        let base = [];
        if (window.EBIBibleRegistry && typeof window.EBIBibleRegistry.getTaggedBibles === 'function') {
            const list = window.EBIBibleRegistry.getTaggedBibles();
            if (list.length) base = list.slice();
        }
        if (!base.length) {
            base = [
                {
                    id: 'RV1960_SM', slug: 'rv1960_strong_morf', shortTitle: 'RV1960+ (Strong + Morf.)',
                    name: 'Reina-Valera 1960 con Strong y Morfología', type: 'tagged_es',
                    hasStrong: true, hasMorph: true, isInterlinear: false, format: 'tokenized',
                    globalNs: '__EXEGESIS_INTERLINEAR__', globalKey: 'RV1960_SM',
                    jsonPath: './biblias/rv1960_strong_morf.json', jsPath: './biblias/js/rv1960_strong_morf.js'
                },
                {
                    id: 'RV1909', slug: 'rv_1909_strongs', shortTitle: 'RV1909 (Strong)',
                    name: 'Reina-Valera 1909 con Números de Strong', type: 'strong_bible',
                    hasStrong: true, hasMorph: false, isInterlinear: false, format: 'inline_braces',
                    globalNs: '__EXEGESIS_STRONG__', globalKey: 'RV1909',
                    jsonPath: './biblias/rv_1909_strongs.json', jsPath: './biblias/js/rv_1909_strongs.js'
                }
            ];
        }
        // Incluir automáticamente cualquier Biblia interlineal nueva registrada por el Administrador
        const extras = (window.EBILinguisticsHybrid && typeof window.EBILinguisticsHybrid.getExtraTaggedBibles === 'function')
            ? window.EBILinguisticsHybrid.getExtraTaggedBibles()
            : ((window.__EBI_CUSTOM_LINGUISTICS__ && Array.isArray(window.__EBI_CUSTOM_LINGUISTICS__.extraTaggedBibles))
                ? window.__EBI_CUSTOM_LINGUISTICS__.extraTaggedBibles
                : []);
        if (extras && extras.length) {
            const seen = new Set(base.map(x => String(x.id).toUpperCase()));
            extras.forEach(ex => {
                if (ex && ex.id && !seen.has(String(ex.id).toUpperCase())) {
                    seen.add(String(ex.id).toUpperCase());
                    base.push(ex);
                }
            });
        }
        return base;
    }

    function getLexiconCatalog() {
        if (window.EBIBibleRegistry && typeof window.EBIBibleRegistry.getLexicons === 'function') {
            const list = window.EBIBibleRegistry.getLexicons();
            if (list.length) return list;
        }
        return [
            {
                id: 'MULTILEXICO', slug: 'multilexico_strong', shortTitle: 'Multiléxico (5 Diccionarios)',
                name: 'Multiléxico Bíblico (Strong, Chávez, Tuggy, Vine, Swanson)',
                type: 'strong_multilexicon', isMultilexicon: true,
                globalNs: '__EXEGESIS_LEXICONS__', globalKey: 'MULTILEXICO',
                jsonPath: './biblias/multilexico_strong.json', jsPath: './biblias/js/multilexico_strong.js',
                dictionaries: {
                    strong: 'Diccionario Strong (ES)',
                    chavez: 'Moisés Chávez (Hebreo)',
                    tuggy: 'Alfred Tuggy (Griego)',
                    vine: 'W. E. Vine (AT/NT)',
                    swanson: 'James Swanson'
                }
            },
            {
                id: 'STRONGS_BASE', slug: 'strongs_definitions_limpio', shortTitle: 'Strong Base (14,696)',
                name: 'Definiciones Strong Base', type: 'strong_base', isMultilexicon: false,
                globalNs: '__EXEGESIS_STRONG__', globalKey: 'DEFS',
                jsonPath: './biblias/strongs_definitions_limpio.json', jsPath: './biblias/js/strongs_definitions_limpio.js'
            }
        ];
    }

    function getMorphDictCatalog() {
        if (window.EBIBibleRegistry && typeof window.EBIBibleRegistry.getMorphDicts === 'function') {
            const list = window.EBIBibleRegistry.getMorphDicts();
            if (list.length) return list;
        }
        return [
            {
                id: 'CAMR_AF', slug: 'diccionario_morfologia_camr_af', shortTitle: 'CAMR + Andersen-Forbes',
                name: 'Diccionario Morfológico Griego (RMAC + Compacto RV60+) y Hebreo (Andersen-Forbes)',
                type: 'morphology_dict',
                globalNs: '__EXEGESIS_MORPH_DICT__', globalKey: 'CAMR_AF',
                jsonPath: './biblias/diccionario_morfologia_camr_af.json',
                jsPath: './biblias/js/diccionario_morfologia_camr_af.js'
            }
        ];
    }

    function getRecommendedTaggedBibleId(bookNameOrTestament, readingVersion, opts) {
        const o = Object.assign({ requireMorph: false }, opts || {});
        const barVerEl = (typeof document !== 'undefined') ? document.getElementById('phrasingBibleVersion') : null;
        const activeVer = String(readingVersion || (barVerEl && barVerEl.value) || 'LBLA').trim().toUpperCase();

        if (window.EBILinguisticsHybrid && typeof window.EBILinguisticsHybrid.getPreferredTaggedBibleId === 'function') {
            const pref = window.EBILinguisticsHybrid.getPreferredTaggedBibleId(bookNameOrTestament, {
                requireMorph: o.requireMorph,
                readingVersion: activeVer
            });
            if (pref) return pref;
        }

        const list = getTaggedBibleCatalog();
        const findById = (id) => list.find(x => String(x.id).toUpperCase() === String(id).toUpperCase());
        let test = '';
        const raw = String(bookNameOrTestament || '').trim();
        if (raw.toUpperCase() === 'NT' || raw.toUpperCase() === 'AT' || raw.toUpperCase() === 'OT') {
            test = raw.toUpperCase() === 'OT' ? 'AT' : raw.toUpperCase();
        } else if (raw && window.ExegesisBibleStore && typeof window.ExegesisBibleStore.resolveBookEntry === 'function') {
            const be = window.ExegesisBibleStore.resolveBookEntry(raw);
            if (be && be.testament) test = String(be.testament).toUpperCase();
        }

        if (test === 'NT') {
            const isByz = activeVer === 'RVR1960' || activeVer === 'RVC' || activeVer === 'RV1960' || activeVer === 'RV1909';
            const order = o.requireMorph
                ? (isByz ? ['IBY', 'INA27', 'TAGNT_SM', 'TGNT_SM', 'RV1960_SM'] : ['INA27', 'TAGNT_SM', 'IBY', 'TGNT_SM', 'RV1960_SM'])
                : (isByz ? ['TAGNT_SM', 'IBY', 'INA27', 'TGNT_SM', 'RV1960_SM'] : ['TAGNT_SM', 'INA27', 'IBY', 'TGNT_SM', 'RV1960_SM']);
            for (let i = 0; i < order.length; i++) {
                const hit = findById(order[i]);
                if (hit && (!o.requireMorph || hit.hasMorph)) return hit.id;
            }
        } else if (test === 'AT') {
            const order = o.requireMorph ? ['RV1960_SM', 'TAHOT_SM', 'WLC_SM', 'BHS_SM'] : ['TAHOT_SM', 'WLC_SM', 'BHS_SM', 'RV1960_SM', 'RV1909'];
            for (let i = 0; i < order.length; i++) {
                const hit = findById(order[i]);
                if (hit && (!o.requireMorph || hit.hasMorph)) return hit.id;
            }
        }
        return (list[0] && list[0].id) || 'RV1960_SM';
    }

    function getDefaultTaggedBibleId(bookNameOrTestament, readingVersion) {
        return getRecommendedTaggedBibleId(bookNameOrTestament, readingVersion, { requireMorph: false });
    }

    function isTaggedCompatibleWithTestament(taggedId, testament) {
        if (!testament) return true;
        const entry = getTaggedBibleCatalog().find(x => String(x.id).toUpperCase() === String(taggedId || '').toUpperCase());
        if (!entry) return false;
        const sc = String(entry.scope || 'FULL').toUpperCase();
        const t = String(testament).toUpperCase();
        if (t === 'NT') return sc !== 'OT' && sc !== 'AT';
        if (t === 'AT' || t === 'OT') return sc !== 'NT';
        return true;
    }

    function getDefaultLexiconId() {
        const list = getLexiconCatalog();
        return (list[0] && list[0].id) || 'MULTILEXICO';
    }

    function getDefaultMorphDictId() {
        const list = getMorphDictCatalog();
        return (list[0] && list[0].id) || 'CAMR_AF';
    }

    function getGlobalValue(ns, key) {
        if (!ns || !key) return null;
        return (window[ns] && window[ns][key]) || null;
    }

    async function loadRegistryResource(entry) {
        if (!entry) return { data: null, error: 'Recurso no encontrado en el catálogo.' };
        const getter = () => getGlobalValue(entry.globalNs, entry.globalKey);
        const already = getter();
        if (already) return { data: already, error: '' };

        const isFileProto = (typeof location !== 'undefined' && location.protocol === 'file:');
        const jsonUrls = [];
        if (entry.jsonPath) jsonUrls.push(entry.jsonPath);
        if (entry.slug) {
            jsonUrls.push(`./biblias/${entry.slug}.json`);
            jsonUrls.push(`./Biblias/${entry.slug}.json`);
        }
        const jsSrc = entry.jsPath || (entry.slug ? `./biblias/js/${entry.slug}.js` : '');

        let lastErr = '';
        if (isFileProto) {
            if (jsSrc) {
                const d = await loadScriptAsset(jsSrc, getter);
                if (d) return { data: d, error: '' };
            }
            if (jsonUrls.length) {
                const f = await fetchJsonCandidates(jsonUrls);
                if (f.data) return { data: f.data, error: '' };
                lastErr = f.error;
            }
        } else {
            if (jsonUrls.length) {
                const f = await fetchJsonCandidates(jsonUrls);
                if (f.data) return { data: f.data, error: '' };
                lastErr = f.error;
            }
            if (jsSrc) {
                const d = await loadScriptAsset(jsSrc, getter);
                if (d) return { data: d, error: '' };
            }
        }
        return { data: null, error: `No se pudo cargar ${entry.shortTitle || entry.id} (${jsSrc || entry.jsonPath}).${lastErr ? ' ' + lastErr : ''}` };
    }

    // Extrae pares (palabra/segmento + [códigos Strong]) de un versículo con llaves {H####}
    function parseTaggedVerseSegments(rawText) {
        const segments = [];
        const parts = String(rawText || '').split(/(\{[HG]0*\d+\})/gi);
        let curText = '';
        let curCodes = [];

        for (let i = 0; i < parts.length; i++) {
            const p = parts[i];
            if (!p) continue;
            const cm = p.match(/^\{([HG]0*\d+)\}$/i);
            if (cm) {
                const code = normalizeStrongCode(cm[1]);
                if (code) curCodes.push(code);
            } else {
                if (curCodes.length > 0) {
                    segments.push({ text: curText, orig: '', strongs: curCodes.slice(), morphs: [] });
                    curText = p;
                    curCodes = [];
                } else {
                    curText += p;
                }
            }
        }
        if (curText || curCodes.length > 0) {
            segments.push({ text: curText, orig: '', strongs: curCodes, morphs: [] });
        }
        return segments;
    }

    function normalizeTokenObject(tok) {
        if (!tok || typeof tok !== 'object') return null;
        const text = String(tok.t ?? tok.es ?? tok.gloss ?? tok.text ?? tok.w ?? '').trim();
        const orig = String(tok.g ?? tok.grk ?? tok.heb ?? tok.orig ?? tok.w_orig ?? tok.lemma ?? '').trim();
        const rawS = Array.isArray(tok.s) ? tok.s : (tok.s ? [tok.s] : (Array.isArray(tok.strongs) ? tok.strongs : (tok.strong ? [tok.strong] : [])));
        const rawDs = Array.isArray(tok.ds) ? tok.ds : (tok.ds ? [tok.ds] : []);
        const rawM = Array.isArray(tok.m) ? tok.m : (tok.m ? [tok.m] : (Array.isArray(tok.morphs) ? tok.morphs : (tok.morph ? [tok.morph] : [])));
        const strongs = rawS.map(normalizeStrongCode).filter(Boolean);
        const dStrongs = rawDs.map(normalizeExtendedStrongCode).filter(Boolean);
        const morphs = rawM.map(x => String(x || '').trim()).filter(Boolean);
        const out = { text, orig, strongs, morphs };
        if (dStrongs.length) out.dStrongs = dStrongs;
        if (tok.seg) out.seg = String(tok.seg).trim();
        if (tok.tr) out.tr = String(tok.tr).trim();
        if (tok.kq && typeof tok.kq === 'object') out.kq = tok.kq;
        if (tok.ed) out.ed = String(tok.ed).trim();
        if (tok.src) out.src = String(tok.src).trim();
        if (tok.mv) out.mv = String(tok.mv).trim();
        if (tok.sv) out.sv = String(tok.sv).trim();
        if (tok.vn) out.vn = String(tok.vn).trim();
        return out;
    }

    async function ensureTaggedBibleLoaded(bibleId) {
        const catalogList = getTaggedBibleCatalog();
        const targetId = bibleId || getDefaultTaggedBibleId();
        const entry = catalogList.find(x => String(x.id).toUpperCase() === String(targetId).toUpperCase()) || catalogList[0];
        if (!entry) return { ok: false, error: 'No hay Biblias con Strong registradas.' };
        const key = entry.id;

        if (taggedBibleCache.has(key)) return { ok: true, store: taggedBibleCache.get(key) };
        if (taggedBibleLoading.has(key)) return await taggedBibleLoading.get(key);

        const promise = (async () => {
            try {
                const res = await loadRegistryResource(entry);
                if (!res.data) {
                    strongStore.error = res.error;
                    return { ok: false, error: res.error };
                }
                const raw = res.data;
                const meta = Object.assign({}, entry, raw.metadata || {});
                const bookCatalog = getBookCatalog();
                const bookById = new Map();
                bookCatalog.forEach((b, idx) => bookById.set(b.id, { entry: b, num: idx + 1 }));

                const isRtlStore = Boolean(
                    meta.r2l === true ||
                    String(meta.dir || '').toLowerCase() === 'rtl' ||
                    String(meta.lang || '').toLowerCase() === 'he' ||
                    String(meta.type || '').toLowerCase() === 'tagged_he'
                );
                const store = {
                    id: key,
                    meta,
                    shortTitle: meta.shortTitle || meta.name || key,
                    scope: String(meta.scope || (isRtlStore ? 'OT' : 'FULL')).toUpperCase(),
                    lang: String(meta.lang || (isRtlStore ? 'he' : '')),
                    dir: isRtlStore ? 'rtl' : 'ltr',
                    r2l: isRtlStore,
                    hasHebrewRef: Boolean(meta.hasHebrewRef),
                    hasStrong: false,
                    hasMorph: false,
                    isInterlinear: Boolean(meta.isInterlinear || isRtlStore || String(meta.type || '').toLowerCase().includes('interlinear')),
                    versesList: [],
                    verseByRef: new Map(),
                    byCodeIndex: new Map(),
                    byMorphIndex: new Map()
                };

                const pushVerse = (vObj) => {
                    store.versesList.push(vObj);
                    store.verseByRef.set(`${vObj.bookId}|${vObj.chapter}|${vObj.verse}`, vObj);
                    for (let j = 0; j < vObj.codes.length; j++) {
                        const c = vObj.codes[j];
                        let list = store.byCodeIndex.get(c);
                        if (!list) { list = []; store.byCodeIndex.set(c, list); }
                        list.push(vObj);
                    }
                    for (let j = 0; j < vObj.morphs.length; j++) {
                        const m = vObj.morphs[j];
                        let list = store.byMorphIndex.get(m);
                        if (!list) { list = []; store.byMorphIndex.set(m, list); }
                        list.push(vObj);
                    }
                };

                const rawVerses = Array.isArray(raw) ? raw : (raw.verses || null);
                if (rawVerses && !Array.isArray(rawVerses) && typeof rawVerses === 'object') {
                    // Formato tokenizado por clave "bookId|chapter|verse" (RV1960_SM e interlineales)
                    const keys = Object.keys(rawVerses);
                    for (let i = 0; i < keys.length; i++) {
                        const refKey = keys[i];
                        const val = rawVerses[refKey];
                        if (!val) continue;
                        const parts = refKey.split('|');
                        if (parts.length < 3) continue;
                        const bIdRaw = parts[0];
                        const chapter = parseInt(parts[1], 10) || 1;
                        const verse = parseInt(parts[2], 10) || 1;
                        const bInfo = bookById.get(bIdRaw) || null;
                        const catEntry = bInfo ? bInfo.entry : (window.ExegesisBibleStore && window.ExegesisBibleStore.resolveBookEntry(bIdRaw));
                        const bookId = catEntry ? catEntry.id : normSearch(bIdRaw);
                        const bookDisplay = catEntry ? catEntry.display : bIdRaw;
                        const bookNum = bInfo ? bInfo.num : 999;
                        const testament = catEntry ? catEntry.testament : (bookNum >= 40 ? 'NT' : 'AT');
                        const abbrev = catEntry ? catEntry.abbrev : '';

                        const rawTokens = Array.isArray(val.tokens) ? val.tokens : [];
                        const tokens = [];
                        const codes = [];
                        const seenC = new Set();
                        const morphs = [];
                        const seenM = new Set();

                        for (let t = 0; t < rawTokens.length; t++) {
                            const nt = normalizeTokenObject(rawTokens[t]);
                            if (!nt) continue;
                            tokens.push(nt);
                            if (nt.orig) store.isInterlinear = true;
                            for (let k = 0; k < nt.strongs.length; k++) {
                                store.hasStrong = true;
                                if (!seenC.has(nt.strongs[k])) { seenC.add(nt.strongs[k]); codes.push(nt.strongs[k]); }
                            }
                            for (let k = 0; k < nt.morphs.length; k++) {
                                store.hasMorph = true;
                                if (!seenM.has(nt.morphs[k])) { seenM.add(nt.morphs[k]); morphs.push(nt.morphs[k]); }
                            }
                        }

                        const cleanText = String(val.text || tokens.map(x => x.text || x.orig).filter(Boolean).join(' ')).replace(/\s+/g, ' ').trim();
                        const origText = tokens.map(x => x.orig).filter(Boolean).join(' ');
                        const heRef = val.heRef ? String(val.heRef).trim() : '';
                        pushVerse({
                            bookNum, bookId, bookDisplay, testament, abbrev, chapter, verse,
                            heRef,
                            isRtl: store.r2l,
                            cleanText,
                            normClean: normSearch(cleanText + (origText ? ' ' + origText : '') + (store.r2l ? ' ' + cleanText.replace(/[\u0591-\u05C7]/g, '') : '')),
                            tokens, codes, morphs
                        });
                    }
                    store.versesList.sort((a, b) => (a.bookNum - b.bookNum) || (a.chapter - b.chapter) || (a.verse - b.verse));
                } else if (Array.isArray(rawVerses)) {
                    // Formato RV1909 (array con llaves {H####} en text)
                    const tagRegex = /\{([HG]0*\d+)\}/gi;
                    for (let i = 0; i < rawVerses.length; i++) {
                        const v = rawVerses[i];
                        const bNum = parseInt(v.book, 10);
                        const catEntry = (bNum >= 1 && bNum <= bookCatalog.length)
                            ? bookCatalog[bNum - 1]
                            : (window.ExegesisBibleStore && window.ExegesisBibleStore.resolveBookEntry(v.book_name));
                        const bookId = catEntry ? catEntry.id : normSearch(v.book_name);
                        const bookDisplay = catEntry ? catEntry.display : (v.book_name || '');
                        const testament = catEntry ? catEntry.testament : (bNum >= 40 ? 'NT' : 'AT');
                        const abbrev = catEntry ? catEntry.abbrev : '';
                        const chapter = parseInt(v.chapter, 10) || 1;
                        const verse = parseInt(v.verse, 10) || 1;
                        const rawText = String(v.text || '');

                        const codes = [];
                        const seenC = new Set();
                        let m;
                        tagRegex.lastIndex = 0;
                        while ((m = tagRegex.exec(rawText)) !== null) {
                            const c = normalizeStrongCode(m[1]);
                            if (c && !seenC.has(c)) { seenC.add(c); codes.push(c); store.hasStrong = true; }
                        }
                        const cleanText = rawText.replace(/\{[HG]0*\d+\}/gi, '').replace(/\s+/g, ' ').trim();
                        const tokens = parseTaggedVerseSegments(rawText);
                        pushVerse({
                            bookNum: bNum || 999, bookId, bookDisplay, testament, abbrev, chapter, verse,
                            rawText, cleanText, normClean: normSearch(cleanText),
                            tokens, codes, morphs: []
                        });
                    }
                }

                taggedBibleCache.set(key, store);
                strongStore.loaded = true;
                strongStore.error = '';
                return { ok: true, store };
            } catch (err) {
                const msg = err && err.message ? err.message : `Error cargando ${key}.`;
                strongStore.error = msg;
                return { ok: false, error: msg };
            } finally {
                taggedBibleLoading.delete(key);
            }
        })();

        taggedBibleLoading.set(key, promise);
        return await promise;
    }

    async function ensureLexiconLoaded(lexId) {
        const catalogList = getLexiconCatalog();
        const targetId = lexId || getDefaultLexiconId();
        const entry = catalogList.find(x => String(x.id).toUpperCase() === String(targetId).toUpperCase()) || catalogList[0];
        if (!entry) return { ok: false, error: 'No hay diccionarios léxicos registrados.' };
        const key = entry.id;

        if (lexiconCache.has(key)) return { ok: true, store: lexiconCache.get(key) };
        if (lexiconLoading.has(key)) return await lexiconLoading.get(key);

        const promise = (async () => {
            try {
                const res = await loadRegistryResource(entry);
                if (!res.data) return { ok: false, error: res.error };
                const raw = res.data;
                const meta = Object.assign({}, entry, (raw && !Array.isArray(raw) && raw.metadata) ? raw.metadata : {});
                const entriesMap = new Map();
                const isMulti = Boolean(meta.isMultilexicon || meta.dictionaries || meta.type === 'strong_multilexicon');
                const isExtended = Boolean(meta.isExtendedStrong || meta.type === 'strong_extended_he' || meta.type === 'strong_extended_gr');
                const extEntriesMap = isExtended ? new Map() : null;
                const extBaseMap = isExtended ? new Map() : null;

                if (raw && !Array.isArray(raw) && raw.entries && typeof raw.entries === 'object' && !Array.isArray(raw.entries)) {
                    // Formato objeto por clave Strong ("H1": { l, t, d: {...} } o extendido TBESH "H0430G")
                    const keys = Object.keys(raw.entries);
                    for (let i = 0; i < keys.length; i++) {
                        const rawKey = keys[i];
                        const it = raw.entries[rawKey];
                        if (!it) continue;
                        if (isExtended) {
                            const extCode = normalizeExtendedStrongCode(rawKey);
                            const baseCode = normalizeStrongCode(rawKey);
                            if (!extCode || !baseCode) continue;
                            const rec = {
                                code: extCode,
                                baseCode,
                                lemma: decodeHtmlEntities(it.l || ''),
                                translit: decodeHtmlEntities(it.t || ''),
                                pron: '',
                                morph: String(it.m || '').trim(),
                                gloss: String(it.g || '').trim(),
                                uStrong: String(it.u || '').trim(),
                                relation: String(it.r || '').trim(),
                                entry: decodeHtmlEntities(String(it.d || '').trim()),
                                dicts: null
                            };
                            extEntriesMap.set(extCode, rec);
                            let grp = extBaseMap.get(baseCode);
                            if (!grp) { grp = []; extBaseMap.set(baseCode, grp); }
                            grp.push(rec);
                            if (!entriesMap.has(baseCode)) {
                                entriesMap.set(baseCode, rec);
                            }
                            continue;
                        }
                        const code = normalizeStrongCode(rawKey);
                        if (!code) continue;
                        if (typeof it === 'string') {
                            entriesMap.set(code, { code, lemma: '', translit: '', pron: '', entry: it, dicts: null });
                        } else if (it.d && typeof it.d === 'object') {
                            entriesMap.set(code, {
                                code,
                                lemma: decodeHtmlEntities(it.l || it.root_word || ''),
                                translit: decodeHtmlEntities(it.t || it.transliteration || ''),
                                pron: decodeHtmlEntities(it.p || it.pronunciation || ''),
                                entry: '',
                                dicts: it.d
                            });
                        } else {
                            entriesMap.set(code, {
                                code,
                                lemma: decodeHtmlEntities(it.l || it.root_word || ''),
                                translit: decodeHtmlEntities(it.t || it.transliteration || ''),
                                pron: decodeHtmlEntities(it.p || it.pronunciation || ''),
                                entry: decodeHtmlEntities(String(it.entry || it.d || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()),
                                dicts: null
                            });
                        }
                    }
                } else {
                    // Formato array (strongs_definitions_limpio)
                    const arr = Array.isArray(raw) ? raw : (Array.isArray(raw.entries) ? raw.entries : Object.values(raw || {}));
                    for (let i = 0; i < arr.length; i++) {
                        const it = arr[i];
                        if (!it) continue;
                        const code = normalizeStrongCode(it.number || it.strong || it.id);
                        if (!code) continue;
                        entriesMap.set(code, {
                            code,
                            lemma: decodeHtmlEntities(it.root_word || it.l || ''),
                            translit: decodeHtmlEntities(it.transliteration || it.t || ''),
                            pron: decodeHtmlEntities(it.pronunciation || it.p || ''),
                            entry: decodeHtmlEntities(String(it.entry || it.d || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()),
                            dicts: null
                        });
                    }
                }

                const store = {
                    id: key,
                    meta,
                    shortTitle: meta.shortTitle || meta.name || key,
                    isMultilexicon: isMulti,
                    isExtendedStrong: isExtended,
                    dictionaries: meta.dictionaries || null,
                    entriesMap,
                    extEntriesMap,
                    extBaseMap
                };
                lexiconCache.set(key, store);
                return { ok: true, store };
            } catch (err) {
                return { ok: false, error: err && err.message ? err.message : `Error cargando diccionario ${key}.` };
            } finally {
                lexiconLoading.delete(key);
            }
        })();

        lexiconLoading.set(key, promise);
        return await promise;
    }

    async function ensureMorphDictLoaded(dictId) {
        const catalogList = getMorphDictCatalog();
        if (!catalogList.length) return { ok: false, error: 'Sin diccionario morfológico.' };
        const targetId = dictId || getDefaultMorphDictId();
        const entry = catalogList.find(x => String(x.id).toUpperCase() === String(targetId).toUpperCase()) || catalogList[0];
        if (!entry) return { ok: false, error: 'Diccionario morfológico no encontrado.' };
        const key = entry.id;

        if (morphDictCache.has(key)) return { ok: true, store: morphDictCache.get(key) };
        if (morphDictLoading.has(key)) return await morphDictLoading.get(key);

        const promise = (async () => {
            try {
                const res = await loadRegistryResource(entry);
                if (!res.data) return { ok: false, error: res.error };
                const raw = res.data;
                const meta = Object.assign({}, entry, raw.metadata || {});
                const exactMap = new Map();
                const upperMap = new Map();
                const rawEntries = (raw && raw.entries && typeof raw.entries === 'object') ? raw.entries : {};
                Object.keys(rawEntries).forEach(k => {
                    const val = rawEntries[k];
                    if (!val) return;
                    const rec = (typeof val === 'string') ? { s: 'DICT', d: val } : { s: val.s || 'DICT', d: val.d || '' };
                    exactMap.set(k, rec);
                    const up = k.toUpperCase();
                    if (!upperMap.has(up)) upperMap.set(up, { key: k, rec });
                });
                const store = { id: key, meta, shortTitle: meta.shortTitle || key, exactMap, upperMap };
                morphDictCache.set(key, store);
                return { ok: true, store };
            } catch (err) {
                return { ok: false, error: err && err.message ? err.message : `Error cargando ${key}.` };
            } finally {
                morphDictLoading.delete(key);
            }
        })();

        morphDictLoading.set(key, promise);
        return await promise;
    }

    async function ensureStrongResources(taggedBibleId, lexId, morphDictId) {
        const tId = taggedBibleId || getDefaultTaggedBibleId();
        const lId = lexId || getDefaultLexiconId();
        const jobs = [
            ensureTaggedBibleLoaded(tId),
            ensureLexiconLoaded(lId),
            ensureMorphDictLoaded(morphDictId || getDefaultMorphDictId()).catch(() => ({ ok: false }))
        ];
        // Precargar TBESH (AT) y TBESG (NT) automáticamente en paralelo para Strongs extendidos
        const lexCat = getLexiconCatalog();
        const tUpper = String(tId).toUpperCase();
        const lUpper = String(lId).toUpperCase();
        const hasTbesh = lexCat.some(x => String(x.id).toUpperCase() === 'TBESH');
        if (hasTbesh && lUpper !== 'TBESH' && (tUpper === 'TAHOT_SM' || tUpper === 'WLC_SM' || tUpper === 'BHS_SM')) {
            jobs.push(ensureLexiconLoaded('TBESH').catch(() => ({ ok: false })));
        }
        const hasTbesg = lexCat.some(x => String(x.id).toUpperCase() === 'TBESG');
        if (hasTbesg && lUpper !== 'TBESG' && (tUpper === 'TAGNT_SM' || tUpper === 'TGNT_SM' || tUpper === 'INA27' || tUpper === 'IBY')) {
            jobs.push(ensureLexiconLoaded('TBESG').catch(() => ({ ok: false })));
        }
        const [bRes, lRes] = await Promise.all(jobs);
        return {
            ok: Boolean(bRes.ok),
            bibleStore: bRes.ok ? bRes.store : null,
            lexStore: lRes.ok ? lRes.store : null,
            error: (!bRes.ok ? bRes.error : (!lRes.ok ? lRes.error : ''))
        };
    }

    // Equivalencias frecuentes entre versiones bíblicas en español (LBLA / NBLA / NVI / NTV <-> TAGNT+ / TAHOT+ / RV1960+ / iNA27+)
    const BIBLE_ES_SYNONYM_GROUPS = [
        ['todo', 'toda', 'todos', 'todas', 'cada'],
        ['senor', 'jehova', 'yahveh', 'yahve', 'yave', 'adonai', 'eterno'],
        ['precepto', 'preceptos', 'mandamiento', 'mandamientos', 'ordenanza', 'ordenanzas', 'estatuto', 'estatutos'],
        ['recompensa', 'galardon', 'premio', 'paga', 'retribucion'],
        ['restaura', 'convierte', 'renueva', 'vivifica', 'vuelve'],
        ['alumbra', 'ilumina', 'aclara', 'esclarece'],
        ['pacto', 'testamento', 'alianza'],
        ['naciones', 'gentiles', 'pueblos'],
        ['amor', 'caridad', 'misericordia', 'bondad'],
        ['gracia', 'favor', 'bondad', 'inmerecida'],
        ['sencillo', 'simple', 'ingenuo', 'humilde'],
        ['juicios', 'decisiones', 'sentencias', 'decretos'],
        ['testimonio', 'decretos', 'instruccion'],
        ['pecado', 'pecados', 'error', 'errores', 'falta', 'faltas', 'transgresion', 'transgresiones', 'iniquidad', 'delito'],
        ['soberbia', 'arrogancia', 'orgullo', 'altivez', 'presuncion'],
        ['siervo', 'esclavo', 'servidor', 'ministro'],
        ['amonestado', 'advertido', 'instruido', 'exhortado'],
        ['integro', 'perfecto', 'irreprensible', 'cabal'],
        ['absuelto', 'absuelveme', 'inocente', 'limpio', 'librame', 'purifica'],
        ['roca', 'pena', 'penasco', 'fortaleza'],
        ['redentor', 'salvador', 'libertador'],
        ['expansion', 'firmamento', 'boveda'],
        ['esposo', 'novio'],
        ['alcoba', 'talamo', 'camara'],
        ['destilar', 'destila', 'destilan', 'gotea', 'gotas'],
        ['autoridades', 'principados', 'potestades', 'dominios', 'poderes', 'senorios'],
        ['primacia', 'preeminencia', 'primer'],
        ['creacion', 'criatura'],
        ['creadas', 'creado', 'creados', 'creada', 'creo'],
        ['libro', 'librar', 'rescato', 'rescatar'],
        ['traslado', 'trasladar', 'transfirio', 'transferir'],
        ['permanecen', 'permanecer', 'subsisten', 'subsiste', 'consisten'],
        ['habitara', 'habitar', 'morara', 'morar', 'residir'],
        ['agrado', 'complacio', 'agradado'],
        ['reconciliar', 'reconciliado', 'reconcilio'],
        ['tinieblas', 'oscuridad'],
        ['cristo', 'ungido', 'mesias'],
        ['santo', 'santos', 'santa', 'santas', 'consagrados'],
        ['fieles', 'leales', 'confianza'],
        ['gozo', 'alegria', 'regocijo'],
        ['paciencia', 'perseverancia', 'constancia', 'aguante'],
        ['tribulaciones', 'aflicciones', 'angustias', 'sufrimientos'],
        ['bienaventurado', 'dichoso', 'feliz'],
        ['varon', 'hombre'],
        ['malos', 'impios', 'malvados', 'perversos'],
        ['escarnecedores', 'burladores', 'cinicos'],
        ['escondido', 'esconder', 'escondi', 'encubri', 'encubrir', 'encubierto', 'ocultado', 'ocultar', 'oculte', 'oculto', 'cubrir', 'cubierto'],
        ['proclamado', 'proclamar', 'proclame', 'publicado', 'publicar', 'publique', 'anunciado', 'anunciar', 'dicho', 'decir', 'hablado'],
        ['fidelidad', 'verdad', 'lealtad', 'firmeza'],
        ['compasion', 'misericordia', 'piedad', 'clemencia'],
        ['congregacion', 'asamblea', 'reunion', 'multitud'],
        ['retengas', 'retener', 'detengas', 'detener', 'impedir'],
        ['guarden', 'guardar', 'protejan', 'proteger', 'preservar', 'conservar']
    ];

    const BIBLE_ES_STRONG_HINTS = {
        // Cuantificadores y cópula verbal (claves para TAGNT+ / TAHOT+)
        todo: { AT: ['H3605'], NT: ['G3956', 'G537', 'G3650'] },
        toda: { AT: ['H3605'], NT: ['G3956', 'G537', 'G3650'] },
        todos: { AT: ['H3605'], NT: ['G3956', 'G537', 'G3650'] },
        todas: { AT: ['H3605'], NT: ['G3956', 'G537', 'G3650'] },
        cada: { AT: ['H3605'], NT: ['G3956', 'G1538'] },
        es: { AT: ['H1961', 'H3426'], NT: ['G1510'] },
        son: { AT: ['H1961', 'H3426'], NT: ['G1510'] },
        soy: { AT: ['H1961'], NT: ['G1510'] },
        eres: { AT: ['H1961'], NT: ['G1510'] },
        somos: { AT: ['H1961'], NT: ['G1510'] },
        sois: { AT: ['H1961'], NT: ['G1510'] },
        era: { AT: ['H1961'], NT: ['G1510'] },
        eran: { AT: ['H1961'], NT: ['G1510'] },
        sera: { AT: ['H1961'], NT: ['G1510'] },
        seran: { AT: ['H1961'], NT: ['G1510'] },
        ser: { AT: ['H1961'], NT: ['G1510', 'G1096'] },
        sea: { AT: ['H1961'], NT: ['G1510', 'G1096', 'G1535'] },
        sean: { AT: ['H1961'], NT: ['G1510', 'G1096', 'G1535'] },
        // Conectores y preposiciones con glosas literales divergentes en TAGNT+
        y: { AT: ['H9001'], NT: ['G2532', 'G1161', 'G5037'] },
        e: { AT: ['H9001'], NT: ['G2532'] },
        o: { AT: ['H176'], NT: ['G2228', 'G1535'] },
        u: { AT: ['H176'], NT: ['G2228', 'G1535'] },
        en: { AT: ['H9003', 'H7130'], NT: ['G1722', 'G1519', 'G1909'] },
        a: { AT: ['H413', 'H9005'], NT: ['G1519', 'G4314'] },
        con: { AT: ['H5973', 'H854'], NT: ['G3326', 'G4862'] },
        por: { AT: ['H5921', 'H4480'], NT: ['G1223', 'G5259', 'G5228', 'G1722', 'G2596'] },
        para: { AT: ['H4616', 'H9005'], NT: ['G1519', 'G2443', 'G4314', 'G5228'] },
        porque: { AT: ['H3588'], NT: ['G3754', 'G1063', 'G1360'] },
        pero: { AT: ['H3588', 'H389'], NT: ['G235', 'G1161', 'G4133'] },
        sino: { AT: ['H3588'], NT: ['G235'] },
        no: { AT: ['H3808', 'H408', 'H369'], NT: ['G3756', 'G3361'] },
        ni: { AT: ['H3808'], NT: ['G3761', 'G3777', 'G3366', 'G3383'] },
        antes: { AT: ['H6440', 'H2962'], NT: ['G4253'] },
        entre: { AT: ['H996', 'H7130'], NT: ['G1722', 'G1537', 'G3319'] },
        tambien: { AT: ['H1571', 'H637'], NT: ['G2532'] },
        quien: { AT: ['H834', 'H4310'], NT: ['G3739', 'G5101', 'G3748'] },
        cual: { AT: ['H834'], NT: ['G3739', 'G3748'] },
        // Vocabulario teológico y estructural frecuente
        senor: { AT: ['H3068', 'H3069', 'H136', 'H113'], NT: ['G2962'] },
        jehova: { AT: ['H3068', 'H3069'], NT: ['G2962'] },
        yahveh: { AT: ['H3068', 'H3069'], NT: ['G2962'] },
        dios: { AT: ['H430', 'H410', 'H433'], NT: ['G2316'] },
        padre: { AT: ['H1'], NT: ['G3962'] },
        hijo: { AT: ['H1121'], NT: ['G5207'] },
        hijos: { AT: ['H1121'], NT: ['G5207', 'G5043'] },
        cristo: { AT: ['H4899'], NT: ['G5547'] },
        ungido: { AT: ['H4899'], NT: ['G5547'] },
        espiritu: { AT: ['H7307'], NT: ['G4151'] },
        ley: { AT: ['H8451'], NT: ['G3551'] },
        principio: { AT: ['H7225'], NT: ['G746'] },
        primogenito: { AT: ['H1060'], NT: ['G4416'] },
        primacia: { AT: [], NT: ['G4409'] },
        preeminencia: { AT: [], NT: ['G4409'] },
        cielos: { AT: ['H8064'], NT: ['G3772'] },
        cielo: { AT: ['H8064'], NT: ['G3772'] },
        tierra: { AT: ['H776', 'H127'], NT: ['G1093'] },
        alma: { AT: ['H5315'], NT: ['G5590'] },
        corazon: { AT: ['H3820', 'H3824'], NT: ['G2588'] },
        luz: { AT: ['H216'], NT: ['G5457'] },
        tinieblas: { AT: ['H2822'], NT: ['G4655', 'G4653'] },
        paz: { AT: ['H7965'], NT: ['G1515'] },
        pacto: { AT: ['H1285'], NT: ['G1242'] },
        misericordia: { AT: ['H2617', 'H7356'], NT: ['G1656'] },
        gracia: { AT: ['H2580', 'H2617'], NT: ['G5485'] },
        justicia: { AT: ['H6664', 'H6666'], NT: ['G1343'] },
        verdad: { AT: ['H571'], NT: ['G225'] },
        camino: { AT: ['H1870', 'H734'], NT: ['G3598'] },
        palabra: { AT: ['H1697', 'H565'], NT: ['G3056', 'G4487'] },
        nombre: { AT: ['H8034'], NT: ['G3686'] },
        gloria: { AT: ['H3519'], NT: ['G1391'] },
        reino: { AT: ['H4467', 'H4438'], NT: ['G932'] },
        redencion: { AT: ['H6304', 'H1353'], NT: ['G629', 'G3085'] },
        perdon: { AT: ['H5547'], NT: ['G859'] },
        imagen: { AT: ['H6754'], NT: ['G1504'] },
        cabeza: { AT: ['H7218'], NT: ['G2776'] },
        cuerpo: { AT: ['H1472'], NT: ['G4983'] },
        iglesia: { AT: ['H6951'], NT: ['G1577'] },
        sangre: { AT: ['H1818'], NT: ['G129'] },
        cruz: { AT: [], NT: ['G4716'] },
        plenitud: { AT: ['H4393'], NT: ['G4138'] },
        muertos: { AT: ['H4191'], NT: ['G3498'] },
        muerto: { AT: ['H4191'], NT: ['G3498'] },
        santo: { AT: ['H6918', 'H6944'], NT: ['G40'] },
        santos: { AT: ['H6918', 'H6944'], NT: ['G40'] },
        santa: { AT: ['H6918', 'H6944'], NT: ['G40'] },
        santas: { AT: ['H6918', 'H6944'], NT: ['G40'] },
        temor: { AT: ['H3374', 'H3372'], NT: ['G5401'] },
        precepto: { AT: ['H6490'], NT: ['G1785'] },
        preceptos: { AT: ['H6490'], NT: ['G1785'] },
        mandamiento: { AT: ['H4687'], NT: ['G1785'] },
        mandamientos: { AT: ['H4687'], NT: ['G1785'] },
        testimonio: { AT: ['H5715'], NT: ['G3142'] },
        juicios: { AT: ['H4941'], NT: ['G2917'] },
        pecado: { AT: ['H2403', 'H2398', 'H5771', 'H6588'], NT: ['G266'] },
        pecados: { AT: ['H2403', 'H2398', 'H5771', 'H6588'], NT: ['G266'] },
        permanecen: { AT: ['H5975'], NT: ['G4921', 'G3306'] },
        reconciliar: { AT: [], NT: ['G604', 'G2644'] },
        libro: { AT: ['H5337'], NT: ['G4506', 'G1807'] },
        traslado: { AT: [], NT: ['G3179'] }
    };

    // Palabras funcionales o meta-palabras de diccionario que NO deben disparar falsos aciertos en prosa léxica
    const ES_STOPWORDS_MATCH = new Set([
        'el', 'la', 'los', 'las', 'lo', 'un', 'una', 'unos', 'unas',
        'de', 'del', 'al', 'a', 'en', 'y', 'e', 'o', 'u', 'ni', 'que',
        'es', 'son', 'era', 'fue', 'ser', 'sea', 'sean', 'sido', 'por', 'para',
        'con', 'sin', 'su', 'sus', 'mi', 'tu', 'se', 'le', 'les', 'me', 'te', 'nos',
        'como', 'mas', 'pero', 'sino', 'si', 'ya', 'muy', 'tan', 'asi', 'bien',
        'cosa', 'cosas', 'algo', 'alguien', 'parte', 'modo', 'forma', 'sentido',
        'verbo', 'sustantivo', 'adjetivo', 'raiz', 'griego', 'hebreo', 'usado', 'hacer', 'tener', 'estar', 'dar', 'ir'
    ]);

    // Reglas diacríticas estrictas (ej. «Él» pronombre ≠ «el» artículo; «sí» ≠ «si»; «más» ≠ «mas»)
    const ES_DIACRITIC_RULES = {
        'él':  { preferStrongs: ['G846', 'H1931', 'G1565'], rejectStrongs: ['G3588', 'H9009'], rawMatch: 'él' },
        'el':  { preferStrongs: ['G3588', 'H9009'], rejectStrongs: ['G846', 'H1931'], rawMatch: 'el' },
        'sí':  { preferStrongs: ['G1438', 'G846', 'G3483'], rejectStrongs: ['G1487', 'G1437', 'H518'], rawMatch: 'sí' },
        'si':  { preferStrongs: ['G1487', 'G1437', 'G1535', 'H518'], rejectStrongs: ['G1438', 'G846', 'G3483'], rawMatch: 'si' },
        'más': { preferStrongs: ['G3123', 'G4119', 'G4053', 'H3254', 'H5750'], rejectStrongs: ['G235', 'G1161'], rawMatch: 'más' },
        'mas': { preferStrongs: ['G235', 'G1161'], rejectStrongs: ['G3123', 'G4119'], rawMatch: 'mas' },
        'mí':  { preferStrongs: ['G1473', 'G1698', 'G1700', 'H589', 'H595'], rejectStrongs: [], rawMatch: 'mí' },
        'tú':  { preferStrongs: ['G4771', 'H859'], rejectStrongs: [], rawMatch: 'tú' },
        'sé':  { preferStrongs: ['G1492', 'G1097', 'H3045'], rejectStrongs: ['G1438'], rawMatch: 'sé' },
        'dé':  { preferStrongs: ['G1325', 'H5414'], rejectStrongs: ['G1537', 'G575'], rawMatch: 'dé' }
    };

    function detectSpanishIdiomHints(words, wordIdx, isAT) {
        if (!Array.isArray(words) || typeof wordIdx !== 'number' || wordIdx < 0 || wordIdx >= words.length) {
            return null;
        }
        const at = (offset) => {
            const i = wordIdx + offset;
            if (i < 0 || i >= words.length) return '';
            return normSearch(cleanTokenWord(words[i]));
        };
        const cur = at(0);
        const p1 = at(-1), p2 = at(-2);
        const n1 = at(1), n2 = at(2);

        // «por medio de» -> G1223 διά (NT) / H3027 (AT)
        if ((cur === 'medio' && p1 === 'por') || (cur === 'por' && n1 === 'medio' && n2 === 'de')) {
            return { strongs: isAT ? ['H3027', 'H5921'] : ['G1223'], strict: true, label: 'por medio de' };
        }
        // «en medio de» -> G3319 μέσος / H8432 תָּוֶךְ
        if (cur === 'medio' && p1 === 'en') {
            return { strongs: isAT ? ['H8432', 'H7130'] : ['G3319'], strict: true, label: 'en medio de' };
        }
        // «a fin de que» / «con el fin de» -> G2443 ἵνα / G3704 ὅπως
        if ((cur === 'fin' && (p1 === 'a' || p1 === 'el') && n1 === 'de') || (cur === 'a' && n1 === 'fin' && n2 === 'de')) {
            return { strongs: isAT ? ['H4616', 'H5668'] : ['G2443', 'G3704', 'G1519'], strict: true, label: 'a fin de que' };
        }
        // «de entre» -> G1537 ἐκ
        if ((cur === 'entre' && p1 === 'de') || (cur === 'de' && n1 === 'entre')) {
            return { strongs: isAT ? ['H4480'] : ['G1537'], strict: false, label: 'de entre' };
        }
        // «ya sean» / «ya sea» -> G1535 εἴτε
        if ((cur === 'sean' || cur === 'sea') && p1 === 'ya') {
            return { strongs: isAT ? ['H518'] : ['G1535'], strict: true, label: 'ya sean' };
        }
        if (cur === 'ya' && (n1 === 'sean' || n1 === 'sea')) {
            return { strongs: isAT ? ['H518'] : ['G1535'], strict: true, label: 'ya sean' };
        }
        // «sin embargo» / «no obstante» -> G235 ἀλλά / G1161 δέ / G3570 νυνί / G4133 πλήν
        if ((cur === 'embargo' && p1 === 'sin') || (cur === 'sin' && n1 === 'embargo') || (cur === 'obstante' && p1 === 'no')) {
            return { strongs: isAT ? ['H389', 'H7535', 'H199'] : ['G235', 'G1161', 'G3570', 'G4133'], strict: true, label: 'sin embargo' };
        }
        // «por tanto» / «por lo tanto» / «así que» -> G3767 οὖν / G1352 διό / G5620 ὥστε
        if ((cur === 'tanto' && (p1 === 'por' || (p2 === 'por' && p1 === 'lo'))) || (cur === 'asi' && n1 === 'que')) {
            return { strongs: isAT ? ['H3651'] : ['G3767', 'G1352', 'G5620', 'G686'], strict: false, label: 'por tanto' };
        }
        // «para siempre» -> G165 αἰών / H5769 עוֹלָם
        if (cur === 'siempre' && p1 === 'para') {
            return { strongs: isAT ? ['H5769', 'H5703', 'H5331'] : ['G165', 'G166'], strict: false, label: 'para siempre' };
        }
        // «por causa de» / «a causa de» -> G1223 διά / G5484 / G1752
        if (cur === 'causa' && (p1 === 'por' || p1 === 'a') && n1 === 'de') {
            return { strongs: isAT ? ['H4616', 'H5668'] : ['G1223', 'G5484', 'G1752'], strict: true, label: 'por causa de' };
        }
        // «acerca de» -> G4012 περί / G5228 ὑπέρ
        if (cur === 'acerca' && n1 === 'de') {
            return { strongs: isAT ? ['H5921', 'H413'] : ['G4012', 'G5228'], strict: true, label: 'acerca de' };
        }
        // «delante de» -> G1799 ἐνώπιον / H6440 פָּנִים
        if (cur === 'delante' && n1 === 'de') {
            return { strongs: isAT ? ['H6440'] : ['G1799', 'G1715', 'G2714'], strict: false, label: 'delante de' };
        }
        // «he aquí» -> G2400 ἰδού / H2009 הִנֵּה
        if ((cur === 'he' && n1 === 'aqui') || (cur === 'aqui' && p1 === 'he')) {
            return { strongs: isAT ? ['H2009', 'H2005'] : ['G2400', 'G2396', 'G3708'], strict: true, label: 'he aquí' };
        }
        return null;
    }

    function getSpanishEquivalents(normW) {
        const w = normSearch(normW);
        if (!w || w.length < 2) return [];
        const out = new Set([w]);
        for (let i = 0; i < BIBLE_ES_SYNONYM_GROUPS.length; i++) {
            const grp = BIBLE_ES_SYNONYM_GROUPS[i];
            if (grp.includes(w)) {
                grp.forEach(item => out.add(item));
            }
        }
        return Array.from(out);
    }

    function getStrongMeta(code, lexId) {
        const normCode = normalizeStrongCode(code);
        if (!normCode) return { code: '', lemma: '', translit: '', pron: '', gloss: '' };
        const { entry: def } = getLexiconEntryWithFallback(lexId || getDefaultLexiconId(), normCode);
        if (!def) return { code: normCode, lemma: '', translit: '', pron: '', gloss: '' };
        let rawBody = '';
        if (def.dicts && typeof def.dicts === 'object') {
            rawBody = String(def.dicts.strong || def.dicts.chavez || def.dicts.tuggy || def.dicts.vine || def.dicts.swanson || '');
        } else {
            rawBody = String(def.entry || '');
        }
        return {
            code: normCode,
            lemma: def.lemma || '',
            translit: def.translit || '',
            pron: def.pron || '',
            gloss: rawBody
        };
    }

    function scoreSpanishWordAgainstStrongLexicon(tokStrongs, wNorm, eqWords, stem) {
        if (!Array.isArray(tokStrongs) || !tokStrongs.length) return null;
        if (!wNorm || wNorm.length < 4 || ES_STOPWORDS_MATCH.has(wNorm)) return null;
        const cleanEq = (eqWords || []).filter(w => w && w.length >= 4 && !ES_STOPWORDS_MATCH.has(w));
        const flexW = computeSpanishFlexRoot(wNorm);

        let best = null;
        for (let i = 0; i < tokStrongs.length; i++) {
            const meta = getStrongMeta(tokStrongs[i]);
            if (!meta.gloss) continue;

            // La parte tras ":-" en Strong en español lista las traducciones bíblicas directas (máxima precisión)
            const dashIdx = meta.gloss.indexOf(':-');
            const transPart = dashIdx >= 0 ? normSearch(meta.gloss.slice(dashIdx + 2, dashIdx + 260)) : '';
            const transWords = transPart ? transPart.split(/[^a-z0-9]+/).filter(w => w.length >= 3) : [];
            const headPart = normSearch(meta.gloss.slice(0, dashIdx >= 0 ? Math.min(dashIdx, 220) : 240));
            const headWords = headPart.split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !ES_STOPWORDS_MATCH.has(w));

            if (transWords.includes(wNorm)) {
                return { baseScore: 82, kind: 'lexicon_gloss' };
            }
            if (flexW.length >= 3 && transWords.some(tw => tw.length >= 4 && computeSpanishFlexRoot(tw) === flexW)) {
                if (!best || best.baseScore < 76) best = { baseScore: 76, kind: 'lexicon_flex_gloss' };
            } else if (cleanEq.length && transWords.some(tw => cleanEq.includes(tw))) {
                if (!best || best.baseScore < 72) best = { baseScore: 72, kind: 'lexicon_syn_gloss' };
            } else if (headWords.includes(wNorm)) {
                if (!best || best.baseScore < 64) best = { baseScore: 64, kind: 'lexicon_def' };
            } else if (stem.length >= 4 && transWords.some(tw => tw.length >= 4 && (tw.startsWith(stem) || wNorm.startsWith(computeSpanishStem(tw))))) {
                if (!best || best.baseScore < 58) best = { baseScore: 58, kind: 'lexicon_stem' };
            } else if (cleanEq.length && headWords.some(hw => cleanEq.includes(hw))) {
                if (!best || best.baseScore < 50) best = { baseScore: 50, kind: 'lexicon_syn_def' };
            }
        }
        return best;
    }

    const HEB_CORE_PRIMARY_GLOSS = {
        H853: '(obj. dir.)',
        H854: 'con',
        H3068: 'YHWH / Señor',
        H3069: 'YHWH / Señor',
        H430: 'Dios',
        H410: 'Dios',
        H433: 'Dios',
        H859: 'tú',
        H595: 'yo',
        H589: 'yo',
        H587: 'nosotros',
        H1931: 'él / ella',
        H1992: 'ellos',
        H3808: 'no',
        H408: 'no',
        H369: 'no hay',
        H3588: 'porque / que',
        H834: 'que / cual',
        H413: 'a / hacia',
        H5921: 'sobre',
        H4480: 'de / desde',
        H5973: 'con',
        H3605: 'todo',
        H2009: 'he aquí',
        H2005: 'he aquí',
        H6381: 'maravillas / extraordinario',
        H559: 'decir',
        H6213: 'hacer',
        H1961: 'ser / acontecer',
        H935: 'venir / entrar',
        H5414: 'dar / poner',
        H1696: 'hablar',
        H1697: 'palabra',
        H6240: 'diez (-ce)',
        H3966: 'muy / mucho'
    };

    function cleanChavezGlossPhrase(cand) {
        let s = String(cand || '')
            .replace(/\([^)]*\)/g, '')
            .replace(/\[[^\]]*\]/g, '')
            .replace(/\s+\d\)\s+.*$/, '');
        s = s.split(/[.;:—]/)[0].trim().replace(/^[ "'«»]+|[ "'«»]+$/g, '');
        if (!s || s.includes('=') || /^(?:Ver|Part[ií]cula|El nombre|Forma que|En\s+[1-3]?[A-Z]|Lit\.|Sust|Adj|Adv|Prep|Conj|Pron|Nombre|Verbo)\b/i.test(s)) {
            return '';
        }
        const parts = s.split(',').map(p => p.trim()).filter(Boolean);
        let short = parts.slice(0, 2).join(', ');
        if (short.length > 28 && parts.length) short = parts[0];
        return short.slice(0, 30).trim();
    }

    function extractPrimaryGlossFromChavez(chRaw) {
        if (!chRaw) return '';
        const txt = String(chRaw).trim();
        if (/\bVer\s+[\u0590-\u05ff]/.test(txt.slice(0, 80))) return '';
        const lines = txt.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        if (!lines.length) return '';

        const l0 = lines[0].replace(/^\([IVX]+\)\s*/, '').trim();
        if (!/\b(?:QAL|NIFAL|PIEL|HIFIL|HOFAL|PUAL|HITPAEL)\s*:/.test(l0)) {
            const afterHeb = l0.replace(/^[\u0590-\u05ff\s\-]+/, '').trim();
            if (afterHeb) {
                const mQ = afterHeb.match(/^(?:Prep\.|Adv\.|Conj\.)\s*"([^"]+)"/i);
                if (mQ && mQ[1]) return mQ[1].trim().slice(0, 28);
                const c0 = cleanChavezGlossPhrase(afterHeb);
                if (c0 && c0.length >= 2) return c0;
            }
        }

        const mStem = txt.match(/(?:QAL|NIFAL|PIEL|HIFIL|HITPAEL)\s*:\s*\r?\n\s*([^\r\n]+)/);
        if (mStem && mStem[1]) {
            const cStem = cleanChavezGlossPhrase(mStem[1].replace(/^1\)\s*/, '').trim());
            if (cStem) return cStem;
        }

        for (let i = 0; i < lines.length; i++) {
            const m1 = lines[i].match(/^1\)\s*(.+)$/);
            if (m1) {
                let body = m1[1].trim();
                if (/^(?:Sust|Adj|Adv|Prep|Conj)\.?\s*:?$/i.test(body) && i + 1 < lines.length) {
                    body = lines[i + 1];
                }
                const c1 = cleanChavezGlossPhrase(body);
                if (c1) return c1;
                break;
            }
        }
        return '';
    }

    function extractPrimaryGlossFromStrong(stRaw) {
        if (!stRaw) return '';
        const raw = String(stRaw).replace(/\s+/g, ' ').trim();
        const dashIdx = raw.indexOf(':-');
        if (dashIdx >= 0) {
            const afterDash = raw.slice(dashIdx + 2).trim();
            const mProp = afterDash.match(/^([A-ZÁÉÍÓÚÑ][a-záéíóúñ\-]{2,22})\.$/);
            if (mProp) return mProp[1];
        }

        const pre = (dashIdx >= 0 ? raw.slice(0, dashIdx) : raw).trim();
        const clauses = pre.split(';').map(c => c.trim()).filter(Boolean);
        const skipRe = /^(?:o\s+|de\s+|por\s+H?\d|por\s+contracci[oó]n|ra[ií]z\s+primaria|forma\s+|plural\s+|dual\s+de|femenino\s+|masculino\s+|contracci[oó]n\s+|lo\s+mismo|abreviaci[oó]n|aparentemente|comparar|comp[aá]rese|posiblemente|palabra\s+primaria|numeral\s+primario|part[ií]cula\s+primari|pronombre\s+(?:primari|masculino|femenino|personal)|preposici[oó]n\s+primari|conjunci[oó]n\s+primari|denominativo|inflexi[oó]n|participio\s+de|como\s+de\s+la\s+ra[ií]z|variaci[oó]n|ortograf[ií]a)/i;

        for (let i = 0; i < clauses.length; i++) {
            const noPar = clauses[i].replace(/\([^)]*\)/g, '').trim();
            if (!noPar || skipRe.test(noPar)) continue;
            let c2 = noPar.replace(/^(?:(?:propiamente|literalmente|figurativamente|moralmente|espec[ií]ficamente|generalmente|por\s+impl\.?|por\s+implicaci[oó]n|i\.e\.?|tal\s+vez|quiz[aá]s?|en\s+sentido\s+\w+|pero\s+usado|usado)\s*[,;:]?\s*)+/i, '').trim();
            const ieMatch = c2.match(/\bi\.e\.?\s+(.+)$/i);
            if (ieMatch && ieMatch[1] && ieMatch[1].trim().length >= 3) {
                c2 = ieMatch[1].trim();
            }
            c2 = c2.replace(/[HG]\d+/g, '').split(/[.:]/)[0].trim();
            const parts = c2.split(',').map(p => p.trim()).filter(p => p.length > 1);
            if (parts.length) {
                let pick = parts.slice(0, 2).join(', ');
                if (pick.length > 28) pick = parts[0];
                return pick.slice(0, 30).trim();
            }
        }
        return '';
    }

    function extractShortSpanishGlossFromLexicon(strongCode, lexId) {
        const normCode = normalizeStrongCode(strongCode);
        if (!normCode) return '';
        if (HEB_CORE_PRIMARY_GLOSS[normCode]) return HEB_CORE_PRIMARY_GLOSS[normCode];
        const { entry: def } = getLexiconEntryWithFallback(lexId || getDefaultLexiconId(), normCode);
        if (!def) return '';

        if (def.dicts && typeof def.dicts === 'object') {
            if (def.dicts.chavez) {
                const fromChavez = extractPrimaryGlossFromChavez(def.dicts.chavez);
                if (fromChavez) return fromChavez;
            }
            if (def.dicts.strong) {
                const fromStrong = extractPrimaryGlossFromStrong(def.dicts.strong);
                if (fromStrong) return fromStrong;
            }
        } else if (def.entry) {
            const fromEntry = extractPrimaryGlossFromStrong(def.entry);
            if (fromEntry) return fromEntry;
        }
        return '';
    }

    const HEB_FIXED_EXACT_GLOSS = {
        H853: '(obj. dir.)',
        H3068: 'YHWH / Señor',
        H3069: 'YHWH / Señor',
        H3808: 'no',
        H408: 'no'
    };

    function inferPrepositionSuffixGloss(hebText, morphCode) {
        const m = String(morphCode || '').trim();
        if (!m) return '';
        const cons = String(hebText || '').replace(/[\u0591-\u05C7\s]/g, '');
        if (!cons) return '';

        // Casos especiales sin número Strong estándar en TAHOT (55 ocurrencias exactas)
        if (m === 'AR/R' && cons === 'כל') return 'en cuanto a';
        if (m === 'HTi') return '¿…?';
        if (m === 'HTi/Rd/Sp1bp') return '¿de los nuestros?';
        if (m === 'HTr/R/Sp1bs') return 'mío / mía';
        if (m === 'HR/Tr/R') return 'por causa de';
        if (m === 'HR/Tr/Rd/Sp1bs') return 'por mi causa';
        if (m === 'HR/Tr/R/Sp1bp') return 'de los nuestros';

        // Preposición inseparable (+ conjunción opcional) + sufijo pronominal (Sp) o pronombre (Pp)
        const prMatch = m.match(/^[HA](C\/)?Rd?\/(?:Sp|Pp)([123][mfb][sp])$/);
        if (!prMatch) return '';
        const hasConj = Boolean(prMatch[1]);
        const core = (hasConj && cons[0] === 'ו') ? cons.slice(1) : cons;
        const prepMap = { 'ל': 'a', 'ב': 'en', 'כ': 'como', 'מ': 'de' };
        const prepEs = prepMap[core[0]];
        if (!prepEs) return '';
        const pronMap = {
            '1bs': 'mí', '1ms': 'mí', '1fs': 'mí',
            '2ms': 'ti', '2fs': 'ti',
            '3ms': 'él', '3fs': 'ella',
            '1bp': 'nosotros', '1mp': 'nosotros', '1fp': 'nosotras',
            '2mp': 'vosotros', '2fp': 'vosotras',
            '3mp': 'ellos', '3fp': 'ellas'
        };
        const pronEs = pronMap[prMatch[2]] || '';
        if (!pronEs) return '';
        return `${hasConj ? 'y ' : ''}${prepEs} ${pronEs}`;
    }

    function cleanRvAlignedGloss(rawTxt) {
        return String(rawTxt || '')
            .replace(/[«»*¶]/g, ' ')
            .replace(/\s+/g, ' ')
            .replace(/^[,.;:!?'"“”‘’\-–—\s]+|[,.;:!?'"“”‘’\-–—\s]+$/g, '')
            .trim();
    }

    function buildHebrewVerseSpanishGlosses(vObj, rvVerseObj, lexId) {
        if (!vObj || !Array.isArray(vObj.tokens)) return [];
        const queueMap = new Map();
        const allMap = new Map();
        if (rvVerseObj && Array.isArray(rvVerseObj.tokens)) {
            rvVerseObj.tokens.forEach(rt => {
                const ss = Array.isArray(rt.strongs) ? rt.strongs.filter(Boolean) : [];
                if (!ss.length) return;
                const txt = cleanRvAlignedGloss(rt.text);
                if (!txt) return;
                ss.forEach((sc, idxS) => {
                    if (idxS > 0 && ss.length > 1) return;
                    if (!queueMap.has(sc)) queueMap.set(sc, []);
                    if (!allMap.has(sc)) allMap.set(sc, []);
                    queueMap.get(sc).push(txt);
                    allMap.get(sc).push(txt);
                });
            });
        }
        return vObj.tokens.map(tok => {
            const codes = Array.isArray(tok.strongs) ? tok.strongs : [];
            // Priorizar glosa exacta inambigua para marcador de objeto directo, tetragramatón y negación
            for (let i = 0; i < codes.length; i++) {
                if (HEB_FIXED_EXACT_GLOSS[codes[i]]) {
                    const q = queueMap.get(codes[i]);
                    if (q && q.length) q.shift();
                    return HEB_FIXED_EXACT_GLOSS[codes[i]];
                }
            }
            for (let i = 0; i < codes.length; i++) {
                const q = queueMap.get(codes[i]);
                if (q && q.length) return q.shift();
            }
            for (let i = 0; i < codes.length; i++) {
                const a = allMap.get(codes[i]);
                if (a && a.length) return a[0];
            }
            for (let i = 0; i < codes.length; i++) {
                const lg = extractShortSpanishGlossFromLexicon(codes[i], lexId);
                if (lg) return lg;
            }
            if (!codes.length && Array.isArray(tok.morphs) && tok.morphs.length) {
                const pg = inferPrepositionSuffixGloss(tok.text, tok.morphs[0]);
                if (pg) return pg;
            }
            return '';
        });
    }

    function computeSpanishFlexRoot(wNorm) {
        if (!wNorm || wNorm.length < 4) return wNorm;
        // Normalizar género y número regular en español (ej. todo/toda/todos/todas -> tod; santo/santas -> sant)
        const gn = wNorm.replace(/(os|as|es|o|a|s)$/i, '');
        if (gn.length >= 3) return gn;
        return wNorm;
    }

    function computeSpanishStem(wNorm) {
        if (!wNorm || wNorm.length < 4) return wNorm;
        const stripped = wNorm.replace(/(ando|iendo|ados|idos|adas|idas|ado|ido|ada|ida|aron|ieron|aban|ian|amos|emos|imos|aran|eran|iran)$/i, '');
        if (stripped.length >= 3) return stripped;
        return computeSpanishFlexRoot(wNorm);
    }

    function splitGlossParts(rawText, extraEs) {
        const combined = (String(rawText || '') + (extraEs ? ' ' + String(extraEs) : '')).trim();
        // Separar palabras principales (fuera de paréntesis) de palabras implícitas entre paréntesis, ej. "todas (cosas)"
        const mainRaw = combined.replace(/\([^)]*\)/g, ' ');
        const parenMatches = combined.match(/\(([^)]+)\)/g) || [];
        const parenRaw = parenMatches.map(m => m.slice(1, -1)).join(' ');

        const toRawTokens = (s) => String(s || '').toLowerCase().split(/[^a-záéíóúüñ0-9\u0370-\u03ff\u0590-\u05ff]+/i).filter(Boolean);
        const toNormTokens = (s) => normSearch(s).split(/[^a-z0-9\u0370-\u03ff\u0590-\u05ff]+/i).filter(Boolean);

        return {
            mainRawWords: toRawTokens(mainRaw),
            mainNormWords: toNormTokens(mainRaw),
            parenNormWords: toNormTokens(parenRaw),
            allNormWords: toNormTokens(combined)
        };
    }

    function matchInterlinearTokens(vObj, targetWord, relPos, isAT, spanishGlosses, context) {
        const result = {
            matchedTokenIndices: [],
            primaryTokenIndex: -1,
            matchedCodes: [],
            matchedMorphs: [],
            matchKind: 'none'
        };
        if (!vObj || !Array.isArray(vObj.tokens) || !vObj.tokens.length) return result;

        const rawClean = cleanTokenWord(targetWord);
        const rawLow = rawClean.toLowerCase();
        const wNorm = normSearch(rawClean);
        if (!wNorm) return result;

        const hasRelPos = typeof relPos === 'number' && !Number.isNaN(relPos) && relPos >= 0 && relPos <= 1;
        const totalToks = Math.max(1, vObj.tokens.length - 1);
        const isLatinQuery = /^[a-z0-9]+$/i.test(wNorm);
        const glossList = Array.isArray(spanishGlosses) ? spanishGlosses : [];

        // 1. Reglas de contexto de locuciones (ej. «por medio de», «a fin de que», «ya sean», «de entre»)
        const ctxWords = (context && Array.isArray(context.words)) ? context.words : null;
        const ctxIdx = (context && typeof context.wordIdx === 'number') ? context.wordIdx : -1;
        const idiomHint = detectSpanishIdiomHints(ctxWords, ctxIdx, isAT);

        // 2. Reglas diacríticas estrictas (ej. «Él» pronombre ≠ «el» artículo; «sí» ≠ «si»; «más» ≠ «mas»)
        const diacRule = Object.prototype.hasOwnProperty.call(ES_DIACRITIC_RULES, rawLow) ? ES_DIACRITIC_RULES[rawLow] : null;

        const flexRoot = computeSpanishFlexRoot(wNorm);
        const stem = computeSpanishStem(wNorm);
        const eqWords = wNorm.length >= 2 ? getSpanishEquivalents(wNorm).filter(x => x !== wNorm) : [];
        const strongHintsObj = BIBLE_ES_STRONG_HINTS[wNorm];
        const strongHints = strongHintsObj ? (isAT ? strongHintsObj.AT : strongHintsObj.NT) : [];

        const scored = [];
        vObj.tokens.forEach((tok, idx) => {
            if (!tok.strongs.length && !tok.morphs.length) return;

            // Filtro diacrítico duro: impedir que «el» (artículo) se pegue a G846 (él) o «Él» (pronombre) a G3588 (el)
            if (diacRule && diacRule.rejectStrongs.length && tok.strongs.length) {
                const allRejected = tok.strongs.every(c => diacRule.rejectStrongs.includes(c));
                if (allRejected) return;
            }

            const extraEs = glossList[idx] || '';
            const gp = splitGlossParts((tok.text || '') + ' ' + (tok.orig || ''), extraEs);
            const mainWords = gp.mainNormWords;
            const parenWords = gp.parenNormWords;
            const allWords = gp.allNormWords;

            let baseScore = 0;
            let kind = '';

            // Prioridad 0: Locución multi-palabra detectada en el versículo español (ej. «por medio de» -> G1223 διά)
            if (idiomHint && idiomHint.strongs.length && tok.strongs.some(c => idiomHint.strongs.includes(c))) {
                baseScore = 104;
                kind = 'idiom_strong';
            } else if (idiomHint && idiomHint.strict) {
                // Si la palabra es parte de una locución estricta (ej. «fin» en «a fin de que» o «medio» en «por medio de»),
                // no permitir que coincida con palabras no relacionadas si no está el Strong de la locución.
                return;
            } else if (diacRule && (gp.mainRawWords.includes(diacRule.rawMatch) || tok.strongs.some(c => diacRule.preferStrongs.includes(c)))) {
                baseScore = gp.mainRawWords.includes(diacRule.rawMatch) ? 102 : 94;
                kind = 'diacritic_exact';
            } else if (!diacRule && mainWords.includes(wNorm)) {
                baseScore = 100;
                kind = 'exact';
            } else if (strongHints.length && tok.strongs.some(c => strongHints.includes(c))) {
                baseScore = 92;
                kind = 'strong_hint';
            } else if (wNorm.length >= 4 && flexRoot.length >= 3 && mainWords.some(sw => sw.length >= 4 && computeSpanishFlexRoot(sw) === flexRoot)) {
                baseScore = 88;
                kind = 'flex_exact';
            } else if (eqWords.length && mainWords.some(sw => eqWords.includes(sw))) {
                baseScore = 82;
                kind = 'synonym';
            } else if (!diacRule && parenWords.includes(wNorm)) {
                // Coincidencia con palabra implícita entre paréntesis, ej. «todas (cosas)»
                baseScore = 76;
                kind = 'paren_exact';
            } else if (wNorm.length >= 4 && stem.length >= 4 && mainWords.some(sw => sw.length >= 4 && (sw.startsWith(stem) || wNorm.startsWith(computeSpanishStem(sw))))) {
                baseScore = 68;
                kind = 'stem';
            } else if (eqWords.length && allWords.some(sw => sw.length >= 4 && eqWords.some(ew => ew.length >= 4 && (computeSpanishFlexRoot(sw) === computeSpanishFlexRoot(ew) || sw.startsWith(computeSpanishStem(ew)) || ew.startsWith(computeSpanishStem(sw)))))) {
                baseScore = 58;
                kind = 'synonym_stem';
            } else if (isLatinQuery && wNorm.length >= 4 && !ES_STOPWORDS_MATCH.has(wNorm)) {
                // Respaldo semántico sobre el diccionario Strong/Multiléxico (habilitado para NT Griego y AT Hebreo)
                const lexHit = scoreSpanishWordAgainstStrongLexicon(tok.strongs, wNorm, eqWords, stem);
                if (lexHit) {
                    baseScore = lexHit.baseScore;
                    kind = lexHit.kind;
                }
            }

            if (baseScore > 0) {
                const tokPos = idx / totalToks;
                // relPos se usa ÚNICAMENTE como desempate suave entre coincidencias léxicas reales (nunca inventa coincidencias)
                const posPenalty = hasRelPos ? Math.abs(relPos - tokPos) * 14 : (idx * 0.01);
                scored.push({ idx, tok, score: baseScore - posPenalty, baseScore, kind });
            }
        });

        if (scored.length) {
            scored.sort((a, b) => b.score - a.score);
            const topBase = scored[0].baseScore;
            const bestGroup = scored.filter(s => s.baseScore >= topBase - 10);
            result.primaryTokenIndex = scored[0].idx;
            result.matchedTokenIndices = bestGroup.map(s => s.idx);
            result.matchKind = scored[0].kind;

            const seenC = new Set();
            const seenM = new Set();
            scored[0].tok.strongs.forEach(c => { if (!seenC.has(c)) { seenC.add(c); result.matchedCodes.push(c); } });
            scored[0].tok.morphs.forEach(m => { if (!seenM.has(m)) { seenM.add(m); result.matchedMorphs.push(m); } });
            bestGroup.slice(1).forEach(s => {
                s.tok.strongs.forEach(c => { if (!seenC.has(c)) { seenC.add(c); result.matchedCodes.push(c); } });
                s.tok.morphs.forEach(m => { if (!seenM.has(m)) { seenM.add(m); result.matchedMorphs.push(m); } });
            });
            return result;
        }

        // REGLA DE FIDELIDAD TEXTUAL (v23.13):
        // Si ningún token del texto original coincidió léxicamente con la palabra española,
        // NUNCA asignar un token vecino por posición ciega. Devolver matchKind='none' honestamente.
        return result;
    }

    // Dado un versículo y una palabra, encuentra los Strong y códigos morfológicos asociados en la Biblia elegida
    async function lookupVerseStrongForWord(bookName, chapter, verse, targetWord, taggedBibleId, lexId, extraOpts) {
        const effectiveTaggedId = taggedBibleId || getDefaultTaggedBibleId(bookName);
        const res = await ensureStrongResources(effectiveTaggedId, lexId);
        if (!res.ok || !res.bibleStore) return { ok: false, error: res.error || 'No se pudo cargar la Biblia etiquetada.' };
        const bStore = res.bibleStore;

        const bookEntry = window.ExegesisBibleStore && window.ExegesisBibleStore.resolveBookEntry(bookName);
        const bookId = bookEntry ? bookEntry.id : normSearch(bookName);
        const isAT = bookEntry ? (bookEntry.testament === 'AT' || (bookEntry.num && bookEntry.num <= 39)) : false;
        const vObj = bStore.verseByRef.get(`${bookId}|${Number(chapter)}|${Number(verse)}`);
        if (!vObj) {
            return { ok: true, foundVerse: false, vObj: null, matchedCodes: [], matchedMorphs: [], matchedTokenIndices: [], primaryTokenIndex: -1, matchKind: 'none', suggestedCodes: [], bibleStore: bStore, lexStore: res.lexStore };
        }

        let hebrewGlosses = [];
        if (bStore.r2l || vObj.isRtl) {
            let rvVerseObj = null;
            try {
                const rvRes = await ensureTaggedBibleLoaded('RV1960_SM');
                if (rvRes && rvRes.ok && rvRes.store) {
                    rvVerseObj = rvRes.store.verseByRef.get(`${bookId}|${Number(chapter)}|${Number(verse)}`) || null;
                }
            } catch (e) {}
            hebrewGlosses = buildHebrewVerseSpanishGlosses(vObj, rvVerseObj, lexId);
        }

        const relPos = (extraOpts && typeof extraOpts.relPos === 'number') ? extraOpts.relPos : null;
        const ctx = (extraOpts && Array.isArray(extraOpts.verseWords))
            ? { words: extraOpts.verseWords, wordIdx: typeof extraOpts.wordIdx === 'number' ? extraOpts.wordIdx : -1 }
            : null;
        const match = matchInterlinearTokens(vObj, targetWord, relPos, isAT, hebrewGlosses, ctx);
        const fallbackCodes = match.matchedCodes.length > 0 ? match.matchedCodes : vObj.codes.slice(0, 8);
        return {
            ok: true,
            foundVerse: true,
            vObj,
            hebrewGlosses,
            matchedCodes: match.matchedCodes,
            matchedMorphs: match.matchedMorphs,
            matchedTokenIndices: match.matchedTokenIndices,
            primaryTokenIndex: match.primaryTokenIndex,
            matchKind: match.matchKind,
            suggestedCodes: fallbackCodes,
            bibleStore: bStore,
            lexStore: res.lexStore
        };
    }

    async function findTopStrongCodesForWord(word, limit = 8, taggedBibleId, lexId) {
        const res = await ensureStrongResources(taggedBibleId, lexId);
        if (!res.ok || !res.bibleStore) return { ok: false, error: res.error, topCodes: [] };
        const bStore = res.bibleStore;
        const qNorm = normSearch(cleanTokenWord(word));
        if (!qNorm || qNorm.length < 2) return { ok: true, topCodes: [] };

        let re;
        try { re = new RegExp(`(?<![a-z0-9_])${escapeRegex(qNorm)}(?![a-z0-9_])`, 'g'); } catch (e) { re = null; }
        const freq = new Map();
        for (let i = 0; i < bStore.versesList.length; i++) {
            const v = bStore.versesList[i];
            if (!v.normClean.includes(qNorm)) continue;
            if (re) { re.lastIndex = 0; if (!re.test(v.normClean)) continue; }
            for (let j = 0; j < v.tokens.length; j++) {
                const tok = v.tokens[j];
                if (!tok.strongs.length) continue;
                const sn = normSearch((tok.text || '') + ' ' + (tok.orig || '') + (/[\u05D0-\u05EA]/.test(tok.text || '') ? ' ' + String(tok.text || '').replace(/[\u0591-\u05C7]/g, '') : ''));
                const hit = re ? (re.lastIndex = 0, re.test(sn)) : sn.includes(qNorm);
                if (hit) {
                    for (let k = 0; k < tok.strongs.length; k++) {
                        const c = tok.strongs[k];
                        freq.set(c, (freq.get(c) || 0) + 1);
                    }
                }
            }
        }
        const topCodes = Array.from(freq.entries()).sort((a, b) => b[1] - a[1]).slice(0, limit);
        return { ok: true, topCodes };
    }

    function renderTaggedVerseHtml(vObj, activeCode, activeMorph, opts) {
        if (!vObj || !Array.isArray(vObj.tokens)) return '';
        const o = opts || {};
        const showMorph = o.showMorph !== false;
        const isRtl = Boolean(vObj.isRtl || o.isRtl);
        const onStrongClick = o.onStrongClick || ((c) => `EBIConcordance.openStrongCode('${escHtml(c)}')`);
        const onMorphClick = o.onMorphClick || ((m) => `EBIConcordance.decodeCode('${escHtml(m)}')`);

        return vObj.tokens.map(tok => {
            const txtHtml = isRtl
                ? `<span class="ebi-heb-tok" dir="rtl" lang="he">${escHtml(tok.text || '')}</span>`
                : escHtml(tok.text || '');
            const origHtml = tok.orig ? `<span class="ebi-str-orig-word">${escHtml(tok.orig)}</span>` : '';
            const strongAttr = tok.strongs.join(',');
            const morphAttr = tok.morphs.join(',');
            const strongBadges = tok.strongs.map(c => {
                const isAct = activeCode && c === activeCode;
                return `<button type="button" class="ebi-str-tag ${isAct ? 'active' : ''}" data-str-code="${escHtml(c)}" onclick="${onStrongClick(c)}">${escHtml(c)}</button>`;
            }).join('');
            const morphBadges = (showMorph && tok.morphs.length) ? tok.morphs.map(m => {
                const isActM = activeMorph && m === activeMorph;
                return `<button type="button" class="ebi-morph-tag ${isActM ? 'active' : ''}" data-morph-code="${escHtml(m)}" onclick="${onMorphClick(m)}">${escHtml(m)}</button>`;
            }).join('') : '';

            if (!strongBadges && !morphBadges && !origHtml) return txtHtml;
            const badgesWrapped = isRtl
                ? `<span class="ebi-str-tags-ltr" dir="ltr">${strongBadges}${morphBadges}</span>`
                : `${strongBadges}${morphBadges}`;
            return `<span class="ebi-str-seg ${isRtl ? 'is-rtl' : ''}" data-word="${escHtml(tok.text || tok.orig)}" data-strong="${escHtml(strongAttr)}" data-morph="${escHtml(morphAttr)}">${origHtml}${txtHtml}${badgesWrapped}</span>`;
        }).join(' ');
    }

    function formatDictBodyHtml(text) {
        const clean = String(text || '').trim();
        if (!clean) return '';
        return escHtml(clean).replace(/\n/g, '<br>');
    }

    function getLexiconEntryWithFallback(lexId, code) {
        const normCode = normalizeStrongCode(code);
        if (!normCode) return { entry: null, lexStore: null };
        const primary = lexiconCache.get(lexId || getDefaultLexiconId()) || null;
        if (primary && primary.entriesMap.has(normCode)) {
            return { entry: primary.entriesMap.get(normCode), lexStore: primary };
        }
        for (const [, st] of lexiconCache.entries()) {
            if (st.entriesMap.has(normCode)) return { entry: st.entriesMap.get(normCode), lexStore: st };
        }
        return { entry: null, lexStore: primary };
    }

    let lastWordNoteCtx = null; // { studioId, vIdx, wIdx, verse, word }

    function setLastWordNoteContext(ctx) {
        if (!ctx) return;
        lastWordNoteCtx = Object.assign({}, ctx);
    }

    function getActiveWordNoteTarget() {
        const activeTab = (window.EBIBiblearcDesk && typeof window.EBIBiblearcDesk.getActiveTabId === 'function')
            ? window.EBIBiblearcDesk.getActiveTabId()
            : '';

        const tryStudio = (tabId) => {
            if (tabId === 'mesa-morfologia' && window.MorphologyStudio && typeof window.MorphologyStudio.getActiveWordTarget === 'function') {
                const t = window.MorphologyStudio.getActiveWordTarget();
                if (t) return Object.assign({ studioId: 'morph' }, t);
            }
            if (tabId === 'mesa-markup' && window.MarkupStudio && typeof window.MarkupStudio.getActiveWordTarget === 'function') {
                const t = window.MarkupStudio.getActiveWordTarget();
                if (t) return Object.assign({ studioId: 'markup' }, t);
            }
            if (tabId === 'mesa-herramientas' && window.PhrasingStudio && typeof window.PhrasingStudio.getActiveWordTarget === 'function') {
                const t = window.PhrasingStudio.getActiveWordTarget();
                if (t) return Object.assign({ studioId: 'phrasing' }, t);
            }
            return null;
        };

        const primary = tryStudio(activeTab);
        if (primary) return primary;
        if (lastWordNoteCtx && ((lastWordNoteCtx.vIdx != null && lastWordNoteCtx.wIdx != null) || (lastWordNoteCtx.lineId && lastWordNoteCtx.wordIdx != null))) {
            return lastWordNoteCtx;
        }
        return tryStudio('mesa-markup') || tryStudio('mesa-morfologia') || tryStudio('mesa-herramientas') || null;
    }

    function formatStrongMeaningSnippet(code, lexId, subDict) {
        const normCode = normalizeStrongCode(code);
        if (!normCode) return '';
        const { entry: def, lexStore } = getLexiconEntryWithFallback(lexId || getDefaultLexiconId(), normCode);
        if (!def) return normCode;

        let rawTxt = '';
        let dictTag = (lexStore && lexStore.shortTitle) || 'Strong';
        const shortLabels = { strong: 'Strong', chavez: 'Chávez', tuggy: 'Tuggy', vine: 'Vine', swanson: 'Swanson' };

        if (def.dicts && typeof def.dicts === 'object') {
            const order = ['strong', 'tuggy', 'chavez', 'vine', 'swanson'];
            const pick = (subDict && subDict !== 'ALL' && def.dicts[subDict])
                ? subDict
                : (order.find(k => def.dicts[k] && String(def.dicts[k]).trim()) || Object.keys(def.dicts)[0]);
            if (pick && def.dicts[pick]) {
                rawTxt = String(def.dicts[pick]);
                dictTag = shortLabels[pick] || pick;
            }
        } else if (def.entry) {
            rawTxt = String(def.entry);
        }

        const cleanBody = rawTxt.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        const shortBody = cleanBody.length > 260 ? cleanBody.slice(0, 257).trim() + '…' : cleanBody;
        const headParts = [normCode];
        if (def.lemma) headParts.push(def.lemma);
        if (def.translit) headParts.push(`(${def.translit})`);
        return `${headParts.join(' ')}: ${shortBody || 'Sin glosa'}${dictTag ? ` [${dictTag}]` : ''}`;
    }

    function formatMorphMeaningSnippet(morphCode, morphDictId) {
        const c = String(morphCode || '').trim();
        if (!c) return '';
        const res = decodeMorphCode(c, morphDictId);
        if (!res || !res.valid) return c;
        return `${res.code}: ${res.summary}${res.lang ? ` (${res.lang})` : ''}`;
    }

    function notifyConcToast(msg) {
        if (window.EBIWorkspaceBridge && typeof window.EBIWorkspaceBridge.showToast === 'function') {
            window.EBIWorkspaceBridge.showToast(msg);
        }
    }

    function buildCandidateWordsForHint(wordHint, altWords) {
        const seeds = [];
        const pushSeed = (raw) => {
            const s = String(raw || '').trim();
            if (!s) return;
            const parts = s.split(/\s+/).map(cleanTokenWord).filter(Boolean);
            parts.forEach(p => {
                const nw = normSearch(p);
                if (nw && nw.length >= 2 && !ES_STOPWORDS_MATCH.has(nw) && !seeds.includes(p)) seeds.push(p);
            });
            parts.forEach(p => {
                const nw = normSearch(p);
                if (nw && nw.length >= 2 && !seeds.includes(p)) seeds.push(p);
            });
        };
        pushSeed(wordHint);
        (Array.isArray(altWords) ? altWords : []).forEach(pushSeed);

        const expanded = [];
        const seen = new Set();
        seeds.forEach(w => {
            const nw = normSearch(w);
            if (!seen.has(nw)) { seen.add(nw); expanded.push(w); }
        });
        seeds.forEach(w => {
            getSpanishEquivalents(w).forEach(eq => {
                if (!seen.has(eq)) { seen.add(eq); expanded.push(eq); }
            });
        });
        return expanded;
    }

    function findWordTargetInMesa(wordHint, verseHint, altWords) {
        const candidates = buildCandidateWordsForHint(wordHint, altWords);
        if (!candidates.length) return null;

        const activeTab = (window.EBIBiblearcDesk && typeof window.EBIBiblearcDesk.getActiveTabId === 'function')
            ? window.EBIBiblearcDesk.getActiveTabId() : '';

        const studioOrder = [];
        const addStudio = (id) => { if (id && !studioOrder.includes(id)) studioOrder.push(id); };
        addStudio(activeTab);
        addStudio('mesa-markup');
        addStudio('mesa-morfologia');
        addStudio('mesa-herramientas');

        const searchInStudio = (tabId, vHint) => {
            const api = tabId === 'mesa-morfologia' ? window.MorphologyStudio
                : (tabId === 'mesa-markup' ? window.MarkupStudio
                : (tabId === 'mesa-herramientas' ? window.PhrasingStudio : null));
            if (!api || typeof api.findWordTarget !== 'function') return null;
            for (let i = 0; i < candidates.length; i++) {
                const hit = api.findWordTarget(vHint, candidates[i]);
                if (hit) return hit;
            }
            return null;
        };

        if (verseHint) {
            for (let s = 0; s < studioOrder.length; s++) {
                const hit = searchInStudio(studioOrder[s], String(verseHint));
                if (hit) return hit;
            }
        }
        if (!verseHint) {
            for (let s = 0; s < studioOrder.length; s++) {
                const hit = searchInStudio(studioOrder[s], '');
                if (hit) return hit;
            }
        }
        return null;
    }

    function resolveWordNoteTargetForHint(wordHint, verseHint, options) {
        const opts = options || {};
        const altWords = opts.altWords || [];
        if (opts.preferHintFirst && (wordHint || altWords.length)) {
            const directHit = findWordTargetInMesa(wordHint, verseHint, altWords);
            if (directHit) {
                return { target: directHit, matchedByHint: true, fallback: null };
            }
            const fb = getActiveWordNoteTarget();
            return { target: fb, matchedByHint: false, fallback: fb };
        }
        const active = getActiveWordNoteTarget();
        if (active) return { target: active, matchedByHint: false, fallback: active };
        const directHit = findWordTargetInMesa(wordHint, verseHint, altWords);
        return { target: directHit, matchedByHint: Boolean(directHit), fallback: null };
    }

    function sendMeaningToWordNote(snippet, fallbackWordHint, fallbackVerseHint, options) {
        if (!snippet) return false;
        const resolved = resolveWordNoteTargetForHint(fallbackWordHint, fallbackVerseHint, options);
        const target = resolved && resolved.target;

        if (target && target.studioId === 'morph' && window.MorphologyStudio && typeof window.MorphologyStudio.appendNoteToWord === 'function') {
            window.MorphologyStudio.appendNoteToWord(target.vIdx, target.wIdx, target.verse, target.word, snippet);
            notifyConcToast(`📝 Agregado a la nota de «${target.word}» (v.${target.verse} · Morfología)`);
            return true;
        }
        if (target && target.studioId === 'markup' && window.MarkupStudio && typeof window.MarkupStudio.appendNoteToWord === 'function') {
            window.MarkupStudio.appendNoteToWord(target.vIdx, target.wIdx, target.verse, target.word, snippet);
            notifyConcToast(`📝 Agregado a la nota de «${target.word}» (v.${target.verse} · Markup)`);
            return true;
        }
        if (target && target.studioId === 'phrasing' && window.PhrasingStudio && typeof window.PhrasingStudio.appendNoteToWord === 'function') {
            window.PhrasingStudio.appendNoteToWord(target.lineId, target.wordIdx, snippet);
            notifyConcToast(`📝 Agregado a la nota de «${target.word}» (v.${target.verse} · Fraseo DIALS)`);
            return true;
        }

        notifyConcToast('ℹ️ Esa palabra/versículo no está cargado en la Mesa actual. Usa «↳ Al Cuaderno» o selecciona una palabra en tu taller.');
        return false;
    }

    function sendMeaningToNotebook(line) {
        if (!line) return false;
        const formatted = line.startsWith('• ') ? line : `• ${line}`;
        if (window.EBISideRailPro && typeof window.EBISideRailPro.appendLineToActiveNotes === 'function') {
            window.EBISideRailPro.appendLineToActiveNotes(formatted);
            notifyConcToast('↳ Significado agregado a tu Cuaderno / Notas (sin duplicados)');
            return true;
        }
        const activeTab = (window.EBIBiblearcDesk && typeof window.EBIBiblearcDesk.getActiveTabId === 'function')
            ? window.EBIBiblearcDesk.getActiveTabId() : '';
        if (activeTab === 'mesa-morfologia' && window.MorphologyStudio && typeof window.MorphologyStudio.appendLineToNotebook === 'function') {
            window.MorphologyStudio.appendLineToNotebook(formatted);
            notifyConcToast('↳ Significado agregado al Cuaderno de Morfología');
            return true;
        }
        if (activeTab === 'mesa-markup' && window.MarkupStudio && typeof window.MarkupStudio.appendLineToNotebook === 'function') {
            window.MarkupStudio.appendLineToNotebook(formatted);
            notifyConcToast('↳ Significado agregado al Cuaderno de Markup');
            return true;
        }
        return false;
    }

    function sendStrongToWordNote(code, lexId, subDict, wordHint, verseHint, preferHintFirst, altWord) {
        const snippet = formatStrongMeaningSnippet(code, lexId, subDict);
        return sendMeaningToWordNote(snippet, wordHint, verseHint, {
            preferHintFirst: Boolean(preferHintFirst),
            altWords: altWord ? [altWord] : []
        });
    }

    function sendStrongToNotebook(code, lexId, subDict, refHint) {
        const snippet = formatStrongMeaningSnippet(code, lexId, subDict);
        if (!snippet) return false;
        const line = refHint ? `• [${refHint}] ${snippet}` : `• ${snippet}`;
        return sendMeaningToNotebook(line);
    }

    function sendMorphToWordNote(morphCode, morphDictId, wordHint, verseHint, preferHintFirst, altWord) {
        const snippet = formatMorphMeaningSnippet(morphCode, morphDictId);
        return sendMeaningToWordNote(snippet, wordHint, verseHint, {
            preferHintFirst: Boolean(preferHintFirst),
            altWords: altWord ? [altWord] : []
        });
    }

    function sendMorphToNotebook(morphCode, morphDictId, refHint) {
        const snippet = formatMorphMeaningSnippet(morphCode, morphDictId);
        if (!snippet) return false;
        const line = refHint ? `• [${refHint}] ${snippet}` : `• ${snippet}`;
        return sendMeaningToNotebook(line);
    }

    function getExtendedLexiconEntry(dCodeRaw, lexKey) {
        const ext = normalizeExtendedStrongCode(dCodeRaw);
        const base = normalizeStrongCode(dCodeRaw);
        const targetKey = lexKey || ((ext || base).startsWith('G') ? 'TBESG' : 'TBESH');
        const tStore = lexiconCache.get(targetKey);
        if (!tStore || !tStore.extEntriesMap) return { exact: null, siblings: [], lexKey: targetKey };
        let exact = ext ? (tStore.extEntriesMap.get(ext) || null) : null;
        if (!exact && ext && /[a-z]$/.test(ext)) {
            exact = tStore.extEntriesMap.get(ext.slice(0, -1) + ext.slice(-1).toUpperCase()) || null;
        }
        const siblings = base && tStore.extBaseMap ? (tStore.extBaseMap.get(base) || []) : [];
        if (!exact && siblings.length === 1) exact = siblings[0];
        return { exact, siblings, lexKey: targetKey };
    }

    function getTbeshEntry(dCodeRaw) {
        return getExtendedLexiconEntry(dCodeRaw, 'TBESH');
    }

    function getTbesgEntry(dCodeRaw) {
        return getExtendedLexiconEntry(dCodeRaw, 'TBESG');
    }

    function renderExtendedDisambigBox(dCodeRaw, opts) {
        const dList = Array.isArray(dCodeRaw) ? dCodeRaw : (dCodeRaw ? [dCodeRaw] : []);
        const cleanList = dList.map(normalizeExtendedStrongCode).filter(Boolean);
        if (!cleanList.length) return '';

        const blocks = [];
        const seen = new Set();
        cleanList.forEach(dc => {
            if (seen.has(dc)) return;
            seen.add(dc);
            const isGrk = dc.startsWith('G');
            const lexKey = isGrk ? 'TBESG' : 'TBESH';
            const tStore = lexiconCache.get(lexKey);
            if (!tStore || !tStore.extEntriesMap) return;
            const { exact, siblings } = getExtendedLexiconEntry(dc, lexKey);
            const rec = exact || (siblings && siblings[0]) || null;
            if (!rec) return;
            const totalSenses = siblings.length;
            const titleLabel = isGrk ? '🎯 Desambiguación TBESG (Abbott-Smith)' : '🎯 Desambiguación TBESH (BDB)';
            const relHtml = rec.relation ? `<span class="ebi-tbesh-rel">${escHtml(rec.relation)}${rec.uStrong ? ` → <code>${escHtml(rec.uStrong)}</code>` : ''}</span>` : '';
            const senseBadge = totalSenses > 1
                ? `<span class="ebi-tbesh-badge" title="${lexKey} desambigua ${totalSenses} sentidos/homógrafos para ${escHtml(rec.baseCode)}">${escHtml(rec.code)} · sentido específico (${totalSenses} acepciones)</span>`
                : `<span class="ebi-tbesh-badge">${escHtml(rec.code)}</span>`;
            const lemmaHtml = rec.lemma
                ? (isGrk
                    ? `<span class="ebi-grk-tok" lang="el">${escHtml(rec.lemma)}</span>`
                    : `<span class="ebi-heb-tok" dir="rtl" lang="he">${escHtml(rec.lemma)}</span>`)
                : '';
            const bodyPreview = rec.entry
                ? `<div class="ebi-tbesh-body">${formatDictBodyHtml(rec.entry)}</div>`
                : '';
            blocks.push(`
                <div class="ebi-tbesh-box ${isGrk ? 'is-greek' : ''}">
                    <div class="ebi-tbesh-head">
                        <span class="ebi-tbesh-title">${titleLabel}</span>
                        ${senseBadge}
                        ${rec.morph ? `<span class="ebi-conc-badge muted">${escHtml(rec.morph)}</span>` : ''}
                    </div>
                    <div class="ebi-tbesh-meta">
                        ${lemmaHtml}
                        ${rec.translit ? `<em class="ebi-str-translit">${escHtml(rec.translit)}</em>` : ''}
                        ${rec.gloss ? `<strong class="ebi-tbesh-gloss">«${escHtml(rec.gloss)}»</strong>` : ''}
                        ${relHtml}
                    </div>
                    ${bodyPreview}
                </div>
            `);
        });
        return blocks.join('');
    }

    function renderTbeshDisambigBox(dCodeRaw, opts) {
        return renderExtendedDisambigBox(dCodeRaw, opts);
    }

    function renderTbesgDisambigBox(dCodeRaw, opts) {
        return renderExtendedDisambigBox(dCodeRaw, opts);
    }

    function describeTagntEditionCode(edRaw) {
        const ed = String(edRaw || '').trim();
        if (!ed || ed === 'NKO') return { badge: 'NKO', label: 'Presente en todas las ediciones principales', cls: 'is-all' };
        if (/^K(\([oO]\))?$/.test(ed) || ed === 'k' || ed === 'KO' || ed === 'ko') {
            return { badge: ed, label: 'Texto Tradicional / Bizantino (TR / Byz · KJV / RVR)', cls: 'is-k' };
        }
        if (/^[Nn][Oo]?$/.test(ed) || /^N\([oO]\)$/.test(ed)) {
            return { badge: ed, label: 'Texto Crítico Antiguo (NA28 / NA27 · sin TR)', cls: 'is-n' };
        }
        if (/^[Oo]$/.test(ed)) {
            return { badge: ed, label: 'Otras ediciones / manuscritos (SBL / WH / Treg / Byz)', cls: 'is-o' };
        }
        return { badge: ed, label: 'Variante entre ediciones críticas (NA) y tradicionales (TR/Byz)', cls: 'is-v' };
    }

    function renderMorphemeAndKqCardHtml(tok) {
        if (!tok || typeof tok !== 'object') return '';
        let html = '';
        if (tok.seg && tok.seg.includes('/')) {
            const parts = tok.seg.split('/').filter(Boolean);
            const mParts = (tok.morphs && tok.morphs[0]) ? tok.morphs[0].slice(1).split(/\/+/).filter(Boolean) : [];
            html += `
                <div class="ebi-morph-seg-box">
                    <div class="ebi-morph-seg-head">
                        <span>🧩 Segmentación de morfemas (TAHOT)</span>
                        ${tok.tr ? `<em class="ebi-str-translit">${escHtml(tok.tr)}</em>` : ''}
                    </div>
                    <div class="ebi-morph-seg-chips" dir="rtl" lang="he">
                        ${parts.map((p, idx) => `
                            <span class="ebi-morph-seg-chip">
                                <span class="ebi-heb-tok">${escHtml(p)}</span>
                                ${mParts[idx] ? `<code dir="ltr">${escHtml(mParts[idx])}</code>` : ''}
                            </span>
                        `).join('<span class="ebi-morph-seg-sep">+</span>')}
                    </div>
                </div>
            `;
        }
        if (tok.kq && tok.kq.k) {
            const isMajor = tok.kq.t === 'K';
            const kMorphDec = tok.kq.m ? decodeMorphCode(tok.kq.m) : null;
            html += `
                <div class="ebi-kq-box ${isMajor ? 'is-major' : 'is-ortho'}">
                    <div class="ebi-kq-head">
                        <strong>📜 Ketiv / Qere (${isMajor ? 'variante léxico-morfológica' : 'variante ortográfica'})</strong>
                        <span class="ebi-kq-tag">${isMajor ? 'K/Q mayor' : 'k/q ort.'}</span>
                    </div>
                    <div class="ebi-kq-grid">
                        <div class="ebi-kq-row">
                            <span class="ebi-kq-lbl">Qere (leído):</span>
                            <span class="ebi-heb-tok" dir="rtl" lang="he">${escHtml(tok.seg || tok.text || '')}</span>
                            ${tok.tr ? `<em>(${escHtml(tok.tr)})</em>` : ''}
                            ${tok.morphs && tok.morphs[0] ? `<code>${escHtml(tok.morphs[0])}</code>` : ''}
                        </div>
                        <div class="ebi-kq-row">
                            <span class="ebi-kq-lbl">Ketiv (escrito en L):</span>
                            <span class="ebi-heb-tok" dir="rtl" lang="he">${escHtml(tok.kq.k)}</span>
                            ${tok.kq.tr ? `<em>(${escHtml(tok.kq.tr)})</em>` : ''}
                            ${tok.kq.m ? `<code>${escHtml(tok.kq.m)}</code>` : ''}
                        </div>
                        ${kMorphDec && kMorphDec.valid ? `<div class="ebi-kq-morph-note">Morfología del Ketiv: <strong>${escHtml(kMorphDec.summary)}</strong></div>` : ''}
                    </div>
                </div>
            `;
        }
        if (tok.ed || tok.mv || tok.sv || tok.vn) {
            const edInfo = describeTagntEditionCode(tok.ed || 'NKO');
            html += `
                <div class="ebi-var-box ${edInfo.cls}">
                    <div class="ebi-var-head">
                        <strong>⚖️ Aparato Crítico TAGNT</strong>
                        <span class="ebi-var-tag ${edInfo.cls}">${escHtml(edInfo.badge)}</span>
                        <span class="ebi-var-sub">${escHtml(edInfo.label)}</span>
                    </div>
                    <div class="ebi-var-grid">
                        ${tok.src ? `<div class="ebi-var-row"><span class="ebi-var-lbl">Ediciones:</span><code>${escHtml(tok.src)}</code></div>` : ''}
                        ${tok.mv ? `<div class="ebi-var-row"><span class="ebi-var-lbl">Variante léxica:</span><span>${escHtml(tok.mv)}</span></div>` : ''}
                        ${tok.sv ? `<div class="ebi-var-row"><span class="ebi-var-lbl">Ortografía:</span><span>${escHtml(tok.sv)}</span></div>` : ''}
                        ${tok.vn ? `<div class="ebi-var-note">${escHtml(tok.vn)}</div>` : ''}
                    </div>
                </div>
            `;
        }
        return html;
    }

    function renderStrongDefinitionCard(code, opts) {
        const rawCodeStr = String(code || '').trim();
        const o = (typeof opts === 'boolean') ? { compact: opts } : (opts || {});
        const dStrongParam = o.dStrong || (/[A-Za-z]$/.test(rawCodeStr) ? rawCodeStr : '');
        const normCode = normalizeStrongCode(rawCodeStr) || normalizeStrongCode(Array.isArray(dStrongParam) ? dStrongParam[0] : dStrongParam);
        if (!normCode) return '';
        const compact = Boolean(o.compact);
        const lexId = o.lexId || getDefaultLexiconId();
        const subDict = o.subDict || 'ALL';
        const bibleId = o.bibleId || getDefaultTaggedBibleId();
        const onSubDictChange = o.onSubDictChange || null;

        const bStore = taggedBibleCache.get(bibleId) || null;
        const occList = bStore ? (bStore.byCodeIndex.get(normCode) || []) : [];
        const bLabel = bStore ? bStore.shortTitle : bibleId;
        const { entry: def, lexStore } = getLexiconEntryWithFallback(lexId, normCode);
        const isHeb = normCode.startsWith('H');
        const isGrk = normCode.startsWith('G');
        const isExtSelected = Boolean(lexStore && lexStore.isExtendedStrong);
        const extLookupCode = dStrongParam || (isGrk && /^G(?:[6-9]\d{3}|\d{5})/.test(normCode) ? normCode : '');
        const tbeshDisambHtml = (!isExtSelected && (isHeb || isGrk) && extLookupCode)
            ? renderExtendedDisambigBox(extLookupCode)
            : '';
        const tagntApparatusHtml = (o.tokenObj && (o.tokenObj.ed || o.tokenObj.mv || o.tokenObj.vn))
            ? renderMorphemeAndKqCardHtml(o.tokenObj)
            : '';

        if (!def && !occList.length && !tbeshDisambHtml) {
            return `<div class="ebi-conc-empty">No se encontró el código <strong>${escHtml(normCode)}</strong> en el diccionario seleccionado.</div>`;
        }

        let bodyContent = '';
        let subTabsHtml = '';
        if (isExtSelected && lexStore && lexStore.extBaseMap) {
            const activeExtLex = String(lexStore.id || '').toUpperCase() || (isGrk ? 'TBESG' : 'TBESH');
            const { exact, siblings } = getExtendedLexiconEntry(Array.isArray(dStrongParam) ? dStrongParam[0] : (dStrongParam || rawCodeStr), activeExtLex);
            const listToRender = exact ? [exact] : (siblings.length ? siblings : (def ? [def] : []));
            bodyContent = listToRender.map(rec => `
                <div class="ebi-lex-section">
                    <div class="ebi-lex-section-title">🎯 ${escHtml(rec.code)}${rec.gloss ? ` — «${escHtml(rec.gloss)}»` : ''}${rec.morph ? ` <span class="ebi-conc-badge muted">${escHtml(rec.morph)}</span>` : ''}</div>
                    ${rec.relation ? `<div style="font-size:0.74rem;opacity:0.8;margin-bottom:4px;">${escHtml(rec.relation)}${rec.uStrong ? ` → <code>${escHtml(rec.uStrong)}</code>` : ''}</div>` : ''}
                    <div class="ebi-str-entry">${formatDictBodyHtml(rec.entry || rec.gloss || '')}</div>
                </div>
            `).join('');
        } else if (def && def.dicts && typeof def.dicts === 'object') {
            const availKeys = Object.keys(def.dicts).filter(k => def.dicts[k] && String(def.dicts[k]).trim());
            const dictLabels = (lexStore && lexStore.dictionaries) || {
                strong: 'Strong', chavez: 'Chávez', tuggy: 'Tuggy', vine: 'Vine', swanson: 'Swanson'
            };
            const shortLabels = { strong: 'Strong', chavez: 'Chávez', tuggy: 'Tuggy', vine: 'Vine', swanson: 'Swanson' };
            const activeSub = (subDict === 'ALL' || availKeys.includes(subDict)) ? subDict : 'ALL';

            if (availKeys.length > 1 && onSubDictChange) {
                subTabsHtml = `
                    <div class="ebi-lex-subtabs">
                        <button type="button" class="ebi-inl-pill ${activeSub === 'ALL' ? 'active' : ''}" onclick="${onSubDictChange('ALL')}">Todos (${availKeys.length})</button>
                        ${availKeys.map(k => `<button type="button" class="ebi-inl-pill ${activeSub === k ? 'active' : ''}" onclick="${onSubDictChange(k)}">${escHtml(shortLabels[k] || dictLabels[k] || k)}</button>`).join('')}
                    </div>
                `;
            }

            const toShow = activeSub === 'ALL' ? availKeys : [activeSub];
            bodyContent = toShow.map(k => `
                <div class="ebi-lex-section">
                    <div class="ebi-lex-section-title">📚 ${escHtml(dictLabels[k] || k)}</div>
                    <div class="ebi-str-entry">${formatDictBodyHtml(def.dicts[k])}</div>
                </div>
            `).join('');
        } else if (def && def.entry) {
            bodyContent = `<div class="ebi-str-entry">${formatDictBodyHtml(def.entry)}</div>`;
        } else {
            bodyContent = '<div class="ebi-str-entry" style="opacity:0.75;">Sin glosa registrada en este diccionario para el código seleccionado.</div>';
        }

        return `
            <div class="ebi-str-def-card ${compact ? 'compact' : ''}">
                <div class="ebi-str-def-head">
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                        <span class="ebi-morph-code-pill">${escHtml(normCode)}</span>
                        ${def && def.lemma ? `<span class="ebi-str-lemma" dir="${isHeb ? 'rtl' : 'ltr'}">${escHtml(def.lemma)}</span>` : ''}
                        ${def && def.translit ? `<em class="ebi-str-translit">${escHtml(def.translit)}</em>` : ''}
                        ${def && def.pron ? `<span class="ebi-str-pron">[${escHtml(def.pron)}]</span>` : ''}
                    </div>
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                        ${lexStore ? `<span class="ebi-conc-badge muted">${escHtml(lexStore.shortTitle)}</span>` : ''}
                        <span class="ebi-conc-badge accent">${occList.length.toLocaleString()} vers. en ${escHtml(bLabel)}</span>
                    </div>
                </div>
                <div class="ebi-str-note-actions">
                    ${(() => {
                        const resolved = resolveWordNoteTargetForHint(o.wordHint || '', o.verseHint || '', {
                            preferHintFirst: Boolean(o.preferHintFirst),
                            altWords: o.altWord ? [o.altWord] : []
                        });
                        const tgt = resolved && resolved.target;
                        let btnLbl = '📝 A nota de palabra';
                        if (tgt && tgt.word) {
                            const vTag = tgt.verse ? ` (v.${escHtml(tgt.verse)})` : '';
                            btnLbl = (o.preferHintFirst && !resolved.matchedByHint)
                                ? `📝 A nota selec. «${escHtml(tgt.word)}»${vTag}`
                                : `📝 A nota de «${escHtml(tgt.word)}»${vTag}`;
                        }
                        const safeLex = escHtml(lexId || '');
                        const safeSub = escHtml(subDict || 'ALL');
                        const safeW = escHtml(o.wordHint || '');
                        const safeV = escHtml(o.verseHint || '');
                        const safeAlt = escHtml(o.altWord || '');
                        const safeRef = escHtml(o.refHint || '');
                        const prefFlag = o.preferHintFirst ? 'true' : 'false';
                        return `
                            <button type="button" class="ebi-str-act-btn" onclick="EBIConcordance.sendStrongToWordNote('${escHtml(normCode)}', '${safeLex}', '${safeSub}', '${safeW}', '${safeV}', ${prefFlag}, '${safeAlt}')" title="Agregar lema, transliteración y significado a la nota de esta palabra">${btnLbl}</button>
                            <button type="button" class="ebi-str-act-btn accent" onclick="EBIConcordance.sendStrongToNotebook('${escHtml(normCode)}', '${safeLex}', '${safeSub}', '${safeRef}')" title="Agregar significado Strong/Multiléxico al Cuaderno activo sin duplicar">↳ Al Cuaderno</button>
                        `;
                    })()}
                </div>
                ${tagntApparatusHtml}
                ${tbeshDisambHtml}
                ${subTabsHtml}
                ${bodyContent}
            </div>
        `;
    }

    function renderInlineMorphCard(morphCode, opts) {
        const c = String(morphCode || '').trim();
        if (!c) return '';
        const o = opts || {};
        const res = decodeMorphCode(c, o.morphDictId);
        if (!res) return '';
        const closeBtn = o.onClose ? `<button type="button" class="st-link-btn" onclick="${o.onClose}" title="Cerrar ficha morfológica">✕</button>` : '';
        if (!res.valid) {
            return `<div class="ebi-morph-inline-card"><div class="ebi-morph-inline-head"><span>🏷️ <code>${escHtml(c)}</code> — ${escHtml(res.error)}</span>${closeBtn}</div></div>`;
        }
        const extraTokHtml = o.tokenObj ? renderMorphemeAndKqCardHtml(o.tokenObj) : '';
        return `
            ${extraTokHtml}
            <div class="ebi-morph-inline-card">
                <div class="ebi-morph-inline-head">
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                        <span class="ebi-morph-code-pill">${escHtml(res.code)}</span>
                        <strong>${escHtml(res.summary)}</strong>
                        <span class="ebi-conc-badge muted">${escHtml(res.lang)}</span>
                    </div>
                    <div style="display:inline-flex;gap:5px;align-items:center;flex-wrap:wrap;">
                        ${(() => {
                            const safeW = escHtml(o.wordHint || '');
                            const safeV = escHtml(o.verseHint || '');
                            const safeAlt = escHtml(o.altWord || '');
                            const safeRef = escHtml(o.refHint || '');
                            const prefFlag = o.preferHintFirst ? 'true' : 'false';
                            return `
                                <button type="button" class="ebi-str-act-btn" onclick="EBIConcordance.sendMorphToWordNote('${escHtml(res.code)}', '${escHtml(o.morphDictId || '')}', '${safeW}', '${safeV}', ${prefFlag}, '${safeAlt}')" title="Agregar decodificación morfológica a la nota de la palabra activa">📝 A nota</button>
                                <button type="button" class="ebi-str-act-btn accent" onclick="EBIConcordance.sendMorphToNotebook('${escHtml(res.code)}', '${escHtml(o.morphDictId || '')}', '${safeRef}')" title="Agregar decodificación morfológica al Cuaderno activo">↳ Cuaderno</button>
                            `;
                        })()}
                        <button type="button" class="st-link-btn" onclick="EBIConcordance.decodeCode('${escHtml(res.code)}')" title="Ver tabla detallada en Nomenclatura">↗ Nomenclatura</button>
                        ${closeBtn}
                    </div>
                </div>
            </div>
        `;
    }

    // =========================================================================
    // 3. PANEL LATERAL ACORDEÓN LIBRE + COMPARADOR DINÁMICO + PANEL INLINE (5 TALLERES)
    // =========================================================================
    const ACC_STORAGE_KEY = 'ebi_side_acc_v1';
    const CMP_STORAGE_KEY = 'ebi_compare_versions_v1';
    const DEFAULT_ACC_STATE = {
        grammar: false,
        compare: false,
        logos: false,
        concordance: true,
        sub_verse: true,
        sub_morph: true,
        sub_lex: true,
        sub_occ: false,
        sub_conc: true
    };

    function loadAccState() {
        try {
            const raw = localStorage.getItem(ACC_STORAGE_KEY);
            if (raw) return Object.assign({}, DEFAULT_ACC_STATE, JSON.parse(raw));
        } catch (e) {}
        return Object.assign({}, DEFAULT_ACC_STATE);
    }

    let accState = loadAccState();

    function saveAccState() {
        try { localStorage.setItem(ACC_STORAGE_KEY, JSON.stringify(accState)); } catch (e) {}
    }

    function isAccOpen(key, defaultOpen) {
        if (Object.prototype.hasOwnProperty.call(accState, key)) {
            return accState[key] ? 'open' : '';
        }
        return defaultOpen ? 'open' : '';
    }

    function setAccOpen(key, isOpen) {
        accState[key] = Boolean(isOpen);
        saveAccState();
    }

    function onAccToggle(el, key) {
        if (!el || !key) return;
        accState[key] = Boolean(el.open);
        saveAccState();
    }

    function setAllAccordions(studioId, openBool) {
        const flag = Boolean(openBool);
        ['grammar', 'compare', 'logos', 'concordance', 'sub_verse', 'sub_morph', 'sub_lex', 'sub_occ', 'sub_conc'].forEach(k => {
            accState[k] = flag;
        });
        saveAccState();
        const rootEl = document.getElementById(`ebi-side-acc-root-${studioId}`) ||
            (document.getElementById(`ebi-inline-conc-${studioId}`) && document.getElementById(`ebi-inline-conc-${studioId}`).parentElement);
        if (rootEl) {
            rootEl.querySelectorAll('details.ebi-acc-panel, details.ebi-sub-acc').forEach(d => {
                d.open = flag;
            });
        }
    }

    function renderSideToolbar(studioId) {
        return `
            <div class="ebi-side-acc-toolbar">
                <span class="ebi-side-acc-hint">Panel desplegable</span>
                <div class="ebi-side-acc-btns">
                    <button type="button" class="ebi-acc-ctrl-btn" onclick="EBIConcordance.setAllAccordions('${escHtml(studioId)}', false)" title="Contraer todas las secciones">⊟ Contraer todo</button>
                    <button type="button" class="ebi-acc-ctrl-btn" onclick="EBIConcordance.setAllAccordions('${escHtml(studioId)}', true)" title="Expandir todas las secciones">⊞ Expandir</button>
                </div>
            </div>
        `;
    }

    // --- Comparador Dinámico de Biblias (detecta TODAS las Biblias de lectura) ---
    function getSelectedCompareVersions() {
        const all = getPlainVersionsList();
        try {
            const raw = localStorage.getItem(CMP_STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed) && parsed.length) {
                    const valid = parsed.filter(v => all.includes(v));
                    if (valid.length) return valid;
                }
            }
        } catch (e) {}
        const base5 = ['LBLA', 'RVR1960', 'NBLA', 'NVI', 'NTV'].filter(v => all.includes(v));
        return base5.length ? base5 : all.slice(0, 5);
    }

    function saveSelectedCompareVersions(list) {
        try { localStorage.setItem(CMP_STORAGE_KEY, JSON.stringify(list)); } catch (e) {}
    }

    const compareStudioMeta = {};   // studioId -> { bookName, chapter, verse }
    const compareVerseCache = new Map(); // "book|ch|v|VER" -> text

    function renderComparePlaceholder(studioId, bookName, chapter, verse) {
        compareStudioMeta[studioId] = {
            bookName: String(bookName || '').trim(),
            chapter: Number(chapter) || 0,
            verse: Number(verse) || 0
        };
        return `<div id="ebi-inline-compare-${escHtml(studioId)}" data-book="${escHtml(bookName || '')}" data-chapter="${escHtml(chapter || '')}" data-verse="${escHtml(verse || '')}"></div>`;
    }

    async function paintCompareWidget(studioId) {
        const el = document.getElementById(`ebi-inline-compare-${studioId}`);
        if (!el) return;

        let meta = compareStudioMeta[studioId] || {};
        const attrBook = el.getAttribute('data-book');
        const attrCh = Number(el.getAttribute('data-chapter')) || 0;
        const attrV = Number(el.getAttribute('data-verse')) || 0;
        if (attrBook) meta = { bookName: attrBook, chapter: attrCh, verse: attrV };
        if (!meta.bookName) {
            const live = getStudioLiveMeta(studioId);
            if (live && live.bookName) {
                meta = { bookName: live.bookName, chapter: Number(live.chapter) || 1, verse: Number(live.verse) || 1 };
            }
        }

        const allVersions = getPlainVersionsList();
        const selected = getSelectedCompareVersions();
        const vLabel = meta.verse ? `v.${meta.verse}` : '';
        const refBadge = meta.bookName && meta.chapter && meta.verse
            ? `${meta.bookName} ${meta.chapter}:${meta.verse}`
            : vLabel;

        const openAttr = isAccOpen('compare', false);
        const chipsHtml = `
            <div class="ebi-cmp-toolbar">
                <div class="ebi-cmp-chips">
                    ${allVersions.map(ver => {
                        const isOn = selected.includes(ver);
                        return `<button type="button" class="ebi-inl-pill ${isOn ? 'active' : ''}" onclick="EBIConcordance.toggleCompareVersion('${escHtml(studioId)}','${escHtml(ver)}')" title="Activar o quitar ${escHtml(ver)}">${escHtml(ver)}</button>`;
                    }).join('')}
                </div>
                <div class="ebi-cmp-presets">
                    <button type="button" class="st-link-btn" onclick="EBIConcordance.setComparePreset('${escHtml(studioId)}','ALL')" title="Comparar en todas las Biblias disponibles">Todas (${allVersions.length})</button>
                    <button type="button" class="st-link-btn" onclick="EBIConcordance.setComparePreset('${escHtml(studioId)}','BASE5')" title="Volver a las 5 principales">Base 5</button>
                </div>
            </div>
        `;

        if (!meta.bookName || !meta.chapter || !meta.verse || !window.ExegesisBibleStore) {
            el.innerHTML = `
                <details class="ebi-acc-panel" data-acc-key="compare" ${openAttr} ontoggle="EBIConcordance.onAccToggle(this,'compare')">
                    <summary class="ebi-acc-summary">
                        <span class="ebi-acc-title">📚 2. Comparar Biblias</span>
                        <span class="ebi-acc-badge">${selected.length}/${allVersions.length}</span>
                    </summary>
                    <div class="ebi-acc-body">
                        ${chipsHtml}
                        <div style="font-size:0.77rem;opacity:0.78;margin-top:6px;">Carga un pasaje desde tus Biblias locales para comparar el versículo en ${allVersions.length} versiones.</div>
                    </div>
                </details>
            `;
            return;
        }

        // Mostrar estado inmediato si faltan versiones en caché
        const missing = selected.filter(ver => !compareVerseCache.has(`${meta.bookName}|${meta.chapter}|${meta.verse}|${ver}`));
        if (missing.length && openAttr) {
            el.innerHTML = `
                <details class="ebi-acc-panel" data-acc-key="compare" ${openAttr} ontoggle="EBIConcordance.onAccToggle(this,'compare')">
                    <summary class="ebi-acc-summary">
                        <span class="ebi-acc-title">📚 2. Comparar Biblias${refBadge ? ' · ' + escHtml(refBadge) : ''}</span>
                        <span class="ebi-acc-badge">${selected.length}/${allVersions.length}</span>
                    </summary>
                    <div class="ebi-acc-body">
                        ${chipsHtml}
                        <div style="font-size:0.77rem;opacity:0.8;padding:6px 0;">⏳ Consultando ${selected.length} Biblias locales…</div>
                    </div>
                </details>
            `;
        }

        const rows = await Promise.all(selected.map(async (ver) => {
            const ck = `${meta.bookName}|${meta.chapter}|${meta.verse}|${ver}`;
            if (compareVerseCache.has(ck)) {
                return { ver, text: compareVerseCache.get(ck) };
            }
            try {
                const arr = await window.ExegesisBibleStore.getVersesForPassage(ver, meta.bookName, meta.chapter, meta.verse, meta.verse);
                const txt = (arr && arr[0] && arr[0].text) ? arr[0].text : '';
                compareVerseCache.set(ck, txt);
                return { ver, text: txt };
            } catch (e) {
                return { ver, text: '' };
            }
        }));

        // Verificar que el elemento sigue montado con la misma referencia
        const curEl = document.getElementById(`ebi-inline-compare-${studioId}`);
        if (!curEl) return;
        const validRows = rows.filter(r => r.text);

        curEl.innerHTML = `
            <details class="ebi-acc-panel" data-acc-key="compare" ${isAccOpen('compare', false)} ontoggle="EBIConcordance.onAccToggle(this,'compare')">
                <summary class="ebi-acc-summary">
                    <span class="ebi-acc-title">📚 2. Comparar Biblias${vLabel ? ' · ' + escHtml(vLabel) : ''}</span>
                    <span class="ebi-acc-badge">${selected.length}/${allVersions.length}</span>
                </summary>
                <div class="ebi-acc-body">
                    ${chipsHtml}
                    ${validRows.length ? `
                        <div class="ebi-cmp-list">
                            ${validRows.map(r => `<div class="st-gram-hit"><strong style="color:#2563eb;">${escHtml(r.ver)}:</strong> ${escHtml(r.text)}</div>`).join('')}
                        </div>
                    ` : `<div style="font-size:0.77rem;opacity:0.78;margin-top:6px;">No se encontró <strong>${escHtml(refBadge)}</strong> en las versiones seleccionadas.</div>`}
                </div>
            </details>
        `;
    }

    function toggleCompareVersion(studioId, ver) {
        const cur = getSelectedCompareVersions();
        const idx = cur.indexOf(ver);
        if (idx >= 0) {
            if (cur.length > 1) cur.splice(idx, 1);
        } else {
            cur.push(ver);
        }
        saveSelectedCompareVersions(cur);
        setAccOpen('compare', true);
        paintCompareWidget(studioId);
    }

    function setComparePreset(studioId, preset) {
        const all = getPlainVersionsList();
        const next = preset === 'ALL'
            ? all.slice()
            : ['LBLA', 'RVR1960', 'NBLA', 'NVI', 'NTV'].filter(v => all.includes(v));
        saveSelectedCompareVersions(next.length ? next : all.slice(0, 5));
        setAccOpen('compare', true);
        paintCompareWidget(studioId);
    }

    // --- Búsqueda Gramatical Rápida compartida (para Diagramming u otros) ---
    const quickGramState = {};
    function renderQuickGrammarAccordion(studioId) {
        const q = quickGramState[studioId] || '';
        const hits = (q.trim() && window.ExegesisGrammarDB) ? window.ExegesisGrammarDB.search(q).slice(0, 5) : [];
        return `
            <details class="ebi-acc-panel" data-acc-key="grammar" ${isAccOpen('grammar', false)} ontoggle="EBIConcordance.onAccToggle(this,'grammar')">
                <summary class="ebi-acc-summary">
                    <span class="ebi-acc-title">🔎 1. Búsqueda Gramatical</span>
                    ${hits.length ? `<span class="ebi-acc-badge accent">${hits.length}</span>` : ''}
                </summary>
                <div class="ebi-acc-body">
                    <div style="display:flex;justify-content:flex-end;margin-bottom:5px;">
                        <button type="button" class="st-link-btn" onclick="if(window.openGrammarSearchWithQuery) window.openGrammarSearchWithQuery('${escHtml(q)}')">↗ Catálogo completo</button>
                    </div>
                    <input type="text" id="ebi-qgram-inp-${escHtml(studioId)}" class="st-input" style="font-size:0.8rem;padding:6px 8px;" value="${escHtml(q)}"
                        placeholder="Ej: sujeto, participio, genitivo, porque, διά…"
                        oninput="EBIConcordance.onQuickGrammarInput('${escHtml(studioId)}', this.value)" />
                    <div id="ebi-qgram-res-${escHtml(studioId)}" style="margin-top:6px;">
                        ${hits.length ? `<div style="max-height:170px;overflow-y:auto;">${hits.map(h => `<div class="st-gram-hit"><strong>${escHtml(h.title)}</strong><div>${escHtml(h.description || h.basicMeaning || '')}</div></div>`).join('')}</div>` : ''}
                    </div>
                </div>
            </details>
        `;
    }

    function onQuickGrammarInput(studioId, val) {
        quickGramState[studioId] = String(val || '');
        const resEl = document.getElementById(`ebi-qgram-res-${studioId}`);
        if (!resEl) return;
        const q = quickGramState[studioId].trim();
        const hits = (q && window.ExegesisGrammarDB) ? window.ExegesisGrammarDB.search(q).slice(0, 5) : [];
        const hybridHtml = (q && window.EBILinguisticsHybrid && typeof window.EBILinguisticsHybrid.renderHybridGrammarSnippetHtml === 'function')
            ? window.EBILinguisticsHybrid.renderHybridGrammarSnippetHtml(q)
            : '';
        const dbHtml = hits.length
            ? `<div style="max-height:170px;overflow-y:auto;">${hits.map(h => `<div class="st-gram-hit"><strong>${escHtml(h.title)}</strong><div>${escHtml(h.description || h.basicMeaning || '')}</div></div>`).join('')}</div>`
            : (q && !hybridHtml ? `<div style="font-size:0.77rem;opacity:0.75;">Sin resultados para «${escHtml(q)}».</div>` : '');
        resEl.innerHTML = `${hybridHtml}${dbHtml}`;
    }

    // --- Panel Inline Bloque 4: Concordancia, Strong y Morfología ---
    const studioInlineState = {};

    function extractMetaFromStudioState(s) {
        if (!s || typeof s !== 'object') return null;
        const bm = s.bibleMeta && typeof s.bibleMeta === 'object' ? s.bibleMeta : null;
        let bookName = bm && bm.bookName ? String(bm.bookName).trim() : '';
        let chapter = bm && bm.chapter ? Number(bm.chapter) : 0;
        let testament = bm && bm.testament ? String(bm.testament).trim() : '';
        let abbrev = bm && bm.abbrev ? String(bm.abbrev).trim() : '';
        let verse = 0;

        if (s.selectedToken && s.selectedToken.verse) {
            verse = parseInt(s.selectedToken.verse, 10) || 0;
        } else if (s.activeVerse && s.activeVerse !== 'all') {
            verse = parseInt(s.activeVerse, 10) || 0;
        } else if (Array.isArray(s.verses) && s.verses[0] && s.verses[0].verse) {
            verse = parseInt(s.verses[0].verse, 10) || 0;
        } else if (Array.isArray(s.propositions) && s.propositions[0] && s.propositions[0].verse) {
            verse = parseInt(s.propositions[0].verse, 10) || 0;
        } else if (Array.isArray(s.lines) && s.lines[0] && s.lines[0].verse) {
            verse = parseInt(s.lines[0].verse, 10) || 0;
        }
        if (!verse && bm && bm.vStart) {
            verse = parseInt(bm.vStart, 10) || 0;
        }

        if ((!bookName || !chapter) && s.passageRef) {
            const m = String(s.passageRef).trim().match(/^([1-3]?\s*[A-Za-zÁÉÍÓÚáéíóúÑñ\.]+(?:\s+[A-Za-zÁÉÍÓÚáéíóúÑñ\.]+)?)\s+(\d+)(?::(\d+))?/);
            if (m) {
                if (!bookName) bookName = m[1].trim();
                if (!chapter) chapter = parseInt(m[2], 10) || 0;
                if (!verse && m[3]) verse = parseInt(m[3], 10) || 0;
            }
        }

        if (bookName && (!testament || !abbrev) && window.ExegesisBibleStore && typeof window.ExegesisBibleStore.resolveBookEntry === 'function') {
            const be = window.ExegesisBibleStore.resolveBookEntry(bookName);
            if (be) {
                bookName = be.display || bookName;
                if (!testament) testament = be.testament || '';
                if (!abbrev) abbrev = be.abbrev || '';
            }
        }

        if (!bookName) return null;
        return { bookName, chapter: chapter || 1, verse: verse || 1, testament, abbrev };
    }

    function getStudioLiveMeta(studioId) {
        try {
            const apiMap = {
                morph: window.MorphologyStudio,
                markup: window.MarkupStudio,
                phrasing: window.PhrasingStudio,
                arcing: window.ArcingStudio,
                diagram: window.DiagrammingStudio,
                diagramming: window.DiagrammingStudio
            };
            const api = apiMap[studioId];
            if (api && typeof api.getState === 'function') {
                return extractMetaFromStudioState(api.getState());
            }
        } catch (e) {}
        return null;
    }

    function getStudioState(studioId) {
        if (!studioInlineState[studioId]) {
            const barVer = document.getElementById('phrasingBibleVersion');
            studioInlineState[studioId] = {
                mode: 'idle',
                word: '',
                strongCode: '',
                morphCode: '',
                topWordCodes: [],
                scope: 'BOOK',
                bibleVer: (barVer && barVer.value) ? barVer.value : 'LBLA',
                taggedBibleId: getDefaultTaggedBibleId(),
                lexId: getDefaultLexiconId(),
                subDict: 'ALL',
                showMorph: true,
                concData: null,
                verseStrongData: null,
                strongError: '',
                loading: false,
                visibleOcc: 15,
                visibleStrongOcc: 15
            };
        }
        return studioInlineState[studioId];
    }

    async function runInlineStudioLookup(studioId, opts) {
        const st = getStudioState(studioId);
        const live = getStudioLiveMeta(studioId);
        if (live) {
            if (!st.bookName && live.bookName) st.bookName = live.bookName;
            if (!st.chapter && live.chapter) st.chapter = live.chapter;
            if (!st.verse && live.verse) st.verse = live.verse;
            if (!st.testament && live.testament) st.testament = live.testament;
            if (!st.abbrev && live.abbrev) st.abbrev = live.abbrev;
        }
        if (opts) {
            if (opts.mode !== undefined) st.mode = opts.mode;
            if (opts.word !== undefined) st.word = cleanTokenWord(opts.word);
            if (opts.strongCode !== undefined) st.strongCode = normalizeStrongCode(opts.strongCode);
            if (opts.morphCode !== undefined) st.morphCode = String(opts.morphCode || '').trim();
            if (opts.scope !== undefined) st.scope = opts.scope;
            if (opts.bibleVer !== undefined) st.bibleVer = opts.bibleVer;
            if (opts.taggedBibleId !== undefined) st.taggedBibleId = opts.taggedBibleId;
            if (opts.lexId !== undefined) st.lexId = opts.lexId;
            if (opts.subDict !== undefined) st.subDict = opts.subDict;
            if (opts.bookName !== undefined) st.bookName = opts.bookName;
            if (opts.chapter !== undefined) st.chapter = opts.chapter;
            if (opts.verse !== undefined) st.verse = opts.verse;
            if (opts.testament !== undefined) st.testament = opts.testament;
            if (opts.abbrev !== undefined) st.abbrev = opts.abbrev;
        }

        const barVer = document.getElementById('phrasingBibleVersion');
        if (barVer && barVer.value && !opts?.bibleVer && !st._userPickedVer) {
            st.bibleVer = barVer.value;
        }

        // Auto-abrir el bloque 4 cuando el usuario consulta una palabra o Strong
        setAccOpen('concordance', true);

        st.loading = true;
        st.strongError = '';
        st.visibleOcc = 15;
        st.visibleStrongOcc = 15;
        paintInlineStudioWidget(studioId);

        const bookEntry = st.bookName && window.ExegesisBibleStore
            ? window.ExegesisBibleStore.resolveBookEntry(st.bookName)
            : null;
        const bookId = bookEntry ? bookEntry.id : '';
        const bookTestament = (bookEntry && bookEntry.testament) || st.testament || '';
        if (st.mode === 'verse-word' && bookTestament && !(opts && opts.taggedBibleId)) {
            if (!st._userPickedTagged || !isTaggedCompatibleWithTestament(st.taggedBibleId, bookTestament)) {
                st.taggedBibleId = getRecommendedTaggedBibleId(st.bookName || bookTestament, st.bibleVer, { requireMorph: false });
            }
        }

        const tasks = [];

        if (st.mode === 'strong' && st.strongCode) {
            st.verseStrongData = null;
            st.concData = null;
            st.topWordCodes = [];
            tasks.push(
                ensureStrongResources(st.taggedBibleId, st.lexId).then(res => {
                    if (!res.ok) st.strongError = res.error || 'No se pudo cargar el módulo Strong.';
                })
            );
        } else {
            if (st.mode === 'verse-word' && st.bookName && st.chapter && st.verse) {
                tasks.push(
                    lookupVerseStrongForWord(st.bookName, st.chapter, st.verse, st.word, st.taggedBibleId, st.lexId)
                        .then(res => {
                            if (res && res.ok === false) {
                                st.strongError = res.error || 'No se pudo cargar la Biblia Strong.';
                                st.verseStrongData = null;
                            } else {
                                st.verseStrongData = res;
                                if (!st.strongCode && res) {
                                    if (res.matchedCodes && res.matchedCodes.length) {
                                        st.strongCode = res.matchedCodes[0];
                                    } else if (!st.word && res.suggestedCodes && res.suggestedCodes.length) {
                                        st.strongCode = res.suggestedCodes[0];
                                    }
                                }
                                if (!st.morphCode && res && res.matchedMorphs && res.matchedMorphs.length) {
                                    st.morphCode = res.matchedMorphs[0];
                                }
                            }
                        })
                        .catch(err => { st.strongError = err?.message || 'Error Strong.'; })
                );
            } else if (st.word && st.word.length >= 2) {
                tasks.push((async () => {
                    const r = await ensureStrongResources(st.taggedBibleId, st.lexId);
                    if (!r.ok) {
                        st.strongError = r.error || 'No se pudo cargar Strong local.';
                        return;
                    }
                    let matchedInCurrentVerse = false;
                    if (st.bookName && st.chapter && st.verse) {
                        const vRes = await lookupVerseStrongForWord(st.bookName, st.chapter, st.verse, st.word, st.taggedBibleId, st.lexId);
                        if (vRes && vRes.foundVerse && vRes.matchedCodes && vRes.matchedCodes.length > 0) {
                            st.verseStrongData = vRes;
                            st.strongCode = vRes.matchedCodes[0];
                            if (vRes.matchedMorphs && vRes.matchedMorphs.length) st.morphCode = vRes.matchedMorphs[0];
                            st.topWordCodes = [];
                            matchedInCurrentVerse = true;
                        }
                    }
                    if (!matchedInCurrentVerse) {
                        st.verseStrongData = null;
                        const topRes = await findTopStrongCodesForWord(st.word, 8, st.taggedBibleId, st.lexId);
                        st.topWordCodes = (topRes && topRes.topCodes) || [];
                        if (!st.strongCode && st.topWordCodes.length) {
                            st.strongCode = st.topWordCodes[0][0];
                        }
                    }
                })());
            }

            if (st.word && st.word.length >= 2) {
                tasks.push(
                    querySpanishConcordance({
                        query: st.word,
                        version: st.bibleVer,
                        scope: st.scope === 'BOOK' && !bookId ? 'ALL' : st.scope,
                        bookId,
                        wholeWord: true
                    }).then(res => {
                        st.concData = res;
                    }).catch(err => {
                        st.concData = { ok: false, error: err?.message || 'Error consultando Biblias locales.' };
                    })
                );
            } else {
                st.concData = null;
            }
        }

        await Promise.all(tasks);
        st.loading = false;
        paintInlineStudioWidget(studioId);
    }

    function paintInlineStudioWidget(studioId) {
        // Actualizar también el comparador dinámico de Biblias (Bloque 2) si está presente
        paintCompareWidget(studioId);

        const container = document.getElementById(`ebi-inline-conc-${studioId}`);
        if (!container) return;
        const st = getStudioState(studioId);

        const taggedList = getTaggedBibleCatalog();
        const lexList = getLexiconCatalog();
        const activeTaggedEntry = taggedList.find(x => x.id === st.taggedBibleId) || taggedList[0];
        if (activeTaggedEntry) st.taggedBibleId = activeTaggedEntry.id;
        const activeLexEntry = lexList.find(x => x.id === st.lexId) || lexList[0];
        if (activeLexEntry) st.lexId = activeLexEntry.id;

        const bStore = taggedBibleCache.get(st.taggedBibleId) || null;
        const hasMorph = bStore ? bStore.hasMorph : Boolean(activeTaggedEntry && activeTaggedEntry.hasMorph);
        const taggedShort = activeTaggedEntry ? activeTaggedEntry.shortTitle : st.taggedBibleId;
        const lexShort = activeLexEntry ? activeLexEntry.shortTitle : st.lexId;

        const verseRenderOpts = {
            showMorph: st.showMorph && hasMorph,
            onStrongClick: (c) => `EBIConcordance.selectInlineStrong('${studioId}','${escHtml(c)}')`,
            onMorphClick: (m) => `EBIConcordance.selectInlineMorph('${studioId}','${escHtml(m)}')`
        };

        const defCardOpts = {
            compact: true,
            lexId: st.lexId,
            subDict: st.subDict,
            bibleId: st.taggedBibleId,
            onSubDictChange: (sd) => `EBIConcordance.changeInlineSubDict('${studioId}','${escHtml(sd)}')`
        };

        let bodyHtml = '';
        if (st.loading) {
            bodyHtml = `<div style="font-size:0.78rem;opacity:0.85;padding:8px 0;">⏳ Consultando ${escHtml(taggedShort)} y ${escHtml(lexShort)}…</div>`;
        } else {
            if (st.strongError) {
                bodyHtml += `<div class="ebi-inl-subcard" style="border-left:3px solid #d97706;font-size:0.78rem;color:#b45309;">⚠️ ${escHtml(st.strongError)}</div>`;
            }

            // Sub-acordeón 4A: Versículo etiquetado (si existe) o píldoras de códigos Strong
            if (st.verseStrongData && st.verseStrongData.foundVerse && st.verseStrongData.vObj) {
                const vObj = st.verseStrongData.vObj;
                const vTaggedHtml = renderTaggedVerseHtml(vObj, st.strongCode, st.morphCode, verseRenderOpts);
                const heRefBadge = vObj.heRef
                    ? ` <span class="ebi-heref-badge" title="Numeración en el Texto Masorético hebreo (difiere de la versificación española)">Heb. ${escHtml(vObj.heRef)}</span>`
                    : '';
                bodyHtml += `
                    <details class="ebi-sub-acc" data-acc-key="sub_verse" ${isAccOpen('sub_verse', true)} ontoggle="EBIConcordance.onAccToggle(this,'sub_verse')">
                        <summary class="ebi-sub-summary">
                            <span>📜 ${escHtml(vObj.bookDisplay)} ${vObj.chapter}:${vObj.verse}${heRefBadge} <small style="opacity:0.75;">(${escHtml(taggedShort)})</small></span>
                            ${st.strongCode ? `<button type="button" class="st-link-btn" onclick="event.preventDefault();event.stopPropagation();EBIConcordance.openStrongCode('${escHtml(st.strongCode)}')" title="Abrir vista completa">↗ Completo</button>` : ''}
                        </summary>
                        <div class="ebi-sub-body">
                            <div class="ebi-str-verse-box ${vObj.isRtl ? 'ebi-rtl-verse' : ''}" ${vObj.isRtl ? 'dir="rtl" lang="he"' : ''}>${vTaggedHtml}</div>
                        </div>
                    </details>
                `;
            } else if (st.topWordCodes && st.topWordCodes.length) {
                bodyHtml += `
                    <div class="ebi-inl-scope-row" style="margin:6px 0;">
                        ${st.topWordCodes.map(([c, cnt]) => {
                            const { entry: d } = getLexiconEntryWithFallback(st.lexId, c);
                            return `<button type="button" class="ebi-inl-pill ${c === st.strongCode ? 'active' : ''}" onclick="EBIConcordance.selectInlineStrong('${studioId}','${c}')">${c}${d && d.lemma ? ` (${escHtml(d.lemma)})` : ''} · ${cnt}×</button>`;
                        }).join('')}
                    </div>
                `;
            }

            // Sub-acordeón 4B: Código Morfológico decodificado (con vista previa en cabecera)
            if (st.morphCode) {
                const mRes = decodeMorphCode(st.morphCode);
                const mPreview = (mRes && mRes.valid && mRes.summary) ? mRes.summary : '';
                const morphCardHtml = renderInlineMorphCard(st.morphCode, {
                    onClose: `EBIConcordance.selectInlineMorph('${studioId}','')`
                });
                bodyHtml += `
                    <details class="ebi-sub-acc morph-acc" data-acc-key="sub_morph" ${isAccOpen('sub_morph', true)} ontoggle="EBIConcordance.onAccToggle(this,'sub_morph')">
                        <summary class="ebi-sub-summary">
                            <span class="ebi-sub-sum-trunc">🏷️ <strong>${escHtml(st.morphCode)}</strong>${mPreview ? ` — <small>${escHtml(mPreview)}</small>` : ''}</span>
                        </summary>
                        <div class="ebi-sub-body">${morphCardHtml}</div>
                    </details>
                `;
            }

            // Sub-acordeón 4C: Definición / Multiléxico Strong (con lema en cabecera)
            if (st.strongCode) {
                const { entry: d } = getLexiconEntryWithFallback(st.lexId, st.strongCode);
                const defHtml = renderStrongDefinitionCard(st.strongCode, defCardOpts);
                const codeOccs = bStore ? (bStore.byCodeIndex.get(st.strongCode) || []) : [];

                bodyHtml += `
                    <details class="ebi-sub-acc lex-acc" data-acc-key="sub_lex" ${isAccOpen('sub_lex', true)} ontoggle="EBIConcordance.onAccToggle(this,'sub_lex')">
                        <summary class="ebi-sub-summary">
                            <span class="ebi-sub-sum-trunc">📖 <strong>${escHtml(st.strongCode)}</strong>${d && d.lemma ? ` · ${escHtml(d.lemma)}` : ''} <small style="opacity:0.75;">(${escHtml(lexShort)})</small></span>
                            <button type="button" class="st-link-btn" onclick="event.preventDefault();event.stopPropagation();EBIConcordance.openStrongCode('${escHtml(st.strongCode)}')" title="Abrir vista completa">↗</button>
                        </summary>
                        <div class="ebi-sub-body">${defHtml}</div>
                    </details>
                `;

                // Sub-acordeón 4D: Apariciones del código Strong en la Biblia etiquetada
                if (codeOccs.length) {
                    bodyHtml += `
                        <details class="ebi-sub-acc" data-acc-key="sub_occ" ${isAccOpen('sub_occ', false)} ontoggle="EBIConcordance.onAccToggle(this,'sub_occ')">
                            <summary class="ebi-sub-summary">
                                <span>🔎 Apariciones de <strong>${escHtml(st.strongCode)}</strong></span>
                                <span class="ebi-acc-badge accent">${codeOccs.length} vers.</span>
                            </summary>
                            <div class="ebi-sub-body">
                                <div class="ebi-inl-occ-list">
                                    ${codeOccs.slice(0, st.visibleStrongOcc).map(vo => `
                                        <div class="ebi-inl-occ-item">
                                            <strong>${escHtml(vo.bookDisplay)} ${vo.chapter}:${vo.verse}:</strong>
                                            <span>${renderTaggedVerseHtml(vo, st.strongCode, st.morphCode, verseRenderOpts)}</span>
                                        </div>
                                    `).join('')}
                                    ${codeOccs.length > st.visibleStrongOcc ? `<button type="button" class="st-link-btn" style="margin-top:4px;" onclick="EBIConcordance.moreInlineStrongResults('${studioId}')">Ver más (${codeOccs.length - st.visibleStrongOcc} restantes)…</button>` : ''}
                                </div>
                            </div>
                        </details>
                    `;
                }
            }

            // Sub-acordeón 4E: Concordancia Bíblica Local en Español
            if (st.concData) {
                if (!st.concData.ok) {
                    bodyHtml += `<div style="font-size:0.77rem;color:#d97706;margin-top:6px;">⚠️ ${escHtml(st.concData.error)}</div>`;
                } else {
                    const res = st.concData.results;
                    const slice = res.slice(0, st.visibleOcc);
                    const versions = getPlainVersionsList();
                    bodyHtml += `
                        <details class="ebi-sub-acc" data-acc-key="sub_conc" ${isAccOpen('sub_conc', true)} ontoggle="EBIConcordance.onAccToggle(this,'sub_conc')">
                            <summary class="ebi-sub-summary">
                                <span class="ebi-sub-sum-trunc">📑 Concordancia: «<strong>${escHtml(st.concData.query)}</strong>» (${escHtml(st.bibleVer)})</span>
                                <span class="ebi-acc-badge accent">${st.concData.totalOccurrences}×</span>
                            </summary>
                            <div class="ebi-sub-body">
                                <div class="ebi-inl-subhead" style="margin-bottom:5px;">
                                    <select style="font-size:0.72rem;padding:2px 5px;border-radius:5px;border:1px solid #cbd5e1;" onchange="EBIConcordance.changeInlineVersion('${studioId}', this.value)">
                                        ${versions.map(v => `<option value="${escHtml(v)}" ${st.bibleVer === v ? 'selected' : ''}>${escHtml(v)}</option>`).join('')}
                                    </select>
                                    <button type="button" class="st-link-btn" onclick="EBIConcordance.searchWord('${escHtml(st.concData.query)}', '${escHtml(st.bibleVer)}')" title="Abrir concordancia completa en pantalla grande">↗ Pantalla completa</button>
                                </div>
                                <div class="ebi-inl-scope-row">
                                    ${[
                                        { id: 'BOOK', lbl: st.bookName ? `Libro (${st.bookName})` : 'Libro' },
                                        { id: 'NT', lbl: 'NT' },
                                        { id: 'AT', lbl: 'AT' },
                                        { id: 'ALL', lbl: 'Toda la Biblia' }
                                    ].map(sc => `<button type="button" class="ebi-inl-pill ${st.scope === sc.id ? 'active' : ''}" onclick="EBIConcordance.changeInlineScope('${studioId}', '${sc.id}')">${escHtml(sc.lbl)}</button>`).join('')}
                                </div>
                                ${slice.length === 0
                                    ? `<div style="font-size:0.77rem;opacity:0.78;padding:6px 0;">Sin apariciones en este alcance. Prueba <strong>Toda la Biblia</strong>.</div>`
                                    : `<div class="ebi-inl-occ-list">
                                        ${slice.map(item => `
                                            <div class="ebi-inl-occ-item">
                                                <strong>${escHtml(item.entry.bookDisplay)} ${item.entry.chapter}:${item.entry.verse}:</strong>
                                                <span>${highlightNormalized(item.entry.text, st.concData.query, true)}</span>
                                            </div>
                                        `).join('')}
                                        ${res.length > slice.length ? `<button type="button" class="st-link-btn" style="margin-top:4px;" onclick="EBIConcordance.moreInlineResults('${studioId}')">Ver más (${res.length - slice.length} restantes)…</button>` : ''}
                                    </div>`
                                }
                            </div>
                        </details>
                    `;
                }
            }
        }

        const headerBadge = st.strongCode
            ? `<span class="ebi-acc-badge accent">${escHtml(st.strongCode)}</span>`
            : (st.word ? `<span class="ebi-acc-badge">${escHtml(st.word)}</span>` : '');

        container.innerHTML = `
            <details class="ebi-acc-panel highlight" data-acc-key="concordance" ${isAccOpen('concordance', true)} ontoggle="EBIConcordance.onAccToggle(this,'concordance')">
                <summary class="ebi-acc-summary">
                    <span class="ebi-acc-title">🏛️ 4. Concordancia, Strong y Morfología</span>
                    ${headerBadge}
                </summary>
                <div class="ebi-acc-body">
                    <div class="ebi-inl-selectors-row">
                        <select class="ebi-inl-mini-sel" title="Biblia con Strong / Interlineal" onchange="EBIConcordance.changeInlineTaggedBible('${studioId}', this.value)">
                            ${taggedList.map(b => `<option value="${escHtml(b.id)}" ${st.taggedBibleId === b.id ? 'selected' : ''}>${escHtml(b.shortTitle)}</option>`).join('')}
                        </select>
                        <select class="ebi-inl-mini-sel" title="Diccionario Léxico" onchange="EBIConcordance.changeInlineLexicon('${studioId}', this.value)">
                            ${lexList.map(l => `<option value="${escHtml(l.id)}" ${st.lexId === l.id ? 'selected' : ''}>${escHtml(l.shortTitle)}</option>`).join('')}
                        </select>
                        ${hasMorph ? `<label class="ebi-inl-morph-chk" title="Mostrar u ocultar etiquetas morfológicas"><input type="checkbox" ${st.showMorph ? 'checked' : ''} onchange="EBIConcordance.toggleInlineMorph('${studioId}', this.checked)" /><span>Morf.</span></label>` : ''}
                    </div>
                    <div style="display:flex;gap:5px;align-items:center;margin-bottom:6px;">
                        <input type="text" id="ebi-inl-inp-${studioId}" class="st-input" style="font-size:0.8rem;padding:5px 8px;flex:1;"
                            value="${escHtml(st.mode === 'strong' ? st.strongCode : (st.word || st.strongCode))}"
                            placeholder="Palabra en español o Strong (G4655, H5315)…"
                            onkeydown="if(event.key==='Enter'){ event.preventDefault(); EBIConcordance.searchFromInlineInput('${studioId}'); }" />
                        <button type="button" class="st-btn primary st-xs" onclick="EBIConcordance.searchFromInlineInput('${studioId}')">Buscar</button>
                    </div>
                    ${bodyHtml || `<div style="font-size:0.76rem;opacity:0.78;">Haz <strong>clic derecho</strong> sobre cualquier palabra del pasaje → <em>Concordancia &amp; Strong aquí</em>, o escribe arriba una palabra o código Strong (<code>G3056</code>, <code>H7225</code>).</div>`}
                </div>
            </details>
        `;
    }

    function lookupInStudio(studioId, opts) {
        if (opts && opts.word && opts.vIdx != null && opts.wIdx != null) {
            setLastWordNoteContext({
                studioId,
                vIdx: Number(opts.vIdx),
                wIdx: Number(opts.wIdx),
                verse: String(opts.verse || ''),
                word: String(opts.word || '')
            });
        } else if (opts && opts.word && opts.lineId && opts.wordIdx != null) {
            setLastWordNoteContext({
                studioId: 'phrasing',
                lineId: String(opts.lineId),
                wordIdx: Number(opts.wordIdx),
                verse: String(opts.verse || ''),
                word: String(opts.word || '')
            });
        }
        const st = getStudioState(studioId);
        st.strongCode = '';
        st.morphCode = '';
        st.verseStrongData = null;
        st.topWordCodes = [];
        st.strongError = '';
        setAccOpen('concordance', true);
        setAccOpen('sub_verse', true);
        setAccOpen('sub_lex', true);
        runInlineStudioLookup(studioId, Object.assign({ mode: 'verse-word' }, opts));
    }

    function searchFromInlineInput(studioId) {
        const inp = document.getElementById(`ebi-inl-inp-${studioId}`);
        if (!inp) return;
        const val = inp.value.trim();
        if (!val) return;
        const code = normalizeStrongCode(val);
        const st = getStudioState(studioId);
        st.strongError = '';
        st.morphCode = '';
        setAccOpen('concordance', true);
        setAccOpen('sub_lex', true);
        if (code) {
            st.strongCode = code;
            st.word = '';
            st.verseStrongData = null;
            st.concData = null;
            st.topWordCodes = [];
            runInlineStudioLookup(studioId, { mode: 'strong', strongCode: code, word: '' });
        } else {
            st.strongCode = '';
            st.verseStrongData = null;
            st.topWordCodes = [];
            runInlineStudioLookup(studioId, { mode: 'word', word: val, strongCode: '' });
        }
    }

    function selectInlineStrong(studioId, code) {
        const st = getStudioState(studioId);
        st.strongCode = normalizeStrongCode(code);
        st.visibleStrongOcc = 15;
        setAccOpen('sub_lex', true);
        paintInlineStudioWidget(studioId);
    }

    function selectInlineMorph(studioId, morphCode) {
        const st = getStudioState(studioId);
        st.morphCode = String(morphCode || '').trim();
        if (st.morphCode) setAccOpen('sub_morph', true);
        ensureMorphDictLoaded().then(() => paintInlineStudioWidget(studioId));
    }

    function changeInlineTaggedBible(studioId, newTaggedId) {
        const st = getStudioState(studioId);
        st._userPickedTagged = true;
        st.taggedBibleId = newTaggedId;
        st.morphCode = '';
        if (st.mode !== 'idle') {
            runInlineStudioLookup(studioId, { taggedBibleId: newTaggedId });
        } else {
            paintInlineStudioWidget(studioId);
        }
    }

    function changeInlineLexicon(studioId, newLexId) {
        const st = getStudioState(studioId);
        st.lexId = newLexId;
        st.subDict = 'ALL';
        ensureLexiconLoaded(newLexId).then(() => paintInlineStudioWidget(studioId));
    }

    function changeInlineSubDict(studioId, subDict) {
        const st = getStudioState(studioId);
        st.subDict = subDict || 'ALL';
        paintInlineStudioWidget(studioId);
    }

    function toggleInlineMorph(studioId, checked) {
        const st = getStudioState(studioId);
        st.showMorph = Boolean(checked);
        paintInlineStudioWidget(studioId);
    }

    function changeInlineScope(studioId, newScope) {
        runInlineStudioLookup(studioId, { scope: newScope });
    }

    function changeInlineVersion(studioId, newVer) {
        const st = getStudioState(studioId);
        st._userPickedVer = true;
        runInlineStudioLookup(studioId, { bibleVer: newVer });
    }

    function moreInlineResults(studioId) {
        const st = getStudioState(studioId);
        st.visibleOcc += 20;
        paintInlineStudioWidget(studioId);
    }

    function moreInlineStrongResults(studioId) {
        const st = getStudioState(studioId);
        st.visibleStrongOcc += 20;
        paintInlineStudioWidget(studioId);
    }

    // =========================================================================
    // 4. PESTAÑAS COMPLETAS EN 🔍 BÚSQUEDA GRAMATICAL (#herramientaGramatical)
    // =========================================================================
    const concState = {
        version: 'LBLA',
        scope: 'ALL',
        bookId: '',
        bookFilterPill: '',
        query: '',
        wholeWord: true,
        results: [],
        bookCounts: [],
        totalOccurrences: 0,
        pageSize: 50,
        visibleCount: 50,
        searching: false,
        initialized: false
    };

    async function runFullConcordanceSearch() {
        const statusEl = document.getElementById('ebiConcStatus');
        const resultsEl = document.getElementById('ebiConcResults');
        const distEl = document.getElementById('ebiConcBookDist');
        const q = (concState.query || '').trim();

        if (!q || q.length < 2) {
            if (statusEl) statusEl.innerHTML = 'Escribe al menos <strong>2 letras</strong> (ej. <em>gracia</em>, <em>fe</em>, <em>alma</em>, <em>en Cristo</em>) y pulsa <strong>Buscar</strong>.';
            if (distEl) distEl.innerHTML = '';
            if (resultsEl) resultsEl.innerHTML = '';
            return;
        }

        concState.searching = true;
        concState.bookFilterPill = '';
        concState.visibleCount = concState.pageSize;
        if (statusEl) statusEl.innerHTML = `⏳ Buscando «<strong>${escHtml(q)}</strong>» en <strong>${escHtml(concState.version)}</strong>…`;
        if (resultsEl) resultsEl.innerHTML = '';
        if (distEl) distEl.innerHTML = '';

        const res = await querySpanishConcordance({
            query: q,
            version: concState.version,
            scope: concState.scope,
            bookId: concState.bookId,
            wholeWord: concState.wholeWord
        });
        concState.searching = false;

        if (!res.ok) {
            if (statusEl) statusEl.innerHTML = `⚠️ ${escHtml(res.error)}`;
            return;
        }
        concState.results = res.results;
        concState.bookCounts = res.bookCounts;
        concState.totalOccurrences = res.totalOccurrences;
        renderFullConcordanceResults();
    }

    function renderFullConcordanceResults() {
        const statusEl = document.getElementById('ebiConcStatus');
        const distEl = document.getElementById('ebiConcBookDist');
        const resultsEl = document.getElementById('ebiConcResults');
        if (!statusEl || !resultsEl) return;

        const allMatches = concState.results;
        const filtered = concState.bookFilterPill
            ? allMatches.filter(m => m.entry.bookId === concState.bookFilterPill)
            : allMatches;

        const scopeLabel = concState.scope === 'AT' ? 'Antiguo Testamento'
            : (concState.scope === 'NT' ? 'Nuevo Testamento'
                : (concState.scope === 'BOOK' && concState.bookId
                    ? ((getBookCatalog().find(b => b.id === concState.bookId) || {}).display || concState.bookId)
                    : 'Toda la Biblia'));

        if (allMatches.length === 0) {
            statusEl.innerHTML = `Sin resultados para «<strong>${escHtml(concState.query)}</strong>» en <strong>${escHtml(concState.version)}</strong> (${escHtml(scopeLabel)}). ${concState.wholeWord ? 'Prueba desactivar <em>Palabra exacta</em> para buscar por raíz.' : ''}`;
            if (distEl) distEl.innerHTML = '';
            resultsEl.innerHTML = '';
            return;
        }

        statusEl.innerHTML = `✅ <strong>${concState.totalOccurrences.toLocaleString()}</strong> apariciones en <strong>${allMatches.length.toLocaleString()}</strong> versículos (<strong>${concState.bookCounts.length}</strong> ${concState.bookCounts.length === 1 ? 'libro' : 'libros'}) · Versión <strong>${escHtml(concState.version)}</strong> · Alcance: <strong>${escHtml(scopeLabel)}</strong>`;

        if (distEl) {
            if (concState.bookCounts.length > 1) {
                const pills = [
                    `<button type="button" class="ebi-conc-book-pill ${!concState.bookFilterPill ? 'active' : ''}" data-conc-book="">Todos (${allMatches.length})</button>`
                ].concat(
                    concState.bookCounts.slice(0, 28).map(bc =>
                        `<button type="button" class="ebi-conc-book-pill ${concState.bookFilterPill === bc.bookId ? 'active' : ''}" data-conc-book="${escHtml(bc.bookId)}">${escHtml(bc.display)} <span>${bc.occ}</span></button>`
                    )
                );
                distEl.innerHTML = `<div class="ebi-conc-dist-label">📚 Distribución por libro (clic para aislar):</div><div class="ebi-conc-dist-pills">${pills.join('')}</div>`;
            } else {
                distEl.innerHTML = '';
            }
        }

        const slice = filtered.slice(0, concState.visibleCount);
        const cardsHtml = slice.map((item, idx) => {
            const e = item.entry;
            const refFull = `${e.bookDisplay} ${e.chapter}:${e.verse}`;
            const hlText = highlightNormalized(e.text, concState.query, concState.wholeWord);
            const lkUrl = `https://logosklogos.com/interlinears/${e.testament}/${encodeURIComponent(e.abbrev)}/${e.chapter}`;

            return `
                <div class="ebi-conc-card" data-res-idx="${idx}">
                    <div class="ebi-conc-card-head">
                        <div class="ebi-conc-ref-wrap">
                            <strong class="ebi-conc-ref">${escHtml(refFull)}</strong>
                            <span class="ebi-conc-badge">${escHtml(concState.version)}</span>
                            <span class="ebi-conc-badge muted">${escHtml(e.testament)}</span>
                            ${item.occ > 1 ? `<span class="ebi-conc-badge accent">${item.occ}×</span>` : ''}
                        </div>
                        <div class="ebi-conc-card-actions">
                            <button type="button" class="ebi-conc-mini-btn" data-conc-strong-verse="${idx}" title="Ver códigos Strong y original griego/hebreo de este versículo">🏛️ Strong del verso</button>
                            <button type="button" class="ebi-conc-mini-btn" data-conc-copy="${idx}" title="Copiar cita y texto">📋 Copiar</button>
                            <select class="ebi-conc-send-sel" data-conc-send="${idx}" aria-label="Enviar versículo a un módulo">
                                <option value="">↗ Enviar a…</option>
                                <option value="mesa-morfologia">1. Morfología (9 Colores)</option>
                                <option value="mesa-markup">2. Estudio Markup (7 Lentes)</option>
                                <option value="mesa-herramientas">3. Fraseo DIALS</option>
                                <option value="mesa-arcing">4. Arqueo / Arcing</option>
                                <option value="mesa-diagramming">5. Diagramming</option>
                                <option value="mesa-pizarra">Pizarra Libre</option>
                                <option value="mesa-ai">7. Asistente IA</option>
                            </select>
                            <a class="ebi-conc-mini-btn" href="${lkUrl}" target="_blank" rel="noopener noreferrer" title="Abrir capítulo en LogosKlogos (Interlineal externo opcional)">🔗 Interlineal</a>
                        </div>
                    </div>
                    <div class="ebi-conc-verse-text">${hlText}</div>
                </div>
            `;
        }).join('');

        const remaining = filtered.length - slice.length;
        const moreBtn = remaining > 0
            ? `<div style="text-align:center;margin-top:14px;"><button type="button" id="ebiConcLoadMoreBtn" class="ebi-conc-btn primary">Mostrar más resultados (${Math.min(remaining, concState.pageSize)} de ${remaining} restantes)</button></div>`
            : '';

        resultsEl.innerHTML = cardsHtml + moreBtn;
        resultsEl._currentSlice = slice;
    }

    function sendConcordanceVerse(entry, targetTab, verOverride) {
        if (!entry || !targetTab) return;
        const ver = verOverride || concState.version || 'LBLA';
        const refFull = `${entry.bookDisplay} ${entry.chapter}:${entry.verse} (${ver})`;
        const rawText = `${entry.verse} ${entry.text}`;
        const payload = {
            ref: refFull,
            rawText,
            bibleMeta: {
                bookName: entry.bookDisplay,
                testament: entry.testament,
                abbrev: entry.abbrev,
                chapter: entry.chapter,
                vStart: entry.verse,
                vEnd: entry.verse,
                version: ver
            }
        };
        if (window.EBIWorkspaceBridge && typeof window.EBIWorkspaceBridge.sendPassage === 'function') {
            window.EBIWorkspaceBridge.sendPassage(targetTab, payload);
        }
    }

    // --- Pestaña 3: Strong Local (H#### / G#### + RV1909 + Diccionario) ---
    const strongTabState = {
        query: '',
        activeCode: '',
        activeMorph: '',
        taggedBibleId: '',
        lexId: '',
        subDict: 'ALL',
        showMorph: true,
        results: [],
        visibleCount: 40
    };

    function getActiveStrongTabConfig() {
        if (!strongTabState.taggedBibleId) strongTabState.taggedBibleId = getDefaultTaggedBibleId();
        if (!strongTabState.lexId) strongTabState.lexId = getDefaultLexiconId();
        return strongTabState;
    }

    function updateStrongTabMorphToggleVisibility() {
        const cfg = getActiveStrongTabConfig();
        const wrap = document.getElementById('ebiStrMorphToggleWrap');
        const chk = document.getElementById('ebiStrShowMorph');
        const bStore = taggedBibleCache.get(cfg.taggedBibleId);
        const entry = getTaggedBibleCatalog().find(x => x.id === cfg.taggedBibleId);
        const hasMorph = bStore ? bStore.hasMorph : Boolean(entry && entry.hasMorph);
        if (wrap) wrap.style.display = hasMorph ? 'inline-flex' : 'none';
        if (chk) chk.checked = Boolean(cfg.showMorph);
    }

    function selectStrongTabMorph(morphCode) {
        const cfg = getActiveStrongTabConfig();
        cfg.activeMorph = String(morphCode || '').trim();
        const box = document.getElementById('ebiStrMorphBox');
        if (!cfg.activeMorph) {
            if (box) box.innerHTML = '';
            renderFullStrongResults();
            return;
        }
        ensureMorphDictLoaded().then(() => {
            if (box) {
                box.innerHTML = renderInlineMorphCard(cfg.activeMorph, {
                    onClose: `EBIConcordance.selectStrongTabMorph('')`
                });
            }
            renderFullStrongResults();
        });
    }

    function changeStrongTabSubDict(subDict) {
        const cfg = getActiveStrongTabConfig();
        cfg.subDict = subDict || 'ALL';
        const defBox = document.getElementById('ebiStrDefBox');
        if (defBox && cfg.activeCode) {
            const pillsEl = defBox.querySelector('.ebi-str-pills-wrap');
            const pillsHtml = pillsEl ? pillsEl.outerHTML : '';
            defBox.innerHTML = pillsHtml + renderStrongDefinitionCard(cfg.activeCode, {
                compact: false,
                lexId: cfg.lexId,
                subDict: cfg.subDict,
                bibleId: cfg.taggedBibleId,
                onSubDictChange: (sd) => `EBIConcordance.changeStrongTabSubDict('${escHtml(sd)}')`
            });
        }
    }

    async function runFullStrongSearch(rawQuery, focusCode) {
        const cfg = getActiveStrongTabConfig();
        const statusEl = document.getElementById('ebiStrStatus');
        const defBox = document.getElementById('ebiStrDefBox');
        const morphBox = document.getElementById('ebiStrMorphBox');
        const resultsEl = document.getElementById('ebiStrResults');
        const q = String(rawQuery !== undefined ? rawQuery : cfg.query).trim();
        cfg.query = q;
        cfg.activeMorph = '';
        if (morphBox) morphBox.innerHTML = '';

        if (!q) {
            if (statusEl) statusEl.innerHTML = 'Escribe un código Strong (ej. <code>G4655</code>, <code>H5315</code>, <code>G3056</code>, <code>H776</code>) o una palabra en español (ej. <em>alma</em>, <em>tinieblas</em>, <em>gracia</em>).';
            if (defBox) defBox.innerHTML = '';
            if (resultsEl) resultsEl.innerHTML = '';
            return;
        }

        const preCode = normalizeStrongCode(q);
        if (preCode) {
            const needTest = preCode.startsWith('H') ? 'AT' : 'NT';
            if (!isTaggedCompatibleWithTestament(cfg.taggedBibleId, needTest)) {
                cfg.taggedBibleId = getRecommendedTaggedBibleId(needTest, null, { requireMorph: false });
                const bSel = document.getElementById('ebiStrBibleSelect');
                if (bSel && Array.from(bSel.options).some(o => o.value === cfg.taggedBibleId)) {
                    bSel.value = cfg.taggedBibleId;
                }
            }
        }
        const bibleEntry = getTaggedBibleCatalog().find(x => x.id === cfg.taggedBibleId);
        const lexEntry = getLexiconCatalog().find(x => x.id === cfg.lexId);
        if (statusEl) {
            statusEl.innerHTML = `⏳ Consultando <strong>${escHtml(bibleEntry ? bibleEntry.shortTitle : cfg.taggedBibleId)}</strong> + <strong>${escHtml(lexEntry ? lexEntry.shortTitle : cfg.lexId)}</strong>…`;
        }

        const res = await ensureStrongResources(cfg.taggedBibleId, cfg.lexId);
        if (!res.ok || !res.bibleStore) {
            if (statusEl) statusEl.innerHTML = `⚠️ ${escHtml(res.error || 'No se pudo cargar la Biblia seleccionada.')}`;
            return;
        }

        const bStore = res.bibleStore;
        updateStrongTabMorphToggleVisibility();
        cfg.visibleCount = 40;

        const defOpts = {
            compact: false,
            lexId: cfg.lexId,
            subDict: cfg.subDict,
            bibleId: cfg.taggedBibleId,
            onSubDictChange: (sd) => `EBIConcordance.changeStrongTabSubDict('${escHtml(sd)}')`
        };

        const code = normalizeStrongCode(q);
        if (code) {
            cfg.activeCode = code;
            const extQ = /[A-Za-z]$/.test(q) || /^H0*9\d{3}$/i.test(q) || /^G0*(?:[6-9]\d{3}|\d{5})$/i.test(q) ? normalizeExtendedStrongCode(q) : '';
            const list = bStore.byCodeIndex.get(code) || [];
            cfg.results = list;
            if (defBox) defBox.innerHTML = renderStrongDefinitionCard(code, Object.assign({}, defOpts, extQ ? { dStrong: extQ } : {}));
            if (statusEl) statusEl.innerHTML = `✅ Código <strong>${escHtml(code)}</strong> encontrado en <strong>${list.length.toLocaleString()}</strong> versículos (${escHtml(bStore.shortTitle)}).`;
            renderFullStrongResults();
            return;
        }

        const isHebQ = /[\u05D0-\u05EA]/.test(q);
        const qNorm = normSearch(isHebQ ? q.replace(/[\u0591-\u05C7]/g, '') : q);
        let re;
        try { re = isHebQ ? null : new RegExp(`(?<![a-z0-9_])${escapeRegex(qNorm)}(?![a-z0-9_])`, 'g'); } catch (e) { re = null; }
        const matchedVerses = [];
        const codeFreq = new Map();

        for (let i = 0; i < bStore.versesList.length; i++) {
            const v = bStore.versesList[i];
            if (!v.normClean.includes(qNorm)) continue;
            if (re) { re.lastIndex = 0; if (!re.test(v.normClean)) continue; }
            matchedVerses.push(v);

            for (let j = 0; j < v.tokens.length; j++) {
                const tok = v.tokens[j];
                if (!tok.strongs.length) continue;
                const sn = normSearch((tok.text || '') + ' ' + (tok.orig || '') + (/[\u05D0-\u05EA]/.test(tok.text || '') ? ' ' + String(tok.text || '').replace(/[\u0591-\u05C7]/g, '') : ''));
                const hit = re ? (re.lastIndex = 0, re.test(sn)) : sn.includes(qNorm);
                if (hit) {
                    for (let k = 0; k < tok.strongs.length; k++) {
                        const c = tok.strongs[k];
                        codeFreq.set(c, (codeFreq.get(c) || 0) + 1);
                    }
                }
            }
        }

        const topCodes = Array.from(codeFreq.entries()).sort((a, b) => b[1] - a[1]).slice(0, 12);
        const chosenCode = focusCode ? normalizeStrongCode(focusCode) : (topCodes[0] ? topCodes[0][0] : '');
        cfg.activeCode = chosenCode;
        cfg.results = matchedVerses;

        if (defBox) {
            const pillsHtml = topCodes.length ? `
                <div class="ebi-str-pills-wrap" style="margin-bottom:10px;">
                    <div class="ebi-conc-dist-label">🏛️ Códigos Strong asociados a «${escHtml(q)}» en ${escHtml(bStore.shortTitle)} (clic para inspeccionar):</div>
                    <div class="ebi-conc-dist-pills">
                        ${topCodes.map(([c, cnt]) => {
                            const { entry: d } = getLexiconEntryWithFallback(cfg.lexId, c);
                            return `<button type="button" class="ebi-conc-book-pill ${c === chosenCode ? 'active' : ''}" data-str-pick="${c}">${c}${d && d.lemma ? ` (${escHtml(d.lemma)})` : ''} <span>${cnt}×</span></button>`;
                        }).join('')}
                    </div>
                </div>
            ` : '';
            defBox.innerHTML = pillsHtml + (chosenCode ? renderStrongDefinitionCard(chosenCode, defOpts) : '');
        }

        if (statusEl) {
            statusEl.innerHTML = `✅ «<strong>${escHtml(q)}</strong>» aparece en <strong>${matchedVerses.length.toLocaleString()}</strong> versículos de ${escHtml(bStore.shortTitle)}.`;
        }
        renderFullStrongResults();
    }

    function renderFullStrongResults() {
        const cfg = getActiveStrongTabConfig();
        const resultsEl = document.getElementById('ebiStrResults');
        if (!resultsEl) return;
        const list = cfg.results;
        if (!list.length) {
            resultsEl.innerHTML = '<div class="ebi-conc-empty">No se encontraron versículos con ese criterio.</div>';
            return;
        }
        const bStore = taggedBibleCache.get(cfg.taggedBibleId);
        const bLabel = bStore ? bStore.shortTitle : cfg.taggedBibleId;
        const slice = list.slice(0, cfg.visibleCount);
        resultsEl._currentSlice = slice;

        const renderOpts = {
            showMorph: cfg.showMorph && Boolean(bStore && bStore.hasMorph),
            onStrongClick: (c) => `EBIConcordance.openStrongCode('${escHtml(c)}')`,
            onMorphClick: (m) => `EBIConcordance.selectStrongTabMorph('${escHtml(m)}')`
        };

        const cards = slice.map((v, idx) => {
            const refFull = `${v.bookDisplay} ${v.chapter}:${v.verse}`;
            const taggedHtml = renderTaggedVerseHtml(v, cfg.activeCode, cfg.activeMorph, renderOpts);
            const lkUrl = v.abbrev ? `https://logosklogos.com/interlinears/${v.testament}/${encodeURIComponent(v.abbrev)}/${v.chapter}` : '';
            const heRefHtml = v.heRef
                ? `<span class="ebi-heref-badge" title="Numeración en el Texto Masorético hebreo (difiere de la versificación española)">Heb. ${escHtml(v.heRef)}</span>`
                : '';
            return `
                <div class="ebi-conc-card">
                    <div class="ebi-conc-card-head">
                        <div class="ebi-conc-ref-wrap">
                            <strong class="ebi-conc-ref">${escHtml(refFull)}</strong>
                            ${heRefHtml}
                            <span class="ebi-conc-badge">${escHtml(bLabel)}</span>
                            <span class="ebi-conc-badge muted">${escHtml(v.testament)}</span>
                        </div>
                        <div class="ebi-conc-card-actions">
                            <button type="button" class="ebi-conc-mini-btn" data-str-copy="${idx}">📋 Copiar</button>
                            <select class="ebi-conc-send-sel" data-str-send="${idx}" aria-label="Enviar versículo a un módulo">
                                <option value="">↗ Enviar a…</option>
                                <option value="mesa-morfologia">1. Morfología (9 Colores)</option>
                                <option value="mesa-markup">2. Estudio Markup (7 Lentes)</option>
                                <option value="mesa-herramientas">3. Fraseo DIALS</option>
                                <option value="mesa-arcing">4. Arqueo / Arcing</option>
                                <option value="mesa-diagramming">5. Diagramming</option>
                                <option value="mesa-pizarra">Pizarra Libre</option>
                                <option value="mesa-ai">7. Asistente IA</option>
                            </select>
                            ${lkUrl ? `<a class="ebi-conc-mini-btn" href="${lkUrl}" target="_blank" rel="noopener noreferrer" title="Abrir en LogosKlogos externo">🔗 Interlineal</a>` : ''}
                        </div>
                    </div>
                    <div class="ebi-conc-verse-text ${v.isRtl ? 'ebi-rtl-verse' : ''}" ${v.isRtl ? 'dir="rtl" lang="he"' : ''}>${taggedHtml}</div>
                </div>
            `;
        }).join('');

        const rem = list.length - slice.length;
        const moreBtn = rem > 0
            ? `<div style="text-align:center;margin-top:14px;"><button type="button" id="ebiStrLoadMoreBtn" class="ebi-conc-btn primary">Mostrar más versículos (${Math.min(rem, 40)} de ${rem} restantes)</button></div>`
            : '';

        resultsEl.innerHTML = cards + moreBtn;
    }

    // =========================================================================
    // 5. DECODIFICADOR DE NOMENCLATURA MORFOLÓGICA (GRIEGO ROBINSON + HEBREO)
    // =========================================================================
    const GREEK_POS = {
        N: { label: 'Sustantivo (Noun)', emoji: '🔴', ebi: 'Sustantivo' },
        V: { label: 'Verbo (Verb)', emoji: '🟢', ebi: 'Verbo' },
        A: { label: 'Adjetivo (Adjective)', emoji: '🩷', ebi: 'Adjetivo' },
        T: { label: 'Artículo Definido (Article)', emoji: '🟠', ebi: 'Determinante / Artículo' },
        P: { label: 'Pronombre Personal', emoji: '🟣', ebi: 'Pronombre' },
        R: { label: 'Pronombre Relativo', emoji: '🟣', ebi: 'Pronombre Relativo' },
        D: { label: 'Pronombre Demostrativo', emoji: '🟣', ebi: 'Pronombre / Determinante' },
        I: { label: 'Pronombre Interrogativo', emoji: '🟣', ebi: 'Pronombre' },
        X: { label: 'Pronombre Indefinido', emoji: '🟣', ebi: 'Pronombre' },
        F: { label: 'Pronombre Reflexivo', emoji: '🟣', ebi: 'Pronombre' },
        C: { label: 'Pronombre Recíproco', emoji: '🟣', ebi: 'Pronombre' },
        S: { label: 'Pronombre Posesivo', emoji: '🟣', ebi: 'Pronombre' },
        K: { label: 'Pronombre Correlativo', emoji: '🟣', ebi: 'Pronombre' },
        Q: { label: 'Interrogativo / Correlativo', emoji: '🟣', ebi: 'Pronombre' },
        PREP: { label: 'Preposición', emoji: '🟡', ebi: 'Preposición' },
        CONJ: { label: 'Conjunción', emoji: '🩶', ebi: 'Adverbio / Conjunción' },
        ADV: { label: 'Adverbio', emoji: '🩶', ebi: 'Adverbio' },
        PRT: { label: 'Partícula', emoji: '🔮', ebi: 'Secundario / Partícula' },
        INJ: { label: 'Interjección', emoji: '🔮', ebi: 'Secundario / Interjección' },
        COND: { label: 'Partícula Condicional', emoji: '🩶', ebi: 'Conjunción' },
        HEB: { label: 'Término Hebreo transliterado', emoji: '🔮', ebi: 'Secundario' },
        ARAM: { label: 'Término Arameo transliterado', emoji: '🔮', ebi: 'Secundario' }
    };

    const GREEK_TENSE = {
        P: ['Presente', 'Aspecto imperfectivo/continuo: acción en curso, habitual o repetida.'],
        I: ['Imperfecto', 'Acción continua o repetida en tiempo pasado.'],
        F: ['Futuro', 'Acción que ocurrirá o expectativa futura.'],
        A: ['Aoristo', 'Aspecto perfectivo/puntual: contempla la acción como un todo completo sin enfatizar su duración.'],
        R: ['Perfecto', 'Acción completada en el pasado cuyos efectos o estado permanecen en el presente.'],
        L: ['Pluscuamperfecto', 'Acción completada en el pasado con resultados en un punto pasado.'],
        X: ['Perfecto', 'Acción completada en el pasado cuyos efectos o estado permanecen en el presente.'],
        Y: ['Pluscuamperfecto', 'Acción completada en el pasado con resultados en un punto pasado.'],
        '2P': ['Segundo Presente', 'Forma temática/irregular de Presente; mismo valor aspectual.'],
        '2A': ['Segundo Aoristo', 'Mismo valor aspectual que el Aoristo (raíz irregular).'],
        '2F': ['Segundo Futuro', 'Forma irregular de Futuro; mismo valor temporal.'],
        '2R': ['Segundo Perfecto', 'Mismo valor que el Perfecto (raíz irregular).'],
        '2L': ['Segundo Pluscuamperfecto', 'Mismo valor que el Pluscuamperfecto (raíz irregular).'],
        '2X': ['Segundo Perfecto', 'Mismo valor que el Perfecto.'],
        '2Y': ['Segundo Pluscuamperfecto', 'Mismo valor que el Pluscuamperfecto.']
    };

    const GREEK_VOICE = {
        A: ['Activa', 'El sujeto realiza la acción del verbo.'],
        M: ['Media', 'El sujeto participa con interés propio o reflexivo en la acción.'],
        P: ['Pasiva', 'El sujeto recibe la acción (frecuentemente «pasivo divino»).'],
        E: ['Media o Pasiva', 'Misma forma morfológica; el contexto define.'],
        D: ['Deponente Media', 'Forma media con significado activo.'],
        O: ['Deponente Pasiva', 'Forma pasiva con significado activo.'],
        N: ['Deponente Media/Pasiva', 'Forma media/pasiva con significado activo.'],
        Q: ['Impersonal Activa', 'Verbo impersonal (ej. δεῖ «es necesario»).']
    };

    const GREEK_MOOD = {
        I: ['Indicativo', 'Modo de la realidad o afirmación factual (base de la doctrina).'],
        S: ['Subjuntivo', 'Modo de la probabilidad, propósito (ἵνα) o condición eventual.'],
        O: ['Optativo', 'Modo del deseo ferviente o posibilidad remota.'],
        M: ['Imperativo', 'Modo del mandato, exhortación o súplica (Lente 4: Mandatos+).'],
        N: ['Infinitivo', 'Verbo sustantivado sin persona ni número (Propósito / Resultado / Contenido).'],
        P: ['Participio', 'Adjetivo verbal: indica manera, medio, causa, tiempo o atributo.']
    };

    const GREEK_CASE = {
        N: ['Nominativo', 'Sujeto de la oración o predicado nominal.'],
        G: ['Genitivo', 'Posesión, origen, descripción, agente o relación («de…» — 19 Genitivos en DIALS).'],
        D: ['Dativo', 'Objeto indirecto, instrumento/medio («con/por»), esfera («en») o ventaja.'],
        A: ['Acusativo', 'Objeto directo de la acción, dirección o medida.'],
        V: ['Vocativo', 'Llamamiento o invocación directa («Señor», «hermanos»).']
    };

    const GREEK_NUM = { S: 'Singular', P: 'Plural' };
    const GREEK_GEN = { M: 'Masculino', F: 'Femenino', N: 'Neutro' };
    const GREEK_EXTRA = {
        C: ['Comparativo', 'Grado comparativo (más… que).'],
        S: ['Superlativo', 'Grado superlativo (el más…).'],
        N: ['Negativa', 'Partícula o adverbio de negación (οὐ / μή).'],
        I: ['Interrogativa', 'Introduce una pregunta.'],
        K: ['Crasis', 'Fusión de dos palabras (ej. κἀγώ = καί + ἐγώ).'],
        ATT: ['Forma Ática', 'Variante dialectal del griego ático.'],
        ABB: ['Abreviada', 'Forma abreviada.'],
        P: ['Persona / Enclítica', 'Nombre de persona (TAGNT) o forma enclítica/partícula (RMAC).'],
        L: ['Lugar (Topónimo)', 'Nombre propio de lugar geográfico (TAGNT).'],
        T: ['Título / Epíteto', 'Título honorífico, oficio o epíteto (TAGNT).'],
        LG: ['Gentilicio / Pueblo', 'Pueblo, región o habitante de un lugar (TAGNT).'],
        PG: ['Grupo / Linaje', 'Colectivo o descendencia asociada a una persona (TAGNT).'],
        LI: ['Letra indeclinable', 'Letra del alfabeto usada como sustantivo indeclinable.'],
        PRI: ['Nombre propio indeclinable', 'Nombre propio sin flexión de caso.'],
        NUI: ['Numeral indeclinable', 'Número cardinal indeclinable.'],
        OI: ['Préstamo indeclinable', 'Sustantivo extranjero/semítico indeclinable.'],
        ARAM: ['Forma Aramea', 'Término o flexión aramea transliterada en el NT.'],
        HEB: ['Forma Hebrea', 'Término o flexión hebrea transliterada en el NT.']
    };

    const HEBREW_BINYAN = {
        q: ['Qal', 'Voz activa simple (acción básica de la raíz).'],
        N: ['Nifal', 'Voz pasiva o reflexiva simple.'],
        p: ['Piel', 'Voz activa intensiva o factitiva (causa un estado).'],
        P: ['Pual', 'Voz pasiva intensiva (pasiva del Piel).'],
        h: ['Hifil', 'Voz activa causativa (hacer que otro realice la acción).'],
        H: ['Hofal', 'Voz pasiva causativa (pasiva del Hifil).'],
        t: ['Hitpael', 'Voz reflexiva o recíproca intensiva.'],
        v: ['Hishtafel', 'Voz reflexiva especial (raíz שׁחה «postrarse / adorar»).'],
        u: ['Hotpaal', 'Voz pasiva del Hitpael (pasiva reflexiva).'],
        D: ['Nitpael', 'Voz mixta Nifal + Hitpael (pasiva / reflexiva).'],
        c: ['Tifil', 'Forma verbal secundaria poco frecuente con prefijo ת-.']
    };

    const ARAMAIC_BINYAN = {
        q: ['Peal', 'Voz activa simple en arameo bíblico (equiv. a Qal).'],
        Q: ['Peil', 'Voz pasiva simple del Peal en arameo.'],
        p: ['Pael', 'Voz activa intensiva en arameo (equiv. a Piel).'],
        P: ['Itpaal / Hitpaal', 'Voz reflexiva o pasiva intensiva en arameo.'],
        M: ['Hitpaal', 'Voz reflexiva intensiva en arameo (prefijo הת- / מת-).'],
        h: ['Hafel', 'Voz activa causativa en arameo (equiv. a Hifil).'],
        H: ['Hofal', 'Voz pasiva causativa en arameo.'],
        a: ['Afel', 'Voz activa causativa aramea con prefijo א-.'],
        u: ['Hitpeel', 'Voz pasiva o reflexiva del Peal en arameo.'],
        i: ['Itpeel', 'Voz pasiva o reflexiva aramea con prefijo את-.'],
        e: ['Shafel', 'Voz causativa aramea con prefijo שׁ-.'],
        v: ['Hishtafal', 'Voz pasiva o reflexiva del Shafel en arameo.']
    };

    const HEBREW_CONJ = {
        p: ['Perfecto (Qatal)', 'Acción completa / vista como totalidad.'],
        i: ['Imperfecto (Yiqtol)', 'Acción incompleta, habitual, futura o modal.'],
        w: ['Wayyiqtol (Imperfecto consecutivo)', 'Narrativa secuencial en pasado («y sucedió…»).'],
        q: ['Weqatal (Perfecto consecutivo)', 'Secuencia futura, instructiva o de resultado.'],
        v: ['Imperativo', 'Mandato o petición directa.'],
        a: ['Infinitivo Absoluto', 'Precede al verbo finito para dar énfasis intenso.'],
        c: ['Infinitivo Constructo', 'Equivalente al infinitivo con preposiciones (לְ, בְּ, כְּ).'],
        r: ['Participio Activo', 'Acción continua, atributiva o sustantivada.'],
        s: ['Participio Pasivo', 'Estado resultante («bendito», «escrito»).'],
        j: ['Yusivo', 'Deseo o mandato indirecto.'],
        u: ['Imperfecto modal / volitivo', 'Expresa propósito, deseo o resultado tras conjunción («para que / que…»).'],
        h: ['Cohortativo', 'Resolución o invitación en 1.ª persona.']
    };

    const TAHOT_GEN = { m: 'Masculino', f: 'Femenino', b: 'Común (ambos géneros)', c: 'Común' };
    const TAHOT_NUM = { s: 'Singular', p: 'Plural', d: 'Dual' };
    const TAHOT_STATE = {
        a: ['Absoluto', 'Forma independiente estándar.'],
        c: ['Constructo («…de»)', 'Ligado al término siguiente en cadena genitiva.'],
        d: ['Determinado / Enfático', 'Forma determinada en arameo bíblico (sufijo -א).']
    };
    const TAHOT_PARTICLES = {
        Td: { label: 'Artículo definido (הַ)', ebi: '🟠 Determinante', catId: 'determinante', note: 'Prefijo de determinación («el / la / los / las»).' },
        Ta: { label: 'Artículo determinado arameo (-א)', ebi: '🟠 Determinante', catId: 'determinante', note: 'Sufijo de estado enfático/determinado en arameo.' },
        To: { label: 'Marca de objeto directo (אֵת)', ebi: '🔮 Secundario', catId: 'secundario', note: 'Señala objeto directo definido; normalmente no se traduce.' },
        Tc: { label: 'Partícula conjuntiva', ebi: '🩶 Adverbio / Conjunción', catId: 'adverbio', note: 'Conjunción subordinante (כִּי, אִם, פֶּן).' },
        Tn: { label: 'Partícula de negación', ebi: '🩶 Adverbio / Conjunción', catId: 'adverbio', note: 'Negación verbal o nominal (לֹא, אַל, לָא).' },
        Tr: { label: 'Partícula relativa (אֲשֶׁר / דִּי)', ebi: '🟣 Pronombre', catId: 'pronombre', note: 'Introduce cláusula relativa («que / el cual / quien»).' },
        Tm: { label: 'Demostrativo', ebi: '🟠 Determinante', catId: 'determinante', note: 'Pronombre o determinante demostrativo (זֶה, זֹאת, אֵלֶּה, דְּנָה).' },
        Tj: { label: 'Interjección / Partícula enfática', ebi: '🔮 Secundario', catId: 'secundario', note: 'Énfasis, atención o ruego (הִנֵּה, נָא, אַף, הֵא).' },
        Ti: { label: 'Partícula interrogativa', ebi: '🔮 Secundario', catId: 'secundario', note: 'Introduce pregunta directa o indirecta (הֲ, אַיֵּה).' }
    };

    function decodeTahotMorpheme(lang, seg) {
        if (!seg) return null;
        if (seg === 'C') {
            return { catId: 'adverbio', prio: 1, title: 'Conjunción (וְ)', rows: [{ token: 'C', field: 'Prefijo / Conjunción', value: 'Conjunción copulativa (וְ)', note: 'Une palabras o cláusulas («y / pero»). Color EBI: 🩶 Adverbio / Conjunción' }] };
        }
        if (seg === 'c') {
            return { catId: 'adverbio', prio: 1, title: 'Vav consecutivo (וַ/וְ)', rows: [{ token: 'c', field: 'Prefijo verbal', value: 'Vav consecutivo / conversivo', note: 'Encadena narrativa secuencial (Wayyiqtol / Weqatal).' }] };
        }
        if (seg === 'D') {
            return { catId: 'adverbio', prio: 4, title: 'Adverbio', rows: [{ token: 'D', field: 'Categoría', value: 'Adverbio', note: 'Color EBI sugerido: 🩶 Adverbio / Conjunción' }] };
        }
        if (seg === 'R') {
            return { catId: 'preposicion', prio: 2, title: 'Preposición', rows: [{ token: 'R', field: 'Preposición', value: 'Preposición', note: 'Color EBI sugerido: 🟡 Preposición' }] };
        }
        if (seg === 'Rd') {
            return { catId: 'preposicion', prio: 2, title: 'Preposición + Artículo/Det.', rows: [{ token: 'Rd', field: 'Preposición', value: 'Preposición con artículo / determinación', note: 'Preposición fusionada con artículo definido o pronombre sufijado. Color EBI: 🟡 Preposición' }] };
        }
        if (TAHOT_PARTICLES[seg]) {
            const p = TAHOT_PARTICLES[seg];
            const prio = (seg === 'Td' || seg === 'Ta') ? 1 : 3;
            return { catId: p.catId, prio, title: p.label, rows: [{ token: seg, field: (seg === 'Td' || seg === 'Ta') ? 'Determinante' : 'Partícula', value: p.label, note: `${p.note} Color EBI sugerido: ${p.ebi}` }] };
        }
        if (seg === 'Pi') {
            return { catId: 'pronombre', prio: 5, title: 'Pronombre interrogativo', rows: [{ token: 'Pi', field: 'Categoría', value: 'Pronombre interrogativo', note: 'Color EBI sugerido: 🟣 Pronombre' }] };
        }
        if (seg.startsWith('Pp') && seg.length === 5 && /[123]/.test(seg[2]) && TAHOT_GEN[seg[3]] && TAHOT_NUM[seg[4]]) {
            const per = `${seg[2]}.ª persona`;
            const gen = TAHOT_GEN[seg[3]];
            const num = TAHOT_NUM[seg[4]];
            return {
                catId: 'pronombre', prio: 5,
                title: `Pronombre personal (${per} ${gen} ${num})`,
                rows: [
                    { token: 'Pp', field: 'Categoría', value: 'Pronombre personal', note: 'Color EBI sugerido: 🟣 Pronombre' },
                    { token: seg[2], field: 'Persona', value: per, note: '' },
                    { token: seg[3], field: 'Género', value: gen, note: '' },
                    { token: seg[4], field: 'Número', value: num, note: '' }
                ]
            };
        }
        if (seg === 'Sd') {
            return { catId: 'secundario', prio: 0, title: 'He direccional (-ָה)', rows: [{ token: 'Sd', field: 'Sufijo', value: 'He direccional / locativo (-ָה)', note: 'Indica dirección o movimiento «hacia…».' }] };
        }
        if (seg === 'Sh') {
            return { catId: 'secundario', prio: 0, title: 'He paragógico', rows: [{ token: 'Sh', field: 'Sufijo', value: 'He paragógico (-ָה)', note: 'Matiz enfático o volitivo en imperativos/cohortativos.' }] };
        }
        if (seg === 'Sn') {
            return { catId: 'secundario', prio: 0, title: 'Nun paragógico (-וּן)', rows: [{ token: 'Sn', field: 'Sufijo', value: 'Nun paragógico (-וּן)', note: 'Terminación enfática o arcaica en imperfecto plural.' }] };
        }
        if (seg.startsWith('Sp') && seg.length === 5 && /[123]/.test(seg[2]) && TAHOT_GEN[seg[3]] && TAHOT_NUM[seg[4]]) {
            const per = `${seg[2]}.ª pers.`;
            const gen = TAHOT_GEN[seg[3]];
            const num = TAHOT_NUM[seg[4]];
            return {
                catId: 'pronombre', prio: 2,
                title: `Sufijo pronominal (${per} ${gen} ${num})`,
                rows: [{ token: seg, field: 'Sufijo pronominal', value: `${seg[2]}.ª persona · ${gen} · ${num}`, note: 'Posesivo en sustantivo, objeto en verbo o término en preposición (🟣 Pronombre).' }]
            };
        }
        if (seg.startsWith('N')) {
            const npMap = {
                Npm: ['Nombre propio (persona / masc.)', 'Nombre propio personal o gentilicio masculino.'],
                Npf: ['Nombre propio (persona / fem.)', 'Nombre propio personal femenino.'],
                Npl: ['Nombre propio (lugar)', 'Topónimo / nombre geográfico.'],
                Npt: ['Nombre propio (divino / título / mes)', 'Nombre divino (YHWH / Adonai) o nombre propio especial.']
            };
            if (npMap[seg]) {
                return {
                    catId: 'sustantivo', prio: 7,
                    title: npMap[seg][0],
                    rows: [{ token: seg, field: 'Categoría', value: npMap[seg][0], note: `${npMap[seg][1]} Color EBI sugerido: 🔴 Sustantivo` }]
                };
            }
            const subMap = { c: 'Sustantivo Común', g: 'Gentilicio', t: 'Sustantivo / Título' };
            if (seg.length === 5 && subMap[seg[1]] && TAHOT_GEN[seg[2]] && TAHOT_NUM[seg[3]] && TAHOT_STATE[seg[4]]) {
                const sub = subMap[seg[1]];
                const gen = TAHOT_GEN[seg[2]];
                const num = TAHOT_NUM[seg[3]];
                const st = TAHOT_STATE[seg[4]];
                return {
                    catId: 'sustantivo', prio: 7,
                    title: `${sub} (${gen} · ${num} · ${st[0]})`,
                    rows: [
                        { token: seg.slice(0, 2), field: 'Categoría', value: sub, note: 'Color EBI sugerido: 🔴 Sustantivo' },
                        { token: seg[2], field: 'Género', value: gen, note: '' },
                        { token: seg[3], field: 'Número', value: num, note: '' },
                        { token: seg[4], field: 'Estado', value: st[0], note: st[1] }
                    ]
                };
            }
            return null;
        }
        if (seg.startsWith('A')) {
            const subMap = { a: 'Adjetivo calificativo', c: 'Numeral cardinal / cuantificador', o: 'Numeral ordinal' };
            if (seg.length === 5 && subMap[seg[1]] && TAHOT_GEN[seg[2]] && TAHOT_NUM[seg[3]] && TAHOT_STATE[seg[4]]) {
                const sub = subMap[seg[1]];
                const gen = TAHOT_GEN[seg[2]];
                const num = TAHOT_NUM[seg[3]];
                const st = TAHOT_STATE[seg[4]];
                return {
                    catId: 'adjetivo', prio: 6,
                    title: `${sub} (${gen} · ${num} · ${st[0]})`,
                    rows: [
                        { token: seg.slice(0, 2), field: 'Categoría', value: sub, note: 'Color EBI sugerido: 🩷 Adjetivo' },
                        { token: seg[2], field: 'Género', value: gen, note: '' },
                        { token: seg[3], field: 'Número', value: num, note: '' },
                        { token: seg[4], field: 'Estado', value: st[0], note: st[1] }
                    ]
                };
            }
            return null;
        }
        if (seg.startsWith('V')) {
            const bMap = (lang === 'A') ? ARAMAIC_BINYAN : HEBREW_BINYAN;
            const bInfo = bMap[seg[1]];
            if (!bInfo) return null;
            if (seg.length === 4 && (seg.slice(2) === 'aa' || seg.slice(2) === 'cc')) {
                const isAbs = seg[2] === 'a';
                const cInfo = isAbs ? HEBREW_CONJ.a : HEBREW_CONJ.c;
                return {
                    catId: 'verbo', prio: 8,
                    title: `Verbo ${bInfo[0]} · ${cInfo[0]}`,
                    rows: [
                        { token: 'V', field: 'Categoría', value: lang === 'A' ? 'Verbo Arameo' : 'Verbo Hebreo', note: 'Color EBI sugerido: 🟢 Verbo' },
                        { token: seg[1], field: 'Binyan (Tronco)', value: bInfo[0], note: bInfo[1] },
                        { token: seg.slice(2), field: 'Forma', value: cInfo[0], note: cInfo[1] }
                    ]
                };
            }
            if (seg.length === 6) {
                const conjCh = seg[2];
                const isCohort = (conjCh === 'c');
                const cInfo = isCohort ? HEBREW_CONJ.h : HEBREW_CONJ[conjCh];
                if (!cInfo) return null;
                if (conjCh === 'r' || conjCh === 's') {
                    if (!TAHOT_GEN[seg[3]] || !TAHOT_NUM[seg[4]] || !TAHOT_STATE[seg[5]]) return null;
                    const gen = TAHOT_GEN[seg[3]];
                    const num = TAHOT_NUM[seg[4]];
                    const st = TAHOT_STATE[seg[5]];
                    return {
                        catId: 'verbo', prio: 8,
                        title: `Verbo ${bInfo[0]} · ${cInfo[0]} (${gen} · ${num} · ${st[0]})`,
                        rows: [
                            { token: 'V', field: 'Categoría', value: lang === 'A' ? 'Verbo Arameo (Participio)' : 'Verbo Hebreo (Participio)', note: 'Color EBI sugerido: 🟢 Verbo' },
                            { token: seg[1], field: 'Binyan (Tronco)', value: bInfo[0], note: bInfo[1] },
                            { token: conjCh, field: 'Conjugación', value: cInfo[0], note: cInfo[1] },
                            { token: seg[3], field: 'Género', value: gen, note: '' },
                            { token: seg[4], field: 'Número', value: num, note: '' },
                            { token: seg[5], field: 'Estado', value: st[0], note: st[1] }
                        ]
                    };
                }
                if (!/[123]/.test(seg[3]) || !TAHOT_GEN[seg[4]] || !TAHOT_NUM[seg[5]]) return null;
                const per = `${seg[3]}.ª persona`;
                const gen = TAHOT_GEN[seg[4]];
                const num = TAHOT_NUM[seg[5]];
                return {
                    catId: 'verbo', prio: 8,
                    title: `Verbo ${bInfo[0]} · ${cInfo[0]} (${seg[3]}${seg[4]}${seg[5]})`,
                    rows: [
                        { token: 'V', field: 'Categoría', value: lang === 'A' ? 'Verbo Arameo' : 'Verbo Hebreo', note: 'Color EBI sugerido: 🟢 Verbo' },
                        { token: seg[1], field: 'Binyan (Tronco)', value: bInfo[0], note: bInfo[1] },
                        { token: conjCh, field: 'Conjugación', value: cInfo[0], note: cInfo[1] },
                        { token: seg[3], field: 'Persona', value: per, note: '' },
                        { token: seg[4], field: 'Género', value: gen, note: '' },
                        { token: seg[5], field: 'Número', value: num, note: '' }
                    ]
                };
            }
            return null;
        }
        return null;
    }

    function decodeTahotMorphCode(origRaw) {
        if (!/^[HA][A-Za-z0-9/]+$/.test(origRaw) || origRaw.length < 2 || origRaw.includes('-')) return null;
        const lang = origRaw[0];
        const body = origRaw.slice(1);
        const segs = body.split(/\/+/).filter(Boolean);
        if (!segs.length) return null;

        const parsedSegs = [];
        for (let i = 0; i < segs.length; i++) {
            const ps = decodeTahotMorpheme(lang, segs[i]);
            if (!ps) return null;
            parsedSegs.push(ps);
        }

        const langLabel = lang === 'A' ? 'Arameo Bíblico (AT · TAHOT / ETCBC)' : 'Hebreo Bíblico (AT · TAHOT / ETCBC)';
        const rows = [
            { token: lang, field: 'Idioma', value: lang === 'A' ? 'Arameo Bíblico (AT)' : 'Hebreo Bíblico (AT)', note: 'Esquema nativo TAHOT / ETCBC / OpenScriptures.' }
        ];
        let best = parsedSegs[0];
        parsedSegs.forEach(ps => {
            if (ps.prio > best.prio) best = ps;
            ps.rows.forEach(r => rows.push(r));
        });

        const summary = parsedSegs.map(ps => ps.title).join(' + ');
        return {
            valid: true,
            code: origRaw,
            lang: langLabel,
            ebiCat: best ? best.catId : '',
            summary,
            rows
        };
    }

    function parseCaseNumGen(seg, rows) {
        const c = seg[0], n = seg[1], g = seg[2];
        if (c && GREEK_CASE[c]) rows.push({ token: c, field: 'Caso', value: GREEK_CASE[c][0], note: GREEK_CASE[c][1] });
        if (n && GREEK_NUM[n]) rows.push({ token: n, field: 'Número', value: GREEK_NUM[n], note: n === 'S' ? 'Uno solo' : 'Varios / colectivo' });
        if (g && GREEK_GEN[g]) rows.push({ token: g, field: 'Género gramatical', value: GREEK_GEN[g], note: 'Concordancia gramatical en griego.' });
    }

    function inferEbiColorFromText(descText) {
        const t = normSearch(descText);
        if (t.includes('verbo') || t.includes('participio')) return '🟢 Verbo';
        if (t.includes('sustantivo') || t.includes('nombre')) return '🔴 Sustantivo';
        if (t.includes('adjetivo')) return '🩷 Adjetivo';
        if (t.includes('pronombre')) return '🟣 Pronombre';
        if (t.includes('articulo') || t.includes('determinante')) return '🟠 Determinante';
        if (t.includes('preposicion')) return '🟡 Preposición';
        if (t.includes('conjuncion') || t.includes('adverbio')) return '🩶 Adverbio / Conjunción';
        return '';
    }

    function parseMorphDictEntryToResult(code, rec, dictShortTitle) {
        const schemeLabels = {
            RMAC: 'Griego Koiné (RMAC · Robinson)',
            AF_HEB: 'Hebreo Bíblico (Andersen-Forbes)',
            GR_COMPACT: 'Griego Compacto (RV60+)'
        };
        const schemeName = schemeLabels[rec.s] || rec.s || 'Diccionario Morfológico';
        const rawDesc = String(rec.d || '').trim();
        const rows = [];

        if (rawDesc.includes('\n') && rawDesc.includes(':')) {
            const lines = rawDesc.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
            lines.forEach((line, idx) => {
                const col = line.indexOf(':');
                if (col > 0) {
                    const field = line.slice(0, col).trim();
                    const value = line.slice(col + 1).trim();
                    const colorNote = (idx === 0 || (idx === 1 && /^opci[oó]n\s+1/i.test(field))) ? inferEbiColorFromText(value) : '';
                    rows.push({ token: code, field, value, note: colorNote ? `Color EBI sugerido: ${colorNote}` : '' });
                } else {
                    const isDualHeader = /^an[aá]lisis\s+dual/i.test(line);
                    rows.push({ token: code, field: isDualHeader ? 'Ambigüedad (~)' : 'Rasgo', value: line, note: '' });
                }
            });
        } else {
            const parts = rawDesc.split(/,\s*/).map(p => p.trim()).filter(Boolean);
            const fieldGuesses = ['Categoría', 'Subtipo / Binyan', 'Voz / Rasgo', 'Tiempo / Caso', 'Número', 'Género', 'Persona / Estado', 'Determinación'];
            parts.forEach((p, idx) => {
                const colorNote = (idx === 0) ? inferEbiColorFromText(p) : '';
                rows.push({
                    token: code,
                    field: fieldGuesses[idx] || `Rasgo ${idx + 1}`,
                    value: p.charAt(0).toUpperCase() + p.slice(1),
                    note: colorNote ? `Color EBI sugerido: ${colorNote}` : ''
                });
            });
        }

        const summary = rows.map(r => r.value).join(' · ') || rawDesc;
        return {
            valid: true,
            code,
            lang: `${schemeName}${dictShortTitle ? ' · ' + dictShortTitle : ''}`,
            summary,
            rows,
            fromDict: true
        };
    }

    function lookupInLoadedMorphDicts(origRaw, preferredDictId, exactOnly) {
        const candidates = [];
        if (preferredDictId && morphDictCache.has(preferredDictId)) {
            candidates.push(morphDictCache.get(preferredDictId));
        }
        for (const [, st] of morphDictCache.entries()) {
            if (!candidates.includes(st)) candidates.push(st);
        }
        const up = origRaw.toUpperCase();
        for (let i = 0; i < candidates.length; i++) {
            const st = candidates[i];
            if (st.exactMap.has(origRaw)) {
                return parseMorphDictEntryToResult(origRaw, st.exactMap.get(origRaw), st.shortTitle);
            }
            if (!exactOnly && st.upperMap.has(up)) {
                const hit = st.upperMap.get(up);
                return parseMorphDictEntryToResult(hit.key, hit.rec, st.shortTitle);
            }
        }
        return null;
    }

    function decodeMorphCode(rawInput, preferredDictId) {
        const origRaw = String(rawInput || '').trim();
        const clean = origRaw.toUpperCase().replace(/\s+/g, '');
        if (!clean) return null;

        // 1. Coincidencia EXACTA en diccionarios morfológicos cargados (CAMR_AF: RMAC / Andersen-Forbes)
        if (preferredDictId !== '__ALGO__') {
            const exactHit = lookupInLoadedMorphDicts(origRaw, preferredDictId, true);
            if (exactHit) return exactHit;
        }

        // 2. Decodificador nativo TAHOT / ETCBC / OpenScriptures (Hebreo H... y Arameo A..., simple y compuesto)
        const tahotHit = decodeTahotMorphCode(origRaw);
        if (tahotHit) return tahotHit;

        // 3. Respaldo insensible a mayúsculas en diccionarios morfológicos cargados (CAMR_AF)
        if (preferredDictId !== '__ALGO__') {
            const upperHit = lookupInLoadedMorphDicts(origRaw, preferredDictId, false);
            if (upperHit) return upperHit;
        }

        // 3b. Operador de análisis dual (~) de RV1960+ NT (ej. P~RI-ASN, VPAI2P~VPAM2P)
        if (origRaw.includes('~')) {
            const altCodes = origRaw.split('~').map(x => x.trim()).filter(Boolean);
            if (altCodes.length >= 2) {
                const decodedAlts = altCodes.map(ac => decodeMorphCode(ac, preferredDictId)).filter(r => r && r.valid);
                if (decodedAlts.length) {
                    const rows = [{ token: origRaw, field: 'Ambigüedad (~)', value: 'Análisis dual (el texto griego admite dos análisis morfológicos)', note: '' }];
                    decodedAlts.forEach((alt, i) => {
                        const firstColor = (alt.rows && alt.rows[0] && alt.rows[0].note) ? alt.rows[0].note : '';
                        rows.push({
                            token: alt.code,
                            field: `Opción ${i + 1} (${alt.code})`,
                            value: alt.summary || alt.code,
                            note: i === 0 ? firstColor : ''
                        });
                    });
                    return {
                        valid: true,
                        isDual: true,
                        code: origRaw,
                        lang: 'Griego NT Compacto (RV60+ · Dual ~)',
                        summary: decodedAlts.map((a, i) => `Opción ${i + 1} (${a.code}): ${a.summary}`).join(' | '),
                        rows
                    };
                }
            }
        }

        if (/^(NC|NP|VQ|VN|VP|VH|VT)/i.test(origRaw) && !origRaw.includes('-') && origRaw.length >= 4) {
            const up = origRaw.toUpperCase();
            const isNoun = up.startsWith('N');
            const posInfo = isNoun
                ? { label: 'Sustantivo Hebreo (theWord)', emoji: '🔴', ebi: 'Sustantivo' }
                : { label: 'Verbo Hebreo (theWord)', emoji: '🟢', ebi: 'Verbo' };
            const rows = [{ token: up[0], field: 'Categoría', value: posInfo.label, note: `Color EBI sugerido: ${posInfo.emoji} ${posInfo.ebi}` }];
            if (isNoun) {
                if (up[1] === 'C') rows.push({ token: 'C', field: 'Tipo', value: 'Sustantivo Común', note: '' });
                if (up[1] === 'P') rows.push({ token: 'P', field: 'Tipo', value: 'Nombre Propio', note: '' });
                if (up[2] === 'C') rows.push({ token: 'C', field: 'Estado', value: 'Constructo («…de»)', note: 'Ligado en cadena genitiva.' });
                if (up[2] === 'A') rows.push({ token: 'A', field: 'Estado', value: 'Absoluto', note: '' });
                if (up[3] === 'S') rows.push({ token: 'S', field: 'Número', value: 'Singular', note: '' });
                if (up[3] === 'P') rows.push({ token: 'P', field: 'Número', value: 'Plural', note: '' });
                if (up[4] === 'F') rows.push({ token: 'F', field: 'Género', value: 'Femenino', note: '' });
                if (up[4] === 'M') rows.push({ token: 'M', field: 'Género', value: 'Masculino', note: '' });
            } else {
                const b = origRaw[1];
                if (b && HEBREW_BINYAN[b]) rows.push({ token: b, field: 'Binyan', value: HEBREW_BINYAN[b][0], note: HEBREW_BINYAN[b][1] });
            }
            return { valid: true, code: origRaw, lang: 'Hebreo Bíblico (theWord)', summary: rows.map(r => r.value).join(' · '), rows };
        }

        const parts = clean.split('-').filter(Boolean);
        const rows = [];
        const posKey = parts[0];
        const posInfo = GREEK_POS[posKey];
        if (!posInfo) {
            return { valid: false, code: clean, error: `No se reconoció el código «${origRaw}». Prueba A-APM, V-AAI-3S, NCcSFC, VqAsSM3, NDSF o HNcmsa.` };
        }
        rows.push({ token: posKey, field: 'Categoría gramatical', value: posInfo.label, note: `Color EBI sugerido: ${posInfo.emoji} ${posInfo.ebi}` });

        if (posKey === 'V' && parts.length >= 2) {
            const tvm = parts[1];
            let tenseKey = tvm[0], idx = 1;
            if (tvm[0] === '2' && tvm.length >= 2) { tenseKey = tvm.slice(0, 2); idx = 2; }
            const voiceKey = tvm[idx] || '';
            let moodKey = tvm[idx + 1] || '';
            if (moodKey === 'R' && tenseKey === 'R') moodKey = 'P';
            if (GREEK_TENSE[tenseKey]) rows.push({ token: tenseKey, field: 'Tiempo / Aspecto', value: GREEK_TENSE[tenseKey][0], note: GREEK_TENSE[tenseKey][1] });
            if (GREEK_VOICE[voiceKey]) rows.push({ token: voiceKey, field: 'Voz', value: GREEK_VOICE[voiceKey][0], note: GREEK_VOICE[voiceKey][1] });
            if (GREEK_MOOD[moodKey]) rows.push({ token: moodKey, field: 'Modo', value: GREEK_MOOD[moodKey][0], note: GREEK_MOOD[moodKey][1] });
            if (parts[2]) {
                const p3 = parts[2];
                if (moodKey === 'P') parseCaseNumGen(p3, rows);
                else if (/^[123][SP]$/.test(p3)) {
                    rows.push({ token: p3[0], field: 'Persona', value: `${p3[0]}.ª persona`, note: '' });
                    rows.push({ token: p3[1], field: 'Número', value: GREEK_NUM[p3[1]] || p3[1], note: '' });
                } else if (GREEK_EXTRA[p3]) {
                    rows.push({ token: p3, field: 'Matiz / Forma', value: GREEK_EXTRA[p3][0], note: GREEK_EXTRA[p3][1] });
                } else parseCaseNumGen(p3, rows);
            }
            if (parts[3] && GREEK_EXTRA[parts[3]]) {
                rows.push({ token: parts[3], field: 'Origen / Dialecto', value: GREEK_EXTRA[parts[3]][0], note: GREEK_EXTRA[parts[3]][1] });
            }
        } else if (parts.length >= 2) {
            let p2 = parts[1];
            const possMatch = p2.match(/^([123])([SP])([NGDAV][SP][MFN]?)$/);
            if (possMatch) {
                rows.push({ token: possMatch[1], field: 'Persona (poseedor)', value: `${possMatch[1]}.ª persona`, note: '' });
                rows.push({ token: possMatch[2], field: 'Número (poseedor)', value: GREEK_NUM[possMatch[2]] || possMatch[2], note: 'Número del poseedor en pronombre posesivo.' });
                p2 = possMatch[3];
            } else if (/^[123][NGDAV][SP][MFN]?$/.test(p2)) {
                rows.push({ token: p2[0], field: 'Persona', value: `${p2[0]}.ª persona`, note: '' });
                p2 = p2.slice(1);
            }
            if (/^[NGDAV][SP][MFN]?$/.test(p2)) parseCaseNumGen(p2, rows);
            else if (GREEK_EXTRA[p2]) rows.push({ token: p2, field: 'Matiz / Subtipo', value: GREEK_EXTRA[p2][0], note: GREEK_EXTRA[p2][1] });
            if (parts[2] && GREEK_EXTRA[parts[2]]) rows.push({ token: parts[2], field: 'Grado / Matiz', value: GREEK_EXTRA[parts[2]][0], note: GREEK_EXTRA[parts[2]][1] });
        }

        return { valid: true, code: clean, lang: 'Griego Koiné (Robinson / theWord)', summary: rows.map(r => r.value).join(' · '), rows };
    }

    // =========================================================================
    // 6. EXPLORADOR DE PREFIJOS, RAÍZ Y SUFIJOS (GRIEGO KOINÉ Y HEBREO)
    // =========================================================================
    const ANATOMY_ITEMS = [
        { lang: 'GR', part: 'PREFIJO', form: 'εἰς- (eis-)', title: 'Dirección hacia adentro', ebi: '🟡 Preposición / Verbo compuesto', desc: 'Añade movimiento o entrada hacia el interior de un lugar o esfera.', example: 'εἰσέρχομαι (eis-érjomai) = entrar (ir hacia adentro).' },
        { lang: 'GR', part: 'PREFIJO', form: 'ἐκ- / ἐξ- (ek- / ex-)', title: 'Salida, origen o intensidad', ebi: '🟡 Preposición / Verbo compuesto', desc: 'Indica movimiento desde dentro hacia afuera, o intensifica el verbo («completamente»).', example: 'ἐκκλησία (ek-klesía) = llamados fuera / iglesia; ἐκβάλλω = echar fuera.' },
        { lang: 'GR', part: 'PREFIJO', form: 'σύν- / συμ- (syn- / sym-)', title: 'Unión, compañía, juntamente con', ebi: '🟡 Preposición / Verbo compuesto', desc: 'Marca comunión o participación conjunta (unión con Cristo en Pablo).', example: 'συνεγείρω (syn-egeíro) = resucitar juntamente con Cristo (Ef 2:6; Col 2:12).' },
        { lang: 'GR', part: 'PREFIJO', form: 'ὑπέρ- (hyper-)', title: 'Sobreabundancia o representación', ebi: '🟡 Preposición / Verbo compuesto', desc: 'Eleva el grado por encima de toda medida («más que…», «sobreabundar»).', example: 'ὑπερνικάω (hyper-nikáo) = ser más que vencedor (Ro 8:37).' },
        { lang: 'GR', part: 'PREFIJO', form: 'ἀντί- (anti-)', title: 'En lugar de / frente a / contra', ebi: '🟡 Preposición / Verbo compuesto', desc: 'Puede señalar sustitución («en vez de») u oposición («en contra de»).', example: 'ἀντίλυτρον (antí-lytron) = rescate sustitutivo (1 Ti 2:6).' },
        { lang: 'GR', part: 'PREFIJO', form: 'διά- (dia-)', title: 'A través de / completamente', ebi: '🟡 Preposición / Verbo compuesto', desc: 'Señala tránsito completo de un extremo a otro o medio.', example: 'διαθήκη (dia-théke) = pacto; διέρχομαι = atravesar.' },
        { lang: 'GR', part: 'PREFIJO', form: 'κατά- (kata-)', title: 'Hacia abajo / conforme a / contra', ebi: '🟡 Preposición / Verbo compuesto', desc: 'Indica descenso, conformidad o énfasis intensivo.', example: 'καταβαίνω (kata-baíno) = descender; καταλλαγή = reconciliación.' },
        { lang: 'GR', part: 'PREFIJO', form: 'πρό- (pro-)', title: 'Antes / de antemano', ebi: '🟡 Preposición / Verbo compuesto', desc: 'Anterioridad temporal o espacial.', example: 'προορίζω (pro-orízo) = predestinar / determinar de antemano (Ef 1:5).' },
        { lang: 'GR', part: 'PREFIJO', form: 'ἀ- / ἀν- (alfa privativa)', title: 'Negación («sin…», «no…»)', ebi: '🩶 Negación / Adjetivo', desc: 'Invierte el significado de la raíz, equivalente a «in- / des- / sin».', example: 'ἄνομος (á-nomos) = sin ley; ἀθάνατος = inmortal; ἀπιστία = incredulidad.' },
        { lang: 'GR', part: 'PREFIJO', form: 'ἐ- (Aumento silábico)', title: 'Marca de tiempo pasado (Indicativo)', ebi: '🟢 Verbo (Pasado)', desc: 'Se antepone a la raíz verbal en Imperfecto y Aoristo de indicativo.', example: 'λύω (desato) → ἔλυσα (desaté — Aoristo); ἔλυον (desataba — Imperfecto).' },
        { lang: 'GR', part: 'PREFIJO', form: 'λε- / γε- / πε- (Reduplicación)', title: 'Marca de Tiempo Perfecto', ebi: '🟢 Verbo (Perfecto)', desc: 'Repite la consonante inicial + ε para indicar acción pasada con efecto vigente.', example: 'γέγραπται (gé-graptai) = está escrito (Mt 4:4).' },
        { lang: 'GR', part: 'SUFIJO', form: '-ος / -η / -ον (Nominativo)', title: 'Desinencia de Sujeto (Nominativo sg.)', ebi: '🔴 Sustantivo / 🩷 Adjetivo', desc: 'Identifica normalmente al sujeto que realiza la acción o al atributo.', example: 'λόγος (palabra), ἀγάπη (amor), ἔργον (obra).' },
        { lang: 'GR', part: 'SUFIJO', form: '-ου / -ης / -ων (Genitivo)', title: 'Desinencia de Genitivo («de…»)', ebi: '🔵 Genitivo', desc: 'Marca posesión, origen, cualidad o relación (19 Genitivos en DIALS).', example: 'τοῦ Θεοῦ (de Dios), τῶν ἁμαρτιῶν (de los pecados).' },
        { lang: 'GR', part: 'SUFIJO', form: '-ῳ / -ῃ / -οις / -αις (Dativo)', title: 'Desinencia de Dativo (en / para / con)', ebi: '🔴 Sustantivo / 🟡 Medio-Esfera', desc: 'Indica objeto indirecto, esfera («en Cristo») o instrumento («por la fe»).', example: 'τῇ χάριτι (por gracia, Ef 2:8), ἐν Χριστῷ (en Cristo).' },
        { lang: 'GR', part: 'SUFIJO', form: '-ον / -ην / -ους / -ας (Acusativo)', title: 'Desinencia de Objeto Directo', ebi: '🔴 Sustantivo (DO)', desc: 'Señala quién o qué recibe directamente la acción del verbo transitivo.', example: 'τὸν κόσμον (al mundo, Jn 3:16), τὸν υἱόν (al Hijo).' },
        { lang: 'GR', part: 'SUFIJO', form: '-ω / -εις / -ει / -ομεν / -ετε / -ουσι', title: 'Desinencias verbales activas (Presente)', ebi: '🟢 Verbo (Activa)', desc: 'Indican persona y número (1s, 2s, 3s, 1p, 2p, 3p) en presente activo.', example: 'πιστεύω (yo creo), πιστεύεις (tú crees), πιστεύομεν (nosotros creemos).' },
        { lang: 'GR', part: 'SUFIJO', form: '-σα / -σας / -σε(ν) (Aoristo 1.º)', title: 'Sufijo sigmático de Aoristo', ebi: '🟢 Verbo (Aoristo)', desc: 'La letra σ + desinencia señala acción puntual/global en Aoristo activo.', example: 'ἠγάπησεν (egápe-sen = amó, Jn 3:16).' },
        { lang: 'GR', part: 'SUFIJO', form: '-ων / -ουσα / -ον · -μενος (Participio)', title: 'Sufijos de Participio (Activo / Med-Pas)', ebi: '🟢 Verbo / Frase Participial', desc: 'Forman participios adverbiales o adjetivales («creyendo», «siendo amado»).', example: 'ὁ πιστεύων (el que cree / creyendo); ἀγαπώμενος (siendo amado).' },
        { lang: 'GR', part: 'SUFIJO', form: '-ειν / -σαι / -εσθαι (Infinitivo)', title: 'Sufijos de Infinitivo', ebi: '🟢 Verbo / Frase Infinitiva', desc: 'Señalan verbo en infinitivo (Propósito, Resultado o Contenido).', example: 'σῶσαι (sô-sai = salvar, Jn 3:17).' },
        { lang: 'GR', part: 'RAÍZ', form: 'δικ- (dik-)', title: 'Familia léxica de Justicia / Justificación', ebi: '🔴 Sustantivo / 🟢 Verbo', desc: 'Una misma raíz genera sustantivos, adjetivos y verbos conectados.', example: 'δίκαιος (justo), δικαιοσύνη (justicia), δικαιόω (justificar).' },
        { lang: 'GR', part: 'RAÍZ', form: 'πιστ- (pist-)', title: 'Familia léxica de Fe / Fidelidad / Creer', ebi: '🔴 Sustantivo / 🟢 Verbo', desc: 'En griego «fe», «fiel» y «creer» comparten la misma raíz.', example: 'πίστις (fe), πιστός (fiel), πιστεύω (creer).' },
        { lang: 'GR', part: 'RAÍZ', form: 'ἁγι- (hagi-)', title: 'Familia léxica de Santidad / Santificar', ebi: '🔴 Sustantivo / 🩷 Adjetivo', desc: 'Conecta «santo», «santificación» y «santificar» en un mismo campo.', example: 'ἅγιος (santo), ἁγιασμός (santificación), ἁγιάζω (santificar).' },
        { lang: 'HEB', part: 'PREFIJO', form: 'הַ- (ha-)', title: 'Artículo Definido («el / la / los / las»)', ebi: '🟠 Determinante / Artículo', desc: 'Se pega directamente al inicio del sustantivo.', example: 'הָאָרֶץ (ha-’árets = la tierra, Gn 1:1).' },
        { lang: 'HEB', part: 'PREFIJO', form: 'וְ- / וַ- (we- / wa-)', title: 'Conjunción «y / pero / entonces»', ebi: '🩶 Conjunción', desc: 'Une palabras o cláusulas; como וַ- encadena la narrativa del AT.', example: 'וַיֹּאמֶר אֱלֹהִים (wa-yómer Elohim = y dijo Dios, Gn 1:3).' },
        { lang: 'HEB', part: 'PREFIJO', form: 'בְּ- (be-)', title: 'Preposición inseparable «en / con / por»', ebi: '🟡 Preposición', desc: 'Se prefija al sustantivo indicando ubicación, tiempo o instrumento.', example: 'בְּרֵאשִׁית (be-reshít = en el principio, Gn 1:1).' },
        { lang: 'HEB', part: 'PREFIJO', form: 'לְ- (le-)', title: 'Preposición inseparable «a / para / de»', ebi: '🟡 Preposición', desc: 'Indica dirección, destinatario, propósito o posesión.', example: 'לַיהוָה (la-YHWH = al SEÑOR); לִשְׁמֹר (para guardar).' },
        { lang: 'HEB', part: 'PREFIJO', form: 'כְּ- (ke-)', title: 'Preposición inseparable «como / según»', ebi: '🟡 Preposición (Comparación)', desc: 'Introduce comparación, semejanza o medida conforme a un estándar.', example: 'כִּדְמוּתֵנוּ (ki-dmuténu = conforme a nuestra semejanza, Gn 1:26).' },
        { lang: 'HEB', part: 'PREFIJO', form: 'מִ- / מֵ- (mi- / me-)', title: 'Preposición «de / desde / más que»', ebi: '🟡 Preposición (Origen/Separación)', desc: 'Forma abreviada de מִן pegada a la palabra.', example: 'מִשָּׁמַיִם (mi-shamáyim = desde el cielo).' },
        { lang: 'HEB', part: 'PREFIJO', form: 'א / ת / י / נ (Prefijos del Imperfecto)', title: 'Prefijos personales verbales (Eytán)', ebi: '🟢 Verbo (Imperfecto)', desc: 'Marcan persona: א (yo), ת (tú/ella), י (él/ellos), נ (nosotros).', example: 'יִשְׁמֹר (yi-shmor = él guardará); נִשְׁמֹר (ni-shmor = guardaremos).' },
        { lang: 'HEB', part: 'SUFIJO', form: '-ִים (-îm) / -וֹת (-ôt)', title: 'Sufijos de Plural (Masculino / Femenino)', ebi: '🔴 Sustantivo (Plural)', desc: 'Forman el plural nominal (y plural de majestad como אֱלֹהִים).', example: 'אֱלֹהִים (Eloh-îm = Dios); תּוֹרוֹת (tor-ôt = leyes).' },
        { lang: 'HEB', part: 'SUFIJO', form: '-ִי (-î) / -ךָ (-ja) / -וֹ (-ô)', title: 'Sufijos pronominales singulares (mi / tu / su)', ebi: '🟣 Pronombre posesivo / objeto', desc: 'En sustantivos indican posesión; en verbos indican objeto directo.', example: 'תּוֹרָתִי (torat-î = mi ley); שְׁמוֹ (shem-ô = su nombre).' },
        { lang: 'HEB', part: 'SUFIJO', form: '-ֵנוּ (-énu) / -כֶם (-jem) / -ָם (-âm)', title: 'Sufijos pronominales plurales (nuestro / vuestro / su)', ebi: '🟣 Pronombre posesivo / objeto', desc: 'Expresan pertenencia comunitaria del pueblo del pacto.', example: 'אֱלֹהֵינוּ (Eloh-énu = nuestro Dios, Dt 6:4).' },
        { lang: 'HEB', part: 'SUFIJO', form: '-ֵי (-ê) (Estado Constructo plural)', title: 'Marca de cadena genitiva («…de»)', ebi: '🔵 Genitivo (Constructo)', desc: 'El primer sustantivo cambia su terminación para unirse al siguiente.', example: 'בְּנֵי יִשְׂרָאֵל (ben-ê Yisra’él = hijos de Israel).' },
        { lang: 'HEB', part: 'RAÍZ', form: 'שׁ-מ-ר (sh-m-r)', title: 'Raíz trilítera: Guardar / Custodiar', ebi: '🟢 Verbo / 🔴 Sustantivo', desc: 'De 3 consonantes nacen verbos, participios y sustantivos relacionados.', example: 'שָׁמַר (guardó), שֹׁמֵר (guardián, Sal 121:4), מִשְׁמֶרֶת (ordenanza).' },
        { lang: 'HEB', part: 'RAÍZ', form: 'מ-ל-ך (m-l-k)', title: 'Raíz trilítera: Reinar / Rey / Reino', ebi: '🟢 Verbo / 🔴 Sustantivo', desc: 'Permite detectar repeticiones temáticas invisibles en español.', example: 'מֶלֶךְ (rey), מַלְכָּה (reina), מַלְכוּת (reino), מָלַךְ (reinó).' },
        { lang: 'HEB', part: 'RAÍZ', form: 'ק-ד-שׁ (q-d-sh)', title: 'Raíz trilítera: Santo / Santuario / Santificar', ebi: '🔴 Sustantivo / 🩷 Adjetivo / 🟢 Verbo', desc: 'Rastrea la teología de la santidad en el Antiguo Testamento.', example: 'קָדוֹשׁ (santo), קֹדֶשׁ (santidad), מִקְדָּשׁ (santuario), קִדֵּשׁ (santificó).' }
    ];

    const anatomyState = { lang: 'ALL', part: 'ALL', query: '' };

    function renderAnatomyGrid() {
        const grid = document.getElementById('ebiAnatGrid');
        const cntEl = document.getElementById('ebiAnatCount');
        if (!grid) return;
        const q = normSearch(anatomyState.query);
        const items = ANATOMY_ITEMS.filter(it => {
            if (anatomyState.lang !== 'ALL' && it.lang !== anatomyState.lang) return false;
            if (anatomyState.part !== 'ALL' && it.part !== anatomyState.part) return false;
            if (!q) return true;
            return normSearch(`${it.form} ${it.title} ${it.desc} ${it.example} ${it.ebi} ${it.part}`).includes(q);
        });
        if (cntEl) cntEl.textContent = `${items.length} elemento${items.length === 1 ? '' : 's'}`;
        if (!items.length) {
            grid.innerHTML = '<div class="ebi-conc-empty">No se encontraron prefijos, raíces o sufijos con ese filtro.</div>';
            return;
        }
        grid.innerHTML = items.map(it => `
            <div class="ebi-anat-card">
                <div class="ebi-anat-card-top">
                    <span class="ebi-anat-form">${escHtml(it.form)}</span>
                    <div style="display:flex;gap:5px;flex-wrap:wrap;">
                        <span class="ebi-conc-badge ${it.lang === 'GR' ? 'accent' : ''}">${it.lang === 'GR' ? '🏛️ Griego' : '🕎 Hebreo'}</span>
                        <span class="ebi-conc-badge muted">${escHtml(it.part)}</span>
                    </div>
                </div>
                <div class="ebi-anat-title">${escHtml(it.title)}</div>
                <p class="ebi-anat-desc">${escHtml(it.desc)}</p>
                <div class="ebi-anat-ex"><strong>📖 Ejemplo:</strong> ${escHtml(it.example)}</div>
                <div class="ebi-anat-ebi"><strong>🎨 Vínculo EBI:</strong> ${escHtml(it.ebi)}</div>
            </div>
        `).join('');
    }

    // =========================================================================
    // MONTAJE DE LAS PESTAÑAS EN 🔍 BÚSQUEDA GRAMATICAL
    // =========================================================================
    function mountConcordanceUI() {
        const mount = document.getElementById('ebiConcordanceMount');
        if (!mount || concState.initialized) return;
        concState.initialized = true;

        const barVer = document.getElementById('phrasingBibleVersion');
        if (barVer && barVer.value) concState.version = barVer.value;
        else if (window.EBIPizarraAPI && window.EBIPizarraAPI.getDefaultVersion) {
            concState.version = window.EBIPizarraAPI.getDefaultVersion();
        }

        const catalog = getBookCatalog();
        const atBooks = catalog.filter(b => b.testament === 'AT');
        const ntBooks = catalog.filter(b => b.testament === 'NT');
        const bookOptionsHtml = `
            <option value="">— Selecciona un libro —</option>
            <optgroup label="── Antiguo Testamento (39) ──">
                ${atBooks.map(b => `<option value="${escHtml(b.id)}">${escHtml(b.display)}</option>`).join('')}
            </optgroup>
            <optgroup label="── Nuevo Testamento (27) ──">
                ${ntBooks.map(b => `<option value="${escHtml(b.id)}">${escHtml(b.display)}</option>`).join('')}
            </optgroup>
        `;

        mount.innerHTML = `
            <div class="ebi-conc-box">
                <div class="ebi-conc-intro">
                    <strong>📖 Concordancia Bíblica Local (9 Biblias · 100% Offline)</strong> — Busca cualquier palabra o frase en español sobre tus Biblias locales para aplicar la <em>Escalera de 5 Niveles</em> (Libro → Autor → Testamento → Toda la Biblia), inspecciona su Strong local o envía el versículo a la Mesa de Trabajo.
                </div>
                <div class="ebi-conc-controls">
                    <input type="text" id="ebiConcInput" class="ebi-conc-input" placeholder="Buscar palabra o expresión (ej: gracia, alma, justicia, en Cristo…)" />
                    <select id="ebiConcVersion" class="ebi-conc-select" aria-label="Versión bíblica">
                        <option value="LBLA">LBLA</option>
                        <option value="NBLA">NBLA</option>
                        <option value="RVR1960">RVR1960</option>
                        <option value="NVI">NVI</option>
                        <option value="NTV">NTV</option>
                        <option value="RVC">RVC</option>
                        <option value="DHH94I">DHH94I</option>
                        <option value="DHHS94">DHHS94</option>
                        <option value="TLAI">TLAI</option>
                    </select>
                    <select id="ebiConcScope" class="ebi-conc-select" aria-label="Alcance de búsqueda">
                        <option value="ALL">Toda la Biblia (66 libros)</option>
                        <option value="AT">Antiguo Testamento (AT)</option>
                        <option value="NT">Nuevo Testamento (NT)</option>
                        <option value="BOOK">Un libro específico…</option>
                    </select>
                    <select id="ebiConcBook" class="ebi-conc-select" style="display:none;" aria-label="Libro específico">
                        ${bookOptionsHtml}
                    </select>
                    <label class="ebi-conc-chk" title="Si está marcado busca la palabra completa; desmárcalo para buscar por raíz">
                        <input type="checkbox" id="ebiConcWholeWord" checked />
                        <span>Palabra exacta</span>
                    </label>
                    <button type="button" id="ebiConcSearchBtn" class="ebi-conc-btn primary">🔎 Buscar</button>
                    <button type="button" id="ebiConcClearBtn" class="ebi-conc-btn">Limpiar</button>
                </div>
                <div id="ebiConcStatus" class="ebi-conc-status">
                    Escribe una palabra o expresión y pulsa <strong>Buscar</strong> (o Enter) para consultar al instante en tus 9 Biblias locales.
                </div>
                <div id="ebiConcBookDist" class="ebi-conc-dist"></div>
                <div id="ebiConcResults" class="ebi-conc-results"></div>
            </div>
        `;

        populateDynamicResourceSelects();
        const verSel = document.getElementById('ebiConcVersion');
        const scopeSel = document.getElementById('ebiConcScope');
        const bookSel = document.getElementById('ebiConcBook');
        const inp = document.getElementById('ebiConcInput');
        const chkWhole = document.getElementById('ebiConcWholeWord');

        if (verSel) verSel.value = concState.version;
        verSel.addEventListener('change', () => { concState.version = verSel.value; if (concState.query.trim().length >= 2) runFullConcordanceSearch(); });
        scopeSel.addEventListener('change', () => {
            concState.scope = scopeSel.value;
            bookSel.style.display = concState.scope === 'BOOK' ? '' : 'none';
            if (concState.scope !== 'BOOK' && concState.query.trim().length >= 2) runFullConcordanceSearch();
        });
        bookSel.addEventListener('change', () => { concState.bookId = bookSel.value; if (concState.query.trim().length >= 2) runFullConcordanceSearch(); });
        chkWhole.addEventListener('change', () => { concState.wholeWord = chkWhole.checked; if (concState.query.trim().length >= 2) runFullConcordanceSearch(); });
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); concState.query = inp.value; runFullConcordanceSearch(); } });
        document.getElementById('ebiConcSearchBtn').addEventListener('click', () => { concState.query = inp.value; runFullConcordanceSearch(); });
        document.getElementById('ebiConcClearBtn').addEventListener('click', () => {
            inp.value = ''; concState.query = ''; concState.results = []; concState.bookCounts = []; concState.bookFilterPill = '';
            document.getElementById('ebiConcStatus').innerHTML = 'Escribe una palabra o expresión y pulsa <strong>Buscar</strong> (o Enter).';
            document.getElementById('ebiConcBookDist').innerHTML = '';
            document.getElementById('ebiConcResults').innerHTML = '';
        });

        document.getElementById('ebiConcBookDist').addEventListener('click', (e) => {
            const btn = e.target.closest('[data-conc-book]');
            if (!btn) return;
            concState.bookFilterPill = btn.getAttribute('data-conc-book') || '';
            concState.visibleCount = concState.pageSize;
            renderFullConcordanceResults();
        });

        const resEl = document.getElementById('ebiConcResults');
        resEl.addEventListener('click', async (e) => {
            if (e.target && e.target.id === 'ebiConcLoadMoreBtn') {
                concState.visibleCount += concState.pageSize;
                renderFullConcordanceResults();
                return;
            }
            const strBtn = e.target.closest('[data-conc-strong-verse]');
            if (strBtn) {
                const idx = parseInt(strBtn.getAttribute('data-conc-strong-verse'), 10);
                const item = resEl._currentSlice && resEl._currentSlice[idx];
                if (item) {
                    const info = await lookupVerseStrongForWord(item.entry.bookDisplay, item.entry.chapter, item.entry.verse, concState.query);
                    const pick = info && info.suggestedCodes && info.suggestedCodes[0] ? info.suggestedCodes[0] : concState.query;
                    openStrongSearch(pick);
                }
                return;
            }
            const copyBtn = e.target.closest('[data-conc-copy]');
            if (copyBtn) {
                const idx = parseInt(copyBtn.getAttribute('data-conc-copy'), 10);
                const item = resEl._currentSlice && resEl._currentSlice[idx];
                if (item) {
                    const txt = `${item.entry.bookDisplay} ${item.entry.chapter}:${item.entry.verse} (${concState.version}) — ${item.entry.text}`;
                    navigator.clipboard.writeText(txt).then(() => {
                        const old = copyBtn.textContent;
                        copyBtn.textContent = '✅ Copiado';
                        setTimeout(() => { copyBtn.textContent = old; }, 1400);
                    }).catch(() => {});
                }
            }
        });
        resEl.addEventListener('change', (e) => {
            const sel = e.target.closest('[data-conc-send]');
            if (!sel || !sel.value) return;
            const idx = parseInt(sel.getAttribute('data-conc-send'), 10);
            const item = resEl._currentSlice && resEl._currentSlice[idx];
            const target = sel.value;
            sel.value = '';
            if (item) sendConcordanceVerse(item.entry, target, concState.version);
        });
    }

    function populateDynamicResourceSelects() {
        const cfg = getActiveStrongTabConfig();

        const strBibleSel = document.getElementById('ebiStrBibleSelect');
        if (strBibleSel) {
            const list = getTaggedBibleCatalog();
            const cur = strBibleSel.value || cfg.taggedBibleId || getDefaultTaggedBibleId();
            strBibleSel.innerHTML = list.map(b => `<option value="${escHtml(b.id)}">${escHtml(b.shortTitle)}</option>`).join('');
            if (list.some(b => b.id === cur)) { strBibleSel.value = cur; cfg.taggedBibleId = cur; }
            else if (list[0]) { strBibleSel.value = list[0].id; cfg.taggedBibleId = list[0].id; }
            updateStrongTabMorphToggleVisibility();
        }

        const strLexSel = document.getElementById('ebiStrLexiconSelect');
        if (strLexSel) {
            const list = getLexiconCatalog();
            const cur = strLexSel.value || cfg.lexId || getDefaultLexiconId();
            strLexSel.innerHTML = list.map(l => `<option value="${escHtml(l.id)}">${escHtml(l.shortTitle)}</option>`).join('');
            if (list.some(l => l.id === cur)) { strLexSel.value = cur; cfg.lexId = cur; }
            else if (list[0]) { strLexSel.value = list[0].id; cfg.lexId = list[0].id; }
        }

        const morphDictSel = document.getElementById('ebiMorphDictSelect');
        if (morphDictSel) {
            const list = getMorphDictCatalog();
            const cur = morphDictSel.value || getDefaultMorphDictId();
            morphDictSel.innerHTML = list.map(d => `<option value="${escHtml(d.id)}">${escHtml(d.shortTitle)}</option>`).join('')
                + '<option value="__ALGO__">Decodificador Algorítmico (Respaldo)</option>';
            if (cur && Array.from(morphDictSel.options).some(o => o.value === cur)) {
                morphDictSel.value = cur;
            }
        }

        const concVerSel = document.getElementById('ebiConcVersion');
        if (concVerSel) {
            const list = getPlainVersionsList();
            const cur = concVerSel.value || concState.version || 'LBLA';
            concVerSel.innerHTML = list.map(v => `<option value="${escHtml(v)}">${escHtml(v)}</option>`).join('');
            if (list.includes(cur)) concVerSel.value = cur;
        }
    }

    function mountStrongTabUI() {
        const mount = document.getElementById('ebiStrongMount');
        if (!mount || mount.dataset.mounted === '1') return;
        mount.dataset.mounted = '1';

        const cfg = getActiveStrongTabConfig();
        const taggedList = getTaggedBibleCatalog();
        const lexList = getLexiconCatalog();

        const presets = [
            { q: 'G3056', lbl: 'G3056 (λόγος)' },
            { q: 'G26', lbl: 'G26 (ἀγάπη)' },
            { q: 'G5485', lbl: 'G5485 (χάρις)' },
            { q: 'G4102', lbl: 'G4102 (πίστις)' },
            { q: 'G4655', lbl: 'G4655 (σκότος)' },
            { q: 'H5315', lbl: 'H5315 (נפשׁ / alma)' },
            { q: 'H430', lbl: 'H430 (אֱלֹהִים)' },
            { q: 'H7225', lbl: 'H7225 (רֵאשִׁית)' },
            { q: 'H776', lbl: 'H776 (אֶרֶץ)' },
            { q: 'H2617', lbl: 'H2617 (חֶסֶד)' }
        ];

        mount.innerHTML = `
            <div class="ebi-conc-box">
                <div class="ebi-conc-intro">
                    <strong>🏛️ Concordancia, Strong, Interlineales y Multiléxico Local</strong> — Selecciona cualquier Biblia con Strong/Morfología y cualquier diccionario en los desplegables. Haz clic sobre un código <code>Strong</code> para abrir el léxico o sobre un código <code>Morfológico</code> para decodificarlo al instante.
                </div>
                <div class="ebi-conc-controls">
                    <input type="text" id="ebiStrInput" class="ebi-conc-input" placeholder="Código Strong (ej: G3056, H7225) o palabra en español (ej: verbo, gracia, principio)…" />
                    <select id="ebiStrBibleSelect" class="ebi-conc-select" aria-label="Biblia con Strong o Interlineal" title="Biblia con Strong / Morfología / Interlineal">
                        ${taggedList.map(b => `<option value="${escHtml(b.id)}" ${cfg.taggedBibleId === b.id ? 'selected' : ''}>${escHtml(b.shortTitle)}</option>`).join('')}
                    </select>
                    <select id="ebiStrLexiconSelect" class="ebi-conc-select" aria-label="Diccionario léxico" title="Diccionario Léxico Strong">
                        ${lexList.map(l => `<option value="${escHtml(l.id)}" ${cfg.lexId === l.id ? 'selected' : ''}>${escHtml(l.shortTitle)}</option>`).join('')}
                    </select>
                    <label id="ebiStrMorphToggleWrap" class="ebi-conc-chk" title="Mostrar u ocultar etiquetas morfológicas en los versículos">
                        <input type="checkbox" id="ebiStrShowMorph" ${cfg.showMorph ? 'checked' : ''} />
                        <span>Morfología</span>
                    </label>
                    <button type="button" id="ebiStrSearchBtn" class="ebi-conc-btn primary">🏛️ Buscar</button>
                    <button type="button" id="ebiStrClearBtn" class="ebi-conc-btn">Limpiar</button>
                </div>
                <div class="ebi-conc-presets">
                    <span class="ebi-conc-dist-label" style="margin-right:6px;">Ejemplos:</span>
                    ${presets.map(p => `<button type="button" class="ebi-conc-book-pill" data-str-preset="${escHtml(p.q)}">${escHtml(p.lbl)}</button>`).join('')}
                </div>
                <div id="ebiStrStatus" class="ebi-conc-status">
                    Escribe un código Strong (<code>G####</code> / <code>H####</code>) o palabra en español y pulsa <strong>Buscar</strong>.
                </div>
                <div id="ebiStrMorphBox" style="margin-bottom:10px;"></div>
                <div id="ebiStrDefBox" style="margin-bottom:12px;"></div>
                <div id="ebiStrResults" class="ebi-conc-results"></div>
            </div>
        `;

        const inp = document.getElementById('ebiStrInput');
        const bibleSel = document.getElementById('ebiStrBibleSelect');
        const lexSel = document.getElementById('ebiStrLexiconSelect');
        const morphChk = document.getElementById('ebiStrShowMorph');

        updateStrongTabMorphToggleVisibility();

        document.getElementById('ebiStrSearchBtn').addEventListener('click', () => runFullStrongSearch(inp.value));
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); runFullStrongSearch(inp.value); } });

        bibleSel.addEventListener('change', () => {
            cfg.taggedBibleId = bibleSel.value;
            cfg.activeMorph = '';
            const mb = document.getElementById('ebiStrMorphBox');
            if (mb) mb.innerHTML = '';
            updateStrongTabMorphToggleVisibility();
            if (cfg.query) runFullStrongSearch(cfg.query, cfg.activeCode);
        });

        lexSel.addEventListener('change', () => {
            cfg.lexId = lexSel.value;
            cfg.subDict = 'ALL';
            ensureLexiconLoaded(cfg.lexId).then(() => {
                if (cfg.activeCode) changeStrongTabSubDict('ALL');
                else if (cfg.query) runFullStrongSearch(cfg.query);
            });
        });

        morphChk.addEventListener('change', () => {
            cfg.showMorph = Boolean(morphChk.checked);
            renderFullStrongResults();
        });

        document.getElementById('ebiStrClearBtn').addEventListener('click', () => {
            inp.value = '';
            cfg.query = '';
            cfg.activeCode = '';
            cfg.activeMorph = '';
            cfg.results = [];
            document.getElementById('ebiStrStatus').innerHTML = 'Escribe un código Strong (<code>G####</code> / <code>H####</code>) o palabra en español.';
            document.getElementById('ebiStrMorphBox').innerHTML = '';
            document.getElementById('ebiStrDefBox').innerHTML = '';
            document.getElementById('ebiStrResults').innerHTML = '';
        });

        mount.addEventListener('click', (e) => {
            const preset = e.target.closest('[data-str-preset]');
            if (preset) {
                const q = preset.getAttribute('data-str-preset');
                inp.value = q;
                runFullStrongSearch(q);
                return;
            }
            const pick = e.target.closest('[data-str-pick]');
            if (pick) {
                const c = pick.getAttribute('data-str-pick');
                runFullStrongSearch(cfg.query, c);
                return;
            }
            if (e.target && e.target.id === 'ebiStrLoadMoreBtn') {
                cfg.visibleCount += 40;
                renderFullStrongResults();
                return;
            }
            const copyBtn = e.target.closest('[data-str-copy]');
            if (copyBtn) {
                const resEl = document.getElementById('ebiStrResults');
                const idx = parseInt(copyBtn.getAttribute('data-str-copy'), 10);
                const item = resEl && resEl._currentSlice && resEl._currentSlice[idx];
                if (item) {
                    const bStore = taggedBibleCache.get(cfg.taggedBibleId);
                    const lbl = bStore ? bStore.shortTitle : cfg.taggedBibleId;
                    const txt = `${item.bookDisplay} ${item.chapter}:${item.verse} (${lbl}) — ${item.cleanText}`;
                    navigator.clipboard.writeText(txt).then(() => {
                        const old = copyBtn.textContent;
                        copyBtn.textContent = '✅ Copiado';
                        setTimeout(() => { copyBtn.textContent = old; }, 1400);
                    }).catch(() => {});
                }
            }
        });

        mount.addEventListener('change', (e) => {
            const sel = e.target.closest('[data-str-send]');
            if (!sel || !sel.value) return;
            const resEl = document.getElementById('ebiStrResults');
            const idx = parseInt(sel.getAttribute('data-str-send'), 10);
            const item = resEl && resEl._currentSlice && resEl._currentSlice[idx];
            const target = sel.value;
            sel.value = '';
            if (item) {
                sendConcordanceVerse({
                    bookDisplay: item.bookDisplay,
                    testament: item.testament,
                    abbrev: item.abbrev,
                    chapter: item.chapter,
                    verse: item.verse,
                    text: item.cleanText
                }, target, 'RVR1960');
            }
        });
    }

    function mountNomenclatureUI() {
        const mount = document.getElementById('ebiNomenclatureMount');
        if (!mount || mount.dataset.mounted === '1') return;
        mount.dataset.mounted = '1';

        const morphList = getMorphDictCatalog();
        const presets = [
            { code: 'NCcSFC', hint: 'Hebreo (Andersen-Forbes): Sust. Común Sg. Fem. Constructo' },
            { code: 'VqAsSM3', hint: 'Hebreo (Andersen-Forbes): Verbo Qal Activo Perfecto 3ms' },
            { code: 'NDSF', hint: 'Griego Compacto (RV60+): Sust. Dativo Sg. Fem.' },
            { code: 'VI-I3S', hint: 'Griego (RV60+): Verbo Imperfecto Ind. 3s' },
            { code: 'V-AAI-3S', hint: 'Griego RMAC: Verbo Aoristo Activo Ind. 3s' },
            { code: 'V-PAP-NSM', hint: 'Griego RMAC: Participio Pres. Act. Nom. Sg. Masc.' },
            { code: 'A-APM', hint: 'Griego RMAC: Adjetivo Acusativo Plural Masc.' },
            { code: 'N-GSF', hint: 'Griego RMAC: Sustantivo Genitivo Sg. Fem.' },
            { code: 'T-NSM', hint: 'Griego RMAC: Artículo Nominativo Sg. Masc.' },
            { code: 'HNcmsa', hint: 'Hebreo OSHB: Sust. Común Masc. Sg. Abs.' },
            { code: 'HVqp3ms', hint: 'Hebreo OSHB: Verbo Qal Perf. 3ms' }
        ];

        mount.innerHTML = `
            <div class="ebi-conc-box">
                <div class="ebi-conc-intro">
                    <strong>🏷️ Decodificador de Nomenclatura Morfológica (CAMR + Andersen-Forbes + Robinson RMAC)</strong> — Escribe o pega cualquier código morfológico griego o hebreo para consultar su desglose exacto desde el diccionario morfológico local (3,078 entradas) con respaldo algorítmico.
                </div>
                <div class="ebi-conc-controls">
                    <input type="text" id="ebiMorphCodeInput" class="ebi-conc-input" placeholder="Código morfológico (ej: NCcSFC, VqAsSM3, V-AAI-3S, NDSF, A-APM…)" />
                    <select id="ebiMorphDictSelect" class="ebi-conc-select" aria-label="Diccionario morfológico" title="Diccionario morfológico activo">
                        ${morphList.map(d => `<option value="${escHtml(d.id)}">${escHtml(d.shortTitle)}</option>`).join('')}
                        <option value="__ALGO__">Decodificador Algorítmico (Respaldo)</option>
                    </select>
                    <button type="button" id="ebiMorphDecodeBtn" class="ebi-conc-btn primary">🔍 Decodificar</button>
                </div>
                <div class="ebi-conc-presets">
                    <span class="ebi-conc-dist-label" style="margin-right:6px;">Ejemplos rápidos:</span>
                    ${presets.map(p => `<button type="button" class="ebi-conc-book-pill" data-morph-preset="${escHtml(p.code)}" title="${escHtml(p.hint)}">${escHtml(p.code)}</button>`).join('')}
                </div>
                <div id="ebiMorphResult" class="ebi-morph-result"></div>
            </div>
        `;

        const inp = document.getElementById('ebiMorphCodeInput');
        const dictSel = document.getElementById('ebiMorphDictSelect');
        const out = document.getElementById('ebiMorphResult');

        async function renderDecoded(code) {
            const selectedDict = dictSel ? dictSel.value : getDefaultMorphDictId();
            if (selectedDict && selectedDict !== '__ALGO__' && !morphDictCache.has(selectedDict)) {
                await ensureMorphDictLoaded(selectedDict);
            }
            const res = decodeMorphCode(code, selectedDict);
            if (!res) { out.innerHTML = ''; return; }
            if (!res.valid) { out.innerHTML = `<div class="ebi-conc-empty">${escHtml(res.error)}</div>`; return; }
            out.innerHTML = `
                <div class="ebi-morph-card">
                    <div class="ebi-morph-card-head">
                        <div>
                            <span class="ebi-morph-code-pill">${escHtml(res.code)}</span>
                            <strong style="margin-left:8px;">${escHtml(res.summary)}</strong>
                        </div>
                        <span class="ebi-conc-badge accent">${escHtml(res.lang)}</span>
                    </div>
                    <table class="ebi-morph-table">
                        <thead><tr><th>Código</th><th>Rasgo</th><th>Significado</th><th>Nota Exegética</th></tr></thead>
                        <tbody>
                            ${res.rows.map(r => `
                                <tr>
                                    <td><code>${escHtml(r.token)}</code></td>
                                    <td><strong>${escHtml(r.field)}</strong></td>
                                    <td>${escHtml(r.value)}</td>
                                    <td>${escHtml(r.note || '—')}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `;
        }

        document.getElementById('ebiMorphDecodeBtn').addEventListener('click', () => renderDecoded(inp.value));
        dictSel.addEventListener('change', () => { if (inp.value.trim()) renderDecoded(inp.value); });
        inp.addEventListener('input', () => { if (inp.value.trim().length >= 1) renderDecoded(inp.value); else out.innerHTML = ''; });
        mount.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-morph-preset]');
            if (!btn) return;
            const c = btn.getAttribute('data-morph-preset');
            inp.value = c;
            renderDecoded(c);
        });

        inp.value = 'VqAsSM3';
        renderDecoded('VqAsSM3');
    }

    function mountAnatomyUI() {
        const mount = document.getElementById('ebiAnatomyMount');
        if (!mount || mount.dataset.mounted === '1') return;
        mount.dataset.mounted = '1';

        mount.innerHTML = `
            <div class="ebi-conc-box">
                <div class="ebi-conc-intro">
                    <strong>🧬 Explorador de Prefijos, Raíz y Sufijos (Griego Koiné y Hebreo Bíblico)</strong> — Entiende cómo se arman las palabras en los idiomas originales (<code>[Prefijo] + [Raíz] + [Sufijo]</code>) para reconocer familias léxicas, casos, tiempos y preposiciones compuestas al estudiar el texto.
                </div>
                <div class="ebi-conc-controls">
                    <input type="text" id="ebiAnatSearch" class="ebi-conc-input" placeholder="Filtrar prefijo, raíz, sufijo o significado (ej: syn, genitivo, aoristo, binyan, elohim…)" />
                    <div class="ebi-anat-filters">
                        <button type="button" class="ebi-conc-book-pill active" data-anat-lang="ALL">Todos</button>
                        <button type="button" class="ebi-conc-book-pill" data-anat-lang="GR">🏛️ Griego (NT)</button>
                        <button type="button" class="ebi-conc-book-pill" data-anat-lang="HEB">🕎 Hebreo (AT)</button>
                    </div>
                    <div class="ebi-anat-filters">
                        <button type="button" class="ebi-conc-book-pill active" data-anat-part="ALL">Todas las partes</button>
                        <button type="button" class="ebi-conc-book-pill" data-anat-part="PREFIJO">Prefijos</button>
                        <button type="button" class="ebi-conc-book-pill" data-anat-part="RAÍZ">Raíces</button>
                        <button type="button" class="ebi-conc-book-pill" data-anat-part="SUFIJO">Sufijos</button>
                    </div>
                    <span id="ebiAnatCount" class="ebi-conc-badge muted"></span>
                </div>
                <div id="ebiAnatGrid" class="ebi-anat-grid"></div>
            </div>
        `;

        document.getElementById('ebiAnatSearch').addEventListener('input', (e) => { anatomyState.query = e.target.value; renderAnatomyGrid(); });
        mount.addEventListener('click', (e) => {
            const langBtn = e.target.closest('[data-anat-lang]');
            if (langBtn) {
                anatomyState.lang = langBtn.getAttribute('data-anat-lang');
                mount.querySelectorAll('[data-anat-lang]').forEach(b => b.classList.toggle('active', b === langBtn));
                renderAnatomyGrid();
                return;
            }
            const partBtn = e.target.closest('[data-anat-part]');
            if (partBtn) {
                anatomyState.part = partBtn.getAttribute('data-anat-part');
                mount.querySelectorAll('[data-anat-part]').forEach(b => b.classList.toggle('active', b === partBtn));
                renderAnatomyGrid();
            }
        });
        renderAnatomyGrid();
    }

    function ensureAllMounted() {
        mountConcordanceUI();
        mountStrongTabUI();
        mountNomenclatureUI();
        mountAnatomyUI();
    }

    function openConcordanceSearch(word, ver) {
        ensureAllMounted();
        if (typeof window.goToShortcut === 'function') {
            window.goToShortcut('herramientaGramatical', 'gram-tab-concordancia');
        }
        setTimeout(() => {
            const inp = document.getElementById('ebiConcInput');
            const verSel = document.getElementById('ebiConcVersion');
            if (ver && verSel) { verSel.value = ver; concState.version = ver; }
            if (inp && word) {
                inp.value = cleanTokenWord(word);
                concState.query = inp.value;
                runFullConcordanceSearch();
            }
        }, 80);
    }

    function openStrongSearch(queryOrCode) {
        ensureAllMounted();
        if (typeof window.goToShortcut === 'function') {
            window.goToShortcut('herramientaGramatical', 'gram-tab-strong');
        }
        setTimeout(() => {
            const inp = document.getElementById('ebiStrInput');
            if (inp && queryOrCode) {
                inp.value = String(queryOrCode).trim();
                runFullStrongSearch(inp.value);
            }
        }, 80);
    }

    function openStrongCode(code) {
        openStrongSearch(normalizeStrongCode(code) || code);
    }

    document.addEventListener('DOMContentLoaded', ensureAllMounted);

    window.addEventListener('ebi:catalog-updated', () => {
        populateDynamicResourceSelects();
        ['morph', 'markup', 'phrasing', 'arcing', 'diagram'].forEach(sid => {
            if (document.getElementById(`ebi-inline-conc-${sid}`)) paintInlineStudioWidget(sid);
            else if (document.getElementById(`ebi-inline-compare-${sid}`)) paintCompareWidget(sid);
        });
    });

    function getHoverPreview(kind, rawCode) {
        if (kind === 'strong') {
            const norm = normalizeStrongCode(rawCode);
            if (!norm) return null;
            const { entry: def, lexStore } = getLexiconEntryWithFallback(getDefaultLexiconId(), norm);
            if (!def) {
                return {
                    kind: 'strong',
                    code: norm,
                    lemma: '',
                    translit: '',
                    source: 'Strong',
                    snippet: 'Clic para cargar y ver la definición completa en el léxico.'
                };
            }
            let rawTxt = '';
            let sourceName = (lexStore && lexStore.shortTitle) || 'Strong';
            if (def.dicts && typeof def.dicts === 'object') {
                const order = ['strong', 'tuggy', 'chavez', 'vine', 'swanson'];
                const firstKey = order.find(k => def.dicts[k] && String(def.dicts[k]).trim()) || Object.keys(def.dicts)[0];
                if (firstKey) {
                    rawTxt = String(def.dicts[firstKey] || '').trim();
                    const labels = { strong: 'Strong', chavez: 'Chávez', tuggy: 'Tuggy', vine: 'Vine', swanson: 'Swanson' };
                    sourceName = labels[firstKey] || sourceName;
                }
            } else {
                rawTxt = String(def.entry || '').trim();
            }
            const cleanSnippet = rawTxt.replace(/\s+/g, ' ').trim();
            const snippet = cleanSnippet.length > 220 ? cleanSnippet.slice(0, 217) + '…' : cleanSnippet;
            return {
                kind: 'strong',
                code: norm,
                lemma: def.lemma || '',
                translit: def.translit || '',
                isHeb: norm.startsWith('H'),
                source: sourceName,
                snippet: snippet || 'Sin glosa breve.'
            };
        }
        if (kind === 'morph') {
            const code = String(rawCode || '').trim();
            if (!code) return null;
            const res = decodeMorphCode(code);
            if (!res || !res.valid) {
                return {
                    kind: 'morph',
                    code,
                    lang: 'Morfología',
                    summary: 'Clic para decodificar este código morfológico.'
                };
            }
            const colorRow = (res.rows || []).find(r => r.note && r.note.includes('Color EBI'));
            return {
                kind: 'morph',
                code: res.code,
                lang: res.lang,
                summary: res.summary,
                colorHint: colorRow ? colorRow.note : ''
            };
        }
        return null;
    }

    async function getVerseInterlinearData(bookName, chapter, verse, targetWord, taggedBibleId, lexId, extraOpts) {
        return await lookupVerseStrongForWord(bookName, chapter, verse, targetWord || '', taggedBibleId, lexId, extraOpts);
    }

    function renderStrongCardHtml(code, opts) {
        return renderStrongDefinitionCard(code, opts || {});
    }

    function renderMorphCardHtml(morphCode, opts) {
        return renderInlineMorphCard(morphCode, opts || {});
    }

    async function queryQuickLexicon(rawQuery, bibleVer, taggedBibleId, lexId) {
        const q = String(rawQuery || '').trim();
        if (!q) return { kind: 'empty' };
        const tId = taggedBibleId || getDefaultTaggedBibleId();
        const lId = lexId || getDefaultLexiconId();
        const ver = bibleVer || 'LBLA';

        // 1. Código Strong directo (G3056, H7225)
        const normStrong = normalizeStrongCode(q);
        if (normStrong) {
            const res = await ensureStrongResources(tId, lId);
            if (!res.ok) return { kind: 'error', error: res.error || 'No se pudo cargar el módulo Strong.' };
            const bStore = res.bibleStore;
            const occs = bStore ? (bStore.byCodeIndex.get(normStrong) || []) : [];
            return {
                kind: 'strong',
                code: normStrong,
                taggedBibleId: tId,
                lexId: lId,
                occs: occs.slice(0, 40),
                totalOccs: occs.length
            };
        }

        // 2. Código Morfológico (ej. V-AAI-3S, N-NSF, NCcPMC, PREP)
        await ensureMorphDictLoaded().catch(() => ({}));
        const looksMorph = /^[A-Za-z][A-Za-z0-9\-/]{1,24}$/.test(q) && (q.includes('-') || q.includes('/') || /^[HA][A-Z][A-Za-z0-9]*$/.test(q) || /^[A-Z]{2,}[a-z]*[A-Z0-9]*$/.test(q));
        if (looksMorph) {
            const mDec = decodeMorphCode(q);
            if (mDec && mDec.valid) {
                return { kind: 'morph', code: mDec.code, decoded: mDec };
            }
        }

        // 3. Palabra en español -> Concordancia + Códigos Strong frecuentes
        const [concRes, topRes] = await Promise.all([
            querySpanishConcordance({ query: q, version: ver, scope: 'ALL', wholeWord: true }).catch(e => ({ ok: false, error: e?.message })),
            findTopStrongCodesForWord(q, 8, tId, lId).catch(() => ({ ok: false, topCodes: [] }))
        ]);
        return {
            kind: 'word',
            query: q,
            version: ver,
            taggedBibleId: tId,
            lexId: lId,
            conc: concRes,
            topCodes: (topRes && topRes.topCodes) || []
        };
    }

    window.EBIConcordance = {
        ensureAllMounted,
        getHoverPreview,
        getPlainVersionsList,
        getTaggedBibleCatalog,
        getLexiconCatalog,
        ensureResources: ensureStrongResources,
        ensureMorphDictLoaded,
        getBookCatalog,
        getRecommendedTaggedBibleId,
        getStrongMeta,
        normalizeExtendedStrongCode,
        getExtendedLexiconEntry,
        getTbeshEntry,
        getTbesgEntry,
        renderExtendedDisambigBox,
        renderTbeshDisambigBox,
        renderTbesgDisambigBox,
        renderMorphemeAndKqCardHtml,
        getVerseInterlinearData,
        renderStrongCardHtml,
        renderMorphCardHtml,
        setLastWordNoteContext,
        getActiveWordNoteTarget,
        resolveWordNoteTargetForHint,
        matchInterlinearTokens,
        getSpanishEquivalents,
        formatStrongMeaningSnippet,
        formatMorphMeaningSnippet,
        sendStrongToWordNote,
        sendStrongToNotebook,
        sendMorphToWordNote,
        sendMorphToNotebook,
        sendMeaningToWordNote,
        sendMeaningToNotebook,
        decodeMorphCode,
        queryQuickLexicon,
        populateDynamicResourceSelects,
        isAccOpen,
        onAccToggle,
        setAllAccordions,
        renderSideToolbar,
        renderComparePlaceholder,
        paintCompareWidget,
        toggleCompareVersion,
        setComparePreset,
        renderQuickGrammarAccordion,
        onQuickGrammarInput,
        renderInlinePlaceholder(studioId) {
            return `<div id="ebi-inline-conc-${escHtml(studioId)}"></div>`;
        },
        paintInlineStudioWidget,
        lookupInStudio,
        searchFromInlineInput,
        selectInlineStrong,
        selectInlineMorph,
        changeInlineTaggedBible,
        changeInlineLexicon,
        changeInlineSubDict,
        toggleInlineMorph,
        changeInlineScope,
        changeInlineVersion,
        moreInlineResults,
        moreInlineStrongResults,
        selectStrongTabMorph,
        changeStrongTabSubDict,
        searchWord: openConcordanceSearch,
        openStrongSearch,
        openStrongCode,
        decodeCode(code) {
            ensureAllMounted();
            if (typeof window.goToShortcut === 'function') {
                window.goToShortcut('herramientaGramatical', 'gram-tab-nomenclatura');
            }
            setTimeout(() => {
                const inp = document.getElementById('ebiMorphCodeInput');
                if (inp && code) { inp.value = code; inp.dispatchEvent(new Event('input')); }
            }, 80);
        }
    };
})();
