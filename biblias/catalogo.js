// ============================================================================
// CATÁLOGO UNIVERSAL Y REGISTRO DINÁMICO DE BIBLIAS Y DICCIONARIOS (EBI)
// Funciona 100% offline (file://) y en servidor web (Node/Coolify).
// - En servidor: consulta /api/biblias/catalogo para detectar automáticamente
//   cualquier Biblia o diccionario nuevo colocado en biblias/ sin tocar código.
// - En offline: usa este manifiesto + biblias/catalogo_custom.js + escaneo de
//   espacios globales window.__EXEGESIS_*.
//   Para regenerar biblias/catalogo_custom.js tras agregar módulos offline:
//   node biblias/actualizar_catalogo.js
// ============================================================================
(function () {
    'use strict';

    const DEFAULT_MANIFEST = {
        plainBibles: [
            { id: 'LBLA',    slug: 'lbla',    shortTitle: 'LBLA',    label: 'LA BIBLIA DE LAS AMÉRICAS (LBLA)', globalNs: '__EXEGESIS_BIBLES__', globalKey: 'LBLA',    jsonPath: './biblias/lbla.json',    jsPath: './biblias/js/lbla.js' },
            { id: 'NBLA',    slug: 'nbla',    shortTitle: 'NBLA',    label: 'NUEVA BIBLIA DE LAS AMÉRICAS (NBLA)', globalNs: '__EXEGESIS_BIBLES__', globalKey: 'NBLA', jsonPath: './biblias/nbla.json',    jsPath: './biblias/js/nbla.js' },
            { id: 'RVR1960', slug: 'rvr1960', shortTitle: 'RVR1960', label: 'REINA-VALERA 1960 (RVR1960)', globalNs: '__EXEGESIS_BIBLES__', globalKey: 'RVR1960', jsonPath: './biblias/rvr1960.json', jsPath: './biblias/js/rvr1960.js' },
            { id: 'NVI',     slug: 'nvi',     shortTitle: 'NVI',     label: 'NUEVA VERSIÓN INTERNACIONAL (NVI)', globalNs: '__EXEGESIS_BIBLES__', globalKey: 'NVI',     jsonPath: './biblias/nvi.json',     jsPath: './biblias/js/nvi.js' },
            { id: 'NTV',     slug: 'ntv',     shortTitle: 'NTV',     label: 'NUEVA TRADUCCIÓN VIVIENTE (NTV)', globalNs: '__EXEGESIS_BIBLES__', globalKey: 'NTV',     jsonPath: './biblias/ntv.json',     jsPath: './biblias/js/ntv.js' },
            { id: 'RVC',     slug: 'rvc',     shortTitle: 'RVC',     label: 'REINA VALERA CONTEMPORÁNEA (RVC)', globalNs: '__EXEGESIS_BIBLES__', globalKey: 'RVC',     jsonPath: './biblias/rvc.json',     jsPath: './biblias/js/rvc.js' },
            { id: 'DHH94I',  slug: 'dhh94i',  shortTitle: 'DHH94I',  label: 'DIOS HABLA HOY (DHH94I)', globalNs: '__EXEGESIS_BIBLES__', globalKey: 'DHH94I',  jsonPath: './biblias/dhh94i.json',  jsPath: './biblias/js/dhh94i.js' },
            { id: 'DHHS94',  slug: 'dhhs94',  shortTitle: 'DHHS94',  label: 'DIOS HABLA HOY ESTÁNDAR (DHHS94)', globalNs: '__EXEGESIS_BIBLES__', globalKey: 'DHHS94',  jsonPath: './biblias/dhhs94.json',  jsPath: './biblias/js/dhhs94.js' },
            { id: 'TLAI',    slug: 'tlai',    shortTitle: 'TLAI',    label: 'TRADUCCIÓN EN LENGUAJE ACTUAL (TLAI)', globalNs: '__EXEGESIS_BIBLES__', globalKey: 'TLAI',    jsonPath: './biblias/tlai.json',    jsPath: './biblias/js/tlai.js' }
        ],
        taggedBibles: [
            {
                id: 'RV1960_SM',
                slug: 'rv1960_strong_morf',
                shortTitle: 'RV1960+ (Strong + Morf.)',
                name: 'La Santa Biblia Reina-Valera 1960 con Strong y Morfología (AT/NT)',
                type: 'tagged_es',
                scope: 'FULL',
                lang: 'es',
                dir: 'ltr',
                r2l: false,
                hasStrong: true,
                hasMorph: true,
                isInterlinear: false,
                format: 'tokenized',
                globalNs: '__EXEGESIS_INTERLINEAR__',
                globalKey: 'RV1960_SM',
                jsonPath: './biblias/rv1960_strong_morf.json',
                jsPath: './biblias/js/rv1960_strong_morf.js',
                morphSchemes: { AT: 'Andersen-Forbes', NT: 'Griego Compacto (RV60+)' }
            },
            {
                id: 'RV1909',
                slug: 'rv_1909_strongs',
                shortTitle: 'RV1909 (Strong)',
                name: 'Biblia Reina-Valera 1909 con Números de Strong',
                type: 'strong_bible',
                scope: 'FULL',
                hasStrong: true,
                hasMorph: false,
                isInterlinear: false,
                format: 'inline_braces',
                globalNs: '__EXEGESIS_STRONG__',
                globalKey: 'RV1909',
                jsonPath: './biblias/rv_1909_strongs.json',
                jsPath: './biblias/js/rv_1909_strongs.js'
            }
        ],
        lexicons: [
            {
                id: 'MULTILEXICO',
                slug: 'multilexico_strong',
                shortTitle: 'Multiléxico (5 Diccionarios)',
                name: 'Multiléxico Bíblico: Strong, Chávez (Hebreo), Tuggy (Griego), Vine (AT/NT) y Swanson',
                type: 'strong_multilexicon',
                isMultilexicon: true,
                globalNs: '__EXEGESIS_LEXICONS__',
                globalKey: 'MULTILEXICO',
                jsonPath: './biblias/multilexico_strong.json',
                jsPath: './biblias/js/multilexico_strong.js',
                dictionaries: {
                    strong: 'Diccionario Strong (ES)',
                    chavez: 'Moisés Chávez (Hebreo)',
                    tuggy: 'Alfred Tuggy (Griego)',
                    vine: 'W. E. Vine (AT/NT)',
                    swanson: 'James Swanson'
                }
            },
            {
                id: 'STRONGS_BASE',
                slug: 'strongs_definitions_limpio',
                shortTitle: 'Strong Base (14,696)',
                name: 'Definiciones Strong Base (Original + Transliteración + Glosa)',
                type: 'strong_base',
                isMultilexicon: false,
                globalNs: '__EXEGESIS_STRONG__',
                globalKey: 'DEFS',
                jsonPath: './biblias/strongs_definitions_limpio.json',
                jsPath: './biblias/js/strongs_definitions_limpio.js'
            }
        ],
        morphDicts: [
            {
                id: 'CAMR_AF',
                slug: 'diccionario_morfologia_camr_af',
                shortTitle: 'CAMR + Andersen-Forbes',
                name: 'Diccionario Morfológico Griego (RMAC + Compacto RV60+) y Hebreo (Andersen-Forbes)',
                type: 'morphology_dict',
                globalNs: '__EXEGESIS_MORPH_DICT__',
                globalKey: 'CAMR_AF',
                jsonPath: './biblias/diccionario_morfologia_camr_af.json',
                jsPath: './biblias/js/diccionario_morfologia_camr_af.js',
                schemes: ['RMAC', 'AF_HEB', 'GR_COMPACT']
            }
        ]
    };

    const state = {
        plainBibles: [],
        taggedBibles: [],
        lexicons: [],
        morphDicts: [],
        serverSynced: false,
        syncPromise: null
    };

    function normalizeCatalogItem(item) {
        const out = {};
        Object.keys(item || {}).forEach(k => {
            if (item[k] !== undefined) out[k] = item[k];
        });
        const t = String(out.type || '').toLowerCase();
        const isHeb = t === 'tagged_he' || String(out.lang || '').toLowerCase() === 'he' || out.r2l === true || String(out.dir || '').toLowerCase() === 'rtl';
        if (out.hasStrong === undefined && out.hasStrongs !== undefined) {
            out.hasStrong = !!out.hasStrongs;
        }
        if (isHeb) {
            out.lang = out.lang || 'he';
            out.dir = 'rtl';
            out.r2l = true;
            if (!out.scope) out.scope = 'OT';
            if (out.isInterlinear === undefined) out.isInterlinear = true;
        }
        return out;
    }

    function upsert(list, item) {
        if (!item || !item.id) return false;
        const norm = normalizeCatalogItem(item);
        const idx = list.findIndex(x => String(x.id).toUpperCase() === String(norm.id).toUpperCase());
        if (idx >= 0) {
            const prev = list[idx];
            const merged = Object.assign({}, prev, norm);
            // Preservar banderas RTL/hebreo/heRef si el servidor devuelve un manifiesto resumido
            if (prev.r2l && norm.r2l === undefined) {
                merged.r2l = true;
                merged.dir = prev.dir || 'rtl';
                merged.lang = prev.lang || 'he';
            }
            if (prev.hasHebrewRef && norm.hasHebrewRef === undefined) merged.hasHebrewRef = true;
            if (prev.hasExtendedStrong && norm.hasExtendedStrong === undefined) merged.hasExtendedStrong = true;
            if (prev.hasSegmentation && norm.hasSegmentation === undefined) merged.hasSegmentation = true;
            if (prev.hasKetivQere && norm.hasKetivQere === undefined) merged.hasKetivQere = true;
            if (prev.hasVariants && norm.hasVariants === undefined) merged.hasVariants = true;
            if (prev.isExtendedStrong && norm.isExtendedStrong === undefined) merged.isExtendedStrong = true;
            if (prev.isInterlinear && norm.isInterlinear === undefined) merged.isInterlinear = true;
            if (prev.scope && (!norm.scope || (prev.scope === 'OT' && norm.scope === 'FULL'))) merged.scope = prev.scope;
            list[idx] = merged;
            return false;
        }
        list.push(norm);
        return true;
    }

    function mergeManifest(manifest) {
        if (!manifest || typeof manifest !== 'object') return false;
        let changed = false;
        (manifest.plainBibles || []).forEach(it => { if (upsert(state.plainBibles, it)) changed = true; });
        (manifest.taggedBibles || []).forEach(it => { if (upsert(state.taggedBibles, it)) changed = true; });
        (manifest.lexicons || []).forEach(it => { if (upsert(state.lexicons, it)) changed = true; });
        (manifest.morphDicts || []).forEach(it => { if (upsert(state.morphDicts, it)) changed = true; });
        return changed;
    }

    function getSnapshot() {
        return {
            plainBibles: state.plainBibles.slice(),
            taggedBibles: state.taggedBibles.slice(),
            lexicons: state.lexicons.slice(),
            morphDicts: state.morphDicts.slice(),
            serverSynced: state.serverSynced
        };
    }

    function notifyUpdated() {
        try {
            window.dispatchEvent(new CustomEvent('ebi:catalog-updated', { detail: getSnapshot() }));
        } catch (e) {}
    }

    function scanWindowGlobals() {
        let changed = false;

        if (window.__EXEGESIS_BIBLES__ && typeof window.__EXEGESIS_BIBLES__ === 'object') {
            Object.keys(window.__EXEGESIS_BIBLES__).forEach(k => {
                const id = String(k).toUpperCase();
                if (upsert(state.plainBibles, {
                    id,
                    slug: id.toLowerCase(),
                    shortTitle: id,
                    label: id,
                    globalNs: '__EXEGESIS_BIBLES__',
                    globalKey: k,
                    jsonPath: `./biblias/${id.toLowerCase()}.json`,
                    jsPath: `./biblias/js/${id.toLowerCase()}.js`
                })) changed = true;
            });
        }

        if (window.__EXEGESIS_INTERLINEAR__ && typeof window.__EXEGESIS_INTERLINEAR__ === 'object') {
            Object.keys(window.__EXEGESIS_INTERLINEAR__).forEach(k => {
                const mod = window.__EXEGESIS_INTERLINEAR__[k];
                const meta = (mod && mod.metadata) || {};
                const id = meta.id || k;
                const t = String(meta.type || 'tagged_es');
                const tLow = t.toLowerCase();
                const isHeb = tLow === 'tagged_he' || String(meta.lang || '').toLowerCase() === 'he' || meta.r2l === true || String(meta.dir || '').toLowerCase() === 'rtl';
                if (upsert(state.taggedBibles, {
                    id,
                    slug: meta.slug || String(id).toLowerCase(),
                    shortTitle: meta.shortTitle || meta.name || id,
                    name: meta.name || meta.shortTitle || id,
                    type: t,
                    scope: meta.scope || (isHeb ? 'OT' : 'FULL'),
                    lang: meta.lang || (isHeb ? 'he' : undefined),
                    dir: meta.dir || (isHeb ? 'rtl' : undefined),
                    r2l: isHeb ? true : (meta.r2l !== undefined ? !!meta.r2l : undefined),
                    hasStrong: meta.hasStrong !== undefined ? !!meta.hasStrong : (meta.hasStrongs !== undefined ? !!meta.hasStrongs : true),
                    hasExtendedStrong: meta.hasExtendedStrong !== undefined ? !!meta.hasExtendedStrong : undefined,
                    hasMorph: meta.hasMorph !== undefined ? !!meta.hasMorph : Boolean(meta.morphSchemes || tLow.includes('morf') || tLow.includes('interlinear') || t === 'tagged_es'),
                    hasSegmentation: meta.hasSegmentation !== undefined ? !!meta.hasSegmentation : undefined,
                    hasKetivQere: meta.hasKetivQere !== undefined ? !!meta.hasKetivQere : undefined,
                    hasVariants: meta.hasVariants !== undefined ? !!meta.hasVariants : undefined,
                    hasHebrewRef: meta.hasHebrewRef !== undefined ? !!meta.hasHebrewRef : undefined,
                    isInterlinear: Boolean(meta.isInterlinear || tLow.includes('interlinear') || isHeb),
                    format: 'tokenized',
                    globalNs: '__EXEGESIS_INTERLINEAR__',
                    globalKey: k,
                    morphSchemes: meta.morphSchemes || null
                })) changed = true;
            });
        }

        if (window.__EXEGESIS_LEXICONS__ && typeof window.__EXEGESIS_LEXICONS__ === 'object') {
            Object.keys(window.__EXEGESIS_LEXICONS__).forEach(k => {
                const mod = window.__EXEGESIS_LEXICONS__[k];
                const meta = (mod && mod.metadata) || {};
                const id = meta.id || k;
                if (upsert(state.lexicons, {
                    id,
                    slug: meta.slug || String(id).toLowerCase(),
                    shortTitle: meta.shortTitle || meta.name || id,
                    name: meta.name || meta.shortTitle || id,
                    type: meta.type || 'strong_lexicon',
                    isMultilexicon: Boolean(meta.dictionaries || meta.type === 'strong_multilexicon'),
                    isExtendedStrong: meta.isExtendedStrong !== undefined ? !!meta.isExtendedStrong : String(meta.type || '').toLowerCase().includes('strong_extended'),
                    dictionaries: meta.dictionaries || null,
                    globalNs: '__EXEGESIS_LEXICONS__',
                    globalKey: k
                })) changed = true;
            });
        }

        if (window.__EXEGESIS_MORPH_DICT__ && typeof window.__EXEGESIS_MORPH_DICT__ === 'object') {
            Object.keys(window.__EXEGESIS_MORPH_DICT__).forEach(k => {
                const mod = window.__EXEGESIS_MORPH_DICT__[k];
                const meta = (mod && mod.metadata) || {};
                const id = meta.id || k;
                if (upsert(state.morphDicts, {
                    id,
                    slug: meta.slug || String(id).toLowerCase(),
                    shortTitle: meta.shortTitle || meta.name || id,
                    name: meta.name || meta.shortTitle || id,
                    type: 'morphology_dict',
                    schemes: meta.schemes ? Object.keys(meta.schemes) : [],
                    globalNs: '__EXEGESIS_MORPH_DICT__',
                    globalKey: k
                })) changed = true;
            });
        }

        if (changed) notifyUpdated();
        return changed;
    }

    async function syncFromServer() {
        if (typeof location === 'undefined' || location.protocol === 'file:') {
            scanWindowGlobals();
            return getSnapshot();
        }
        if (state.syncPromise) return await state.syncPromise;
        state.syncPromise = (async () => {
            try {
                const res = await fetch('/api/biblias/catalogo', { cache: 'no-cache' });
                if (res && res.ok) {
                    const data = await res.json();
                    if (data && data.ok && data.catalog) {
                        mergeManifest(data.catalog);
                        state.serverSynced = true;
                        notifyUpdated();
                    }
                }
            } catch (e) {
                // Entorno estático sin servidor Node
            } finally {
                scanWindowGlobals();
                state.syncPromise = null;
            }
            return getSnapshot();
        })();
        return await state.syncPromise;
    }

    function registerResource(category, item) {
        const map = {
            plain: state.plainBibles,
            plainBibles: state.plainBibles,
            tagged: state.taggedBibles,
            taggedBibles: state.taggedBibles,
            interlinear: state.taggedBibles,
            lexicon: state.lexicons,
            lexicons: state.lexicons,
            morph: state.morphDicts,
            morphDicts: state.morphDicts
        };
        const list = map[category];
        if (!list) return false;
        const added = upsert(list, item);
        notifyUpdated();
        return added;
    }

    mergeManifest(DEFAULT_MANIFEST);
    if (window.__EXEGESIS_CUSTOM_CATALOG__) {
        mergeManifest(window.__EXEGESIS_CUSTOM_CATALOG__);
    }
    scanWindowGlobals();

    window.EBIBibleRegistry = {
        getPlainBibles: () => state.plainBibles.slice(),
        getTaggedBibles: () => state.taggedBibles.slice(),
        getLexicons: () => state.lexicons.slice(),
        getMorphDicts: () => state.morphDicts.slice(),
        getPlainById: (id) => state.plainBibles.find(x => String(x.id).toUpperCase() === String(id || '').toUpperCase()) || null,
        getTaggedById: (id) => state.taggedBibles.find(x => String(x.id).toUpperCase() === String(id || '').toUpperCase()) || null,
        getLexiconById: (id) => state.lexicons.find(x => String(x.id).toUpperCase() === String(id || '').toUpperCase()) || null,
        getMorphDictById: (id) => state.morphDicts.find(x => String(x.id).toUpperCase() === String(id || '').toUpperCase()) || null,
        getSnapshot,
        registerResource,
        mergeManifest,
        scanWindowGlobals,
        syncFromServer
    };

    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => { syncFromServer(); });
        } else {
            syncFromServer();
        }
    }
})();
