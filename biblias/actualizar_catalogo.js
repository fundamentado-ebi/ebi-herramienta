#!/usr/bin/env node
// Ejecuta: node biblias/actualizar_catalogo.js
// Escanea biblias/ y biblias/js/ y actualiza biblias/catalogo_custom.js para modo 100% offline (file://)
const fs = require('fs');
const path = require('path');

const BIBLIAS_DIR = __dirname;
const JS_DIR = path.join(BIBLIAS_DIR, 'js');

function readHead(filePath, maxBytes = 8192) {
    const fd = fs.openSync(filePath, 'r');
    try {
        const buf = Buffer.alloc(maxBytes);
        const bytesRead = fs.readSync(fd, buf, 0, maxBytes, 0);
        return buf.slice(0, bytesRead).toString('utf8');
    } finally {
        fs.closeSync(fd);
    }
}

function extractMetadataBlock(headText) {
    const idx = headText.indexOf('"metadata"');
    if (idx === -1) return null;
    const braceStart = headText.indexOf('{', idx);
    if (braceStart === -1) return null;
    let depth = 0, inStr = false, esc = false;
    for (let i = braceStart; i < headText.length; i++) {
        const ch = headText[i];
        if (inStr) {
            if (esc) { esc = false; }
            else if (ch === '\\') { esc = true; }
            else if (ch === '"') { inStr = false; }
        } else {
            if (ch === '"') inStr = true;
            else if (ch === '{') depth++;
            else if (ch === '}') {
                depth--;
                if (depth === 0) {
                    try { return JSON.parse(headText.slice(braceStart, i + 1)); } catch (e) { return null; }
                }
            }
        }
    }
    return null;
}

function extractGlobalNsKey(jsPath) {
    if (!fs.existsSync(jsPath)) return null;
    const head = readHead(jsPath, 512);
    const m = head.match(/window\.(__EXEGESIS_[A-Z_]+__)\s*\[\s*["']([^"']+)["']\s*\]/);
    return m ? { globalNs: m[1], globalKey: m[2] } : null;
}

function scan() {
    const catalog = { plainBibles: [], taggedBibles: [], lexicons: [], morphDicts: [] };
    const files = fs.readdirSync(BIBLIAS_DIR).filter(f => f.endsWith('.json')).sort();

    for (const file of files) {
        const slug = file.replace(/\.json$/i, '');
        const jsonFull = path.join(BIBLIAS_DIR, file);
        const jsFull = path.join(JS_DIR, slug + '.js');
        const head = readHead(jsonFull, 8192);
        const meta = extractMetadataBlock(head);
        const nsInfo = extractGlobalNsKey(jsFull);
        const jsonPath = `./biblias/${file}`;
        const jsPath = fs.existsSync(jsFull) ? `./biblias/js/${slug}.js` : '';

        if (slug === 'strongs_definitions_limpio') {
            catalog.lexicons.push({
                id: 'STRONGS_BASE', slug, shortTitle: 'Strong Base (14,696)',
                name: 'Definiciones Strong Base (Original + Transliteración + Glosa)',
                type: 'strong_base', isMultilexicon: false,
                globalNs: nsInfo ? nsInfo.globalNs : '__EXEGESIS_STRONG__',
                globalKey: nsInfo ? nsInfo.globalKey : 'DEFS',
                jsonPath, jsPath
            });
            continue;
        }
        if (slug === 'rv_1909_strongs') {
            catalog.taggedBibles.push({
                id: 'RV1909', slug, shortTitle: 'RV1909 (Strong)',
                name: 'Biblia Reina-Valera 1909 con Números de Strong',
                type: 'strong_bible', scope: 'FULL', hasStrong: true, hasMorph: false,
                isInterlinear: false, format: 'inline_braces',
                globalNs: nsInfo ? nsInfo.globalNs : '__EXEGESIS_STRONG__',
                globalKey: nsInfo ? nsInfo.globalKey : 'RV1909',
                jsonPath, jsPath
            });
            continue;
        }

        if (meta && meta.type) {
            const t = String(meta.type).toLowerCase();
            if (t === 'morphology_dict' || t.includes('morph')) {
                catalog.morphDicts.push({
                    id: meta.id || slug.toUpperCase(), slug,
                    shortTitle: meta.shortTitle || meta.name || slug,
                    name: meta.name || meta.shortTitle || slug,
                    type: 'morphology_dict',
                    globalNs: nsInfo ? nsInfo.globalNs : '__EXEGESIS_MORPH_DICT__',
                    globalKey: nsInfo ? nsInfo.globalKey : (meta.id || slug.toUpperCase()),
                    jsonPath, jsPath,
                    schemes: meta.schemes ? Object.keys(meta.schemes) : []
                });
            } else if (t.includes('lexicon') || t.includes('strong_extended') || t.includes('strong_dict') || t.includes('dict') || meta.isExtendedStrong === true) {
                const lexObj = {
                    id: meta.id || slug.toUpperCase(), slug,
                    shortTitle: meta.shortTitle || meta.name || slug,
                    name: meta.name || meta.shortTitle || slug,
                    type: meta.type,
                    isMultilexicon: Boolean(meta.dictionaries || t.includes('multilexicon')),
                    globalNs: nsInfo ? nsInfo.globalNs : '__EXEGESIS_LEXICONS__',
                    globalKey: nsInfo ? nsInfo.globalKey : (meta.id || slug.toUpperCase()),
                    jsonPath, jsPath
                };
                if (meta.isExtendedStrong === true || t.includes('strong_extended')) {
                    lexObj.isExtendedStrong = true;
                }
                if (meta.dictionaries) lexObj.dictionaries = meta.dictionaries;
                catalog.lexicons.push(lexObj);
            } else if (t.includes('tagged') || t.includes('interlinear') || t.includes('strong')) {
                const isHeb = t === 'tagged_he' || String(meta.lang || '').toLowerCase() === 'he' || meta.r2l === true || String(meta.dir || '').toLowerCase() === 'rtl';
                const entryObj = {
                    id: meta.id || slug.toUpperCase(), slug,
                    shortTitle: meta.shortTitle || meta.name || slug,
                    name: meta.name || meta.shortTitle || slug,
                    type: meta.type,
                    scope: meta.scope || (isHeb ? 'OT' : 'FULL'),
                    hasStrong: meta.hasStrong !== undefined ? !!meta.hasStrong : (meta.hasStrongs !== undefined ? !!meta.hasStrongs : true),
                    hasMorph: meta.hasMorph !== undefined ? !!meta.hasMorph : Boolean(meta.morphSchemes || t.includes('interlinear') || t.includes('morf') || t === 'tagged_es'),
                    isInterlinear: Boolean(meta.isInterlinear || t.includes('interlinear') || isHeb),
                    format: 'tokenized',
                    globalNs: nsInfo ? nsInfo.globalNs : '__EXEGESIS_INTERLINEAR__',
                    globalKey: nsInfo ? nsInfo.globalKey : (meta.id || slug.toUpperCase()),
                    jsonPath, jsPath
                };
                if (meta.hasExtendedStrong !== undefined) entryObj.hasExtendedStrong = !!meta.hasExtendedStrong;
                if (meta.hasSegmentation !== undefined) entryObj.hasSegmentation = !!meta.hasSegmentation;
                if (meta.hasKetivQere !== undefined) entryObj.hasKetivQere = !!meta.hasKetivQere;
                if (meta.hasVariants !== undefined) entryObj.hasVariants = !!meta.hasVariants;
                if (isHeb) {
                    entryObj.lang = meta.lang || 'he';
                    entryObj.dir = meta.dir || 'rtl';
                    entryObj.r2l = true;
                    if (meta.hasHebrewRef !== undefined) entryObj.hasHebrewRef = !!meta.hasHebrewRef;
                } else {
                    if (meta.lang) entryObj.lang = meta.lang;
                    if (meta.dir) entryObj.dir = meta.dir;
                    if (meta.r2l !== undefined) entryObj.r2l = !!meta.r2l;
                }
                if (meta.morphSchemes) entryObj.morphSchemes = meta.morphSchemes;
                catalog.taggedBibles.push(entryObj);
            }
            continue;
        }

        const id = (nsInfo && nsInfo.globalKey) ? nsInfo.globalKey.toUpperCase() : slug.toUpperCase();
        catalog.plainBibles.push({
            id, slug, shortTitle: id, label: id,
            globalNs: nsInfo ? nsInfo.globalNs : '__EXEGESIS_BIBLES__',
            globalKey: nsInfo ? nsInfo.globalKey : id,
            jsonPath, jsPath
        });
    }
    return catalog;
}

const cat = scan();
const customPath = path.join(BIBLIAS_DIR, 'catalogo_custom.js');
const content = `// Generado automáticamente por biblias/actualizar_catalogo.js\nwindow.__EXEGESIS_CUSTOM_CATALOG__ = ${JSON.stringify(cat, null, 2)};\nif (window.EBIBibleRegistry) { window.EBIBibleRegistry.mergeManifest(window.__EXEGESIS_CUSTOM_CATALOG__); }\n`;
fs.writeFileSync(customPath, content, 'utf8');
console.log('✅ Catálogo offline actualizado en biblias/catalogo_custom.js:');
console.log('   - Biblias de lectura:', cat.plainBibles.length);
console.log('   - Biblias Strong/Interlineales:', cat.taggedBibles.length);
console.log('   - Diccionarios Léxicos:', cat.lexicons.length);
console.log('   - Diccionarios Morfológicos:', cat.morphDicts.length);
