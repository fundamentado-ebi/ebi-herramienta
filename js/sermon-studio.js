/* ============================================================================
   EBI EXÉGESIS — CONSTRUCTOR DE SERMÓN Y PUENTE EXEGÉTICO (v23.1 — FASE 2)
   ----------------------------------------------------------------------------
   Módulo visual de la pestaña `mesa-sermon` (8. Sermón y Púlpito):
     1. Bandeja de Insumos de la Mesa de Trabajo (Pasos 1–6 + Pasaje + Bóveda)
        con inserción en un clic y trazabilidad (`source`).
     2. Constructor modular por bloques arrastrables (10 tipos, 10 colores,
        plantillas homiléticas, huecos [[...]], envío a Bóveda Pastoral).
     3. Estimador de tiempo de predicación en vivo (palabras habladas / PPM).
     4. Previsualización de entregables (Bosquejo, Hoja Congregacional con
        huecos, Diapositivas y Markdown) + persistencia en Coolify/GitHub
        y respaldo local `.json` (0 escrituras en localStorage).
   Exposición global: window.SermonStudio
   ============================================================================ */
(function (global) {
  'use strict';

  const VERSION = '23.8-order';
  const MOUNT_ID = 'sermonStudioMount';
  const TAB_ID = 'mesa-sermon';

  const COLOR_SWATCHES = [
    { id: 'indigo',  hex: '#4f46e5', label: 'Índigo' },
    { id: 'violet',  hex: '#7c3aed', label: 'Violeta' },
    { id: 'blue',    hex: '#2563eb', label: 'Azul' },
    { id: 'sky',     hex: '#0284c7', label: 'Celeste' },
    { id: 'slate',   hex: '#475569', label: 'Pizarra' },
    { id: 'teal',    hex: '#0d9488', label: 'Turquesa' },
    { id: 'amber',   hex: '#d97706', label: 'Ámbar' },
    { id: 'orange',  hex: '#ea580c', label: 'Naranja' },
    { id: 'emerald', hex: '#059669', label: 'Esmeralda' },
    { id: 'rose',    hex: '#e11d48', label: 'Rosa púlpito' }
  ];

  const ui = {
    initialized: false,
    activeView: 'editor', // 'editor' | 'outline' | 'handout' | 'slides' | 'markdown'
    trayCollapsed: false,
    trayFilter: 'all',    // 'all' | 'pasaje' | 'morfologia' | 'markup' | 'fraseo' | 'arcing' | 'diagramming' | 'compendio' | 'boveda'
    metaOpen: true,
    coreOpen: true,
    editorFontSize: 16,
    handoutFillBlanks: true,
    mdIncludePrompts: false,
    collapsedBlocks: new Set(),
    workbenchItems: [],
    vaultNotesCache: [],
    vaultLoadedOnce: false,
    draggingBlockId: null,
    saving: false,
    sermon: null,
    sermonPath: '',
    sermonSha: '',
    dirty: false,
    env: null,
    seriesList: [],
    modal: null,          // null | { type: 'templates' | 'open' | 'drafts', loading, items, filterQ, filterSeries, filterStatus, error }
    deskMountedSlot: null // 'left' | 'right' | null
  };

  function store() {
    return global.EBISermonStore || null;
  }

  function toast(msg) {
    if (global.EBIWorkspaceBridge && typeof global.EBIWorkspaceBridge.showToast === 'function') {
      global.EBIWorkspaceBridge.showToast(msg);
      return;
    }
    const el = document.getElementById('pzStatusToast');
    if (el) {
      el.textContent = msg;
      el.classList.add('show');
      clearTimeout(toast._t);
      toast._t = setTimeout(() => el.classList.remove('show'), 3200);
    }
  }

  function esc(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function countWords(text) {
    const clean = String(text || '').replace(/<[^>]+>/g, ' ').trim();
    if (!clean) return 0;
    return clean.split(/\s+/).filter(Boolean).length;
  }

  function formatBlockDuration(words, wpm) {
    if (!words) return '0 s';
    const secs = Math.round((words / (wpm || 130)) * 60);
    if (secs < 60) return `${secs} s`;
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return s > 0 ? `${m}m ${s}s` : `${m}m`;
  }

  function getBlockDef(type) {
    const st = store();
    if (st && st.BLOCK_TYPES && st.BLOCK_TYPES[type]) return st.BLOCK_TYPES[type];
    return { id: 'explanation', label: 'Explicación', icon: '📝', color: 'slate' };
  }

  function markDirty() {
    ui.dirty = true;
    if (store() && ui.sermon) {
      store().setCurrentSermon(ui.sermon, { path: ui.sermonPath, sha: ui.sermonSha, dirty: true });
    }
    updateLiveHeaderStats();
  }

  function ensureActiveSermon() {
    if (ui.sermon) return ui.sermon;
    const st = store();
    if (st) {
      const snap = st.getStateSnapshot();
      if (snap && snap.currentSermon) {
        ui.sermon = snap.currentSermon;
        ui.sermonPath = snap.currentSermonPath || '';
        ui.sermonSha = snap.currentSermonSha || '';
        ui.dirty = Boolean(snap.dirtySermon);
        return ui.sermon;
      }
      const pInfo = readActivePassageInfo();
      ui.sermon = st.createSermonFromTemplate('tpl_expositivo_clasico', {
        title: pInfo.ref ? `Sermón sobre ${pInfo.ref}` : 'Nuevo sermón expositivo',
        passage: pInfo.ref || '',
        passageRefs: pInfo.ref ? [pInfo.ref] : []
      });
      st.setCurrentSermon(ui.sermon, { path: '', sha: '', dirty: false });
      ui.dirty = false;
      return ui.sermon;
    }
    ui.sermon = {
      schemaVersion: 'ebi-sermon-v1',
      id: 'sermon_local',
      meta: { title: 'Nuevo sermón', subtitle: '', series: '', passage: '', passageRefs: [], studyRef: '', preachDate: new Date().toISOString().slice(0, 10), occasion: '', status: 'borrador', targetMinutes: 40, wpm: 130, tags: [] },
      core: { exegeticalIdea: '', homileticalProposition: '', purpose: '' },
      blocks: [],
      deliveryLog: []
    };
    return ui.sermon;
  }

  // ============================================================================
  // LECTURA DEL PASAJE ACTIVO Y DE TODOS LOS MÓDULOS DE LA MESA (PASOS 1–6)
  // ============================================================================
  function readActivePassageInfo() {
    const versionEl = document.getElementById('phrasingBibleVersion');
    const bookEl = document.getElementById('bibleBook');
    const chEl = document.getElementById('bibleChapter');
    const vsEl = document.getElementById('bibleVerseStart');
    const veEl = document.getElementById('bibleVerseEnd');
    const badgeEl = document.getElementById('activePassageLabel');

    const version = versionEl ? String(versionEl.value || 'LBLA').trim() : 'LBLA';
    let bookName = '';
    if (bookEl && bookEl.value) {
      bookName = String(bookEl.value).split('|')[0].trim();
    }
    const ch = chEl ? String(chEl.value || '').trim() : '';
    const vs = vsEl ? String(vsEl.value || '').trim() : '';
    const ve = veEl ? String(veEl.value || '').trim() : '';

    let ref = '';
    if (badgeEl && badgeEl.textContent && badgeEl.textContent.trim() && badgeEl.textContent.trim() !== '—') {
      ref = badgeEl.textContent.trim();
    } else if (bookName && ch) {
      ref = vs ? (ve && ve !== vs ? `${bookName} ${ch}:${vs}-${ve}` : `${bookName} ${ch}:${vs}`) : `${bookName} ${ch}`;
    }

    return { version, bookName, chapter: Number(ch) || 1, vStart: Number(vs) || 1, vEnd: Number(ve) || Number(vs) || 1, ref };
  }

  function tryResolveLocalBibleText(pInfo) {
    if (!pInfo || !pInfo.bookName) return '';
    // 1. Intentar leer texto ya cargado en cualquiera de los talleres activos
    const studios = [
      () => global.CompendiumStudio && global.CompendiumStudio.getState && global.CompendiumStudio.getState(),
      () => global.MorphologyStudio && global.MorphologyStudio.getState && global.MorphologyStudio.getState(),
      () => global.MarkupStudio && global.MarkupStudio.getState && global.MarkupStudio.getState(),
      () => global.PhrasingStudio && global.PhrasingStudio.getState && global.PhrasingStudio.getState(),
      () => global.ArcingStudio && global.ArcingStudio.getState && global.ArcingStudio.getState()
    ];
    for (const getter of studios) {
      try {
        const s = getter();
        if (!s) continue;
        const candidate = s.passageText || s.rawText || s.sourceText || s.text || '';
        if (typeof candidate === 'string' && candidate.trim().length > 10) {
          return candidate.trim();
        }
      } catch (e) {}
    }

    // 2. Intentar consultar la Biblia en memoria (window.__EXEGESIS_BIBLES__)
    try {
      const bibles = global.__EXEGESIS_BIBLES__ || {};
      const ver = bibles[pInfo.version] || bibles[String(pInfo.version || '').toUpperCase()] || Object.values(bibles)[0];
      if (ver && typeof ver === 'object') {
        const norm = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '');
        const targetBook = norm(pInfo.bookName);
        const bookKey = Object.keys(ver).find(k => norm(k) === targetBook || norm(k).startsWith(targetBook));
        if (bookKey && ver[bookKey]) {
          const chData = ver[bookKey][String(pInfo.chapter)] || ver[bookKey][pInfo.chapter];
          if (chData && typeof chData === 'object') {
            const lines = [];
            const start = Math.max(1, pInfo.vStart || 1);
            const end = Math.max(start, pInfo.vEnd || start);
            for (let v = start; v <= end; v++) {
              const vt = chData[String(v)] || chData[v];
              if (vt) lines.push(`${v} ${String(vt).trim()}`);
            }
            if (lines.length) return lines.join('\n');
          }
        }
      }
    } catch (e) {}

    return '';
  }

  function collectWorkbenchInputs() {
    const items = [];
    const pInfo = readActivePassageInfo();
    const passageText = tryResolveLocalBibleText(pInfo);

    if (pInfo.ref || passageText) {
      items.push({
        uid: 'wb_pasaje_actual',
        module: 'pasaje',
        moduleLabel: 'Pasaje Activo',
        accent: '#4f46e5',
        blockType: 'scripture',
        title: pInfo.ref ? `${pInfo.ref} (${pInfo.version})` : `Pasaje actual (${pInfo.version})`,
        content: passageText || `[Pasaje fijado: ${pInfo.ref} · ${pInfo.version}]`,
        ref: pInfo.ref
      });
    }

    // 1. Morfología (9 Colores)
    try {
      if (global.MorphologyStudio && typeof global.MorphologyStudio.getState === 'function') {
        const ms = global.MorphologyStudio.getState() || {};
        if (ms.summaryNote && String(ms.summaryNote).trim()) {
          items.push({
            uid: 'wb_morf_summary',
            module: 'morfologia',
            moduleLabel: '1. Morfología',
            accent: '#0d9488',
            blockType: 'exegesis',
            title: 'Síntesis gramatical (Morfología)',
            content: String(ms.summaryNote).trim(),
            ref: ms.passageRef || pInfo.ref
          });
        }
        // Notas en palabras individuales (si existen)
        const wordNotes = ms.wordNotes || ms.notes || null;
        if (wordNotes && typeof wordNotes === 'object' && !Array.isArray(wordNotes)) {
          Object.entries(wordNotes).forEach(([k, val], idx) => {
            const txt = typeof val === 'string' ? val.trim() : (val && val.text ? String(val.text).trim() : '');
            if (!txt) return;
            const strongMatch = txt.match(/\b([HG]\d{1,5}[A-Z]?)\b/i);
            items.push({
              uid: `wb_morf_w_${idx}`,
              module: 'morfologia',
              moduleLabel: '1. Morfología',
              accent: '#0d9488',
              blockType: 'exegesis',
              title: `Nota de palabra (${(val && val.word) || k})`,
              content: txt,
              ref: ms.passageRef || pInfo.ref,
              strong: strongMatch ? strongMatch[1].toUpperCase() : ''
            });
          });
        }
      }
    } catch (e) {}

    // 2. Markup (7 Lentes)
    try {
      if (global.MarkupStudio && typeof global.MarkupStudio.getState === 'function') {
        const mk = global.MarkupStudio.getState() || {};
        const lensLabels = {
          attention: 'Lente 1 · Atención',
          questions: 'Lente 2 · Preguntas',
          topics: 'Lente 3 · Temas / Tópicos',
          commands: 'Lente 4 · Mandatos+ y Anclas',
          context: 'Lente 5 · Contexto',
          transitions: 'Lente 6 · Transiciones',
          theology: 'Lente 7 · Teología'
        };
        const notes = mk.lensNotes || {};
        Object.keys(lensLabels).forEach(lid => {
          const val = notes[lid];
          if (val && String(val).trim()) {
            items.push({
              uid: `wb_mk_${lid}`,
              module: 'markup',
              moduleLabel: '2. Markup',
              accent: '#2563eb',
              blockType: lid === 'commands' ? 'application' : 'exegesis',
              title: lensLabels[lid],
              content: String(val).trim(),
              ref: mk.passageRef || pInfo.ref
            });
          }
        });
      }
    } catch (e) {}

    // 3. Fraseo DIALS (Saborear)
    try {
      if (global.PhrasingStudio && typeof global.PhrasingStudio.getState === 'function') {
        const ph = global.PhrasingStudio.getState() || {};
        const savor = ph.savor || {};
        const map = [
          { k: 'mainIdea', title: 'Idea Central (Fraseo DIALS)', blockType: 'proposition', accent: '#7c3aed' },
          { k: 'head',     title: 'Saborear · Cabeza (Verdad)',  blockType: 'explanation', accent: '#2563eb' },
          { k: 'heart',    title: 'Saborear · Corazón (Afectos)', blockType: 'application', accent: '#059669' },
          { k: 'hands',    title: 'Saborear · Manos (Obediencia)', blockType: 'application', accent: '#059669' }
        ];
        map.forEach(m => {
          if (savor[m.k] && String(savor[m.k]).trim()) {
            items.push({
              uid: `wb_ph_${m.k}`,
              module: 'fraseo',
              moduleLabel: '3. Fraseo DIALS',
              accent: m.accent,
              blockType: m.blockType,
              title: m.title,
              content: String(savor[m.k]).trim(),
              ref: ph.passageRef || pInfo.ref
            });
          }
        });
      }
    } catch (e) {}

    // 4. Arcing (Punto Principal y Aplicación)
    try {
      if (global.ArcingStudio && typeof global.ArcingStudio.getState === 'function') {
        const ar = global.ArcingStudio.getState() || {};
        if (ar.mainSummary && String(ar.mainSummary).trim()) {
          items.push({
            uid: 'wb_arc_main',
            module: 'arcing',
            moduleLabel: '4. Arcing',
            accent: '#7c3aed',
            blockType: 'proposition',
            title: 'Main Point Summary (Arcing)',
            content: String(ar.mainSummary).trim(),
            ref: ar.passageRef || pInfo.ref
          });
        }
        if (ar.application && String(ar.application).trim()) {
          items.push({
            uid: 'wb_arc_app',
            module: 'arcing',
            moduleLabel: '4. Arcing',
            accent: '#059669',
            blockType: 'application',
            title: 'Aplicación desde Arcing',
            content: String(ar.application).trim(),
            ref: ar.passageRef || pInfo.ref
          });
        }
      }
    } catch (e) {}

    // 5. Diagramming (Síntesis)
    try {
      if (global.DiagrammingStudio && typeof global.DiagrammingStudio.getState === 'function') {
        const dg = global.DiagrammingStudio.getState() || {};
        if (dg.summaryNote && String(dg.summaryNote).trim()) {
          items.push({
            uid: 'wb_diag_sum',
            module: 'diagramming',
            moduleLabel: '5. Diagramming',
            accent: '#0d9488',
            blockType: 'exegesis',
            title: 'Síntesis sintáctica (Diagramming)',
            content: String(dg.summaryNote).trim(),
            ref: dg.passageRef || pInfo.ref
          });
        }
      }
    } catch (e) {}

    // 6. Compendio y Bosquejo (lectura inteligente conocida + dinámica de cualquier campo textual/lista)
    try {
      if (global.CompendiumStudio && typeof global.CompendiumStudio.getState === 'function') {
        const cs = global.CompendiumStudio.getState() || {};
        const knownFields = [
          { key: 'mainIdea',         label: 'Idea Central (Compendio)',        blockType: 'proposition' },
          { key: 'bigIdea',          label: 'Gran Idea (Compendio)',           blockType: 'proposition' },
          { key: 'exegeticalIdea',   label: 'Idea Exegética (Compendio)',      blockType: 'proposition' },
          { key: 'centralTruth',     label: 'Verdad Central (Compendio)',      blockType: 'proposition' },
          { key: 'thesis',           label: 'Tesis Exegética (Compendio)',     blockType: 'proposition' },
          { key: 'outline',          label: 'Bosquejo del Compendio',          blockType: 'heading' },
          { key: 'homileticOutline', label: 'Bosquejo Homilético (Compendio)', blockType: 'heading' },
          { key: 'sermonOutline',    label: 'Bosquejo de Enseñanza (Compendio)', blockType: 'heading' },
          { key: 'generalNotes',     label: 'Notas Generales del Compendio',   blockType: 'explanation' },
          { key: 'myBibleNotes',     label: 'Notas My Bible (Compendio)',      blockType: 'exegesis' },
          { key: 'savorHead',        label: 'Savor · Cabeza (Compendio)',      blockType: 'explanation' },
          { key: 'savorHeart',       label: 'Savor · Corazón (Compendio)',     blockType: 'application' },
          { key: 'savorHands',       label: 'Savor · Manos (Compendio)',       blockType: 'application' },
          { key: 'application',      label: 'Aplicación Final (Compendio)',    blockType: 'application' },
          { key: 'paraphrase',       label: 'Paráfrasis del Pasaje',           blockType: 'explanation' }
        ];
        const consumedKeys = new Set([
          'passageRef', 'passageText', 'rawText', 'sourceText', 'text', 'version', 'bibleVersion',
          'activeTab', 'subTab', 'viewMode', 'rightTab', 'updatedAt', 'createdAt', 'id', 'book', 'chapter'
        ]);
        knownFields.forEach(kf => {
          consumedKeys.add(kf.key);
          const val = cs[kf.key];
          if (typeof val === 'string' && val.trim()) {
            items.push({
              uid: `wb_comp_${kf.key}`,
              module: 'compendio',
              moduleLabel: '6. Compendio',
              accent: '#b45309',
              blockType: kf.blockType,
              compField: kf.key,
              title: kf.label,
              content: val.trim(),
              ref: cs.passageRef || pInfo.ref
            });
          }
        });
        // Captura dinámica de cualquier otro campo textual o lista de puntos que tenga CompendiumStudio
        Object.keys(cs).forEach(k => {
          if (consumedKeys.has(k) || k.startsWith('_')) return;
          const val = cs[k];
          if (typeof val === 'string' && val.trim().length >= 6) {
            const niceLabel = k.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase());
            const bType = /idea|tesis|propos|truth/i.test(k) ? 'proposition'
              : (/outline|bosquejo|punto/i.test(k) ? 'heading'
              : (/aplic|savor|mano|coraz/i.test(k) ? 'application' : 'exegesis'));
            items.push({
              uid: `wb_comp_dyn_${k}`,
              module: 'compendio',
              moduleLabel: '6. Compendio',
              accent: '#b45309',
              blockType: bType,
              compField: k,
              title: `${niceLabel} (Compendio)`,
              content: val.trim(),
              ref: cs.passageRef || pInfo.ref
            });
          } else if (Array.isArray(val) && val.length) {
            const lines = val.map(x => (typeof x === 'string' ? x : (x && (x.title || x.text || x.label || x.content) ? `${x.title || x.label || ''}${x.text || x.content ? ': ' + (x.text || x.content) : ''}` : ''))).map(x => String(x || '').trim()).filter(Boolean);
            if (lines.length) {
              const niceLabel = k.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase());
              items.push({
                uid: `wb_comp_arr_${k}`,
                module: 'compendio',
                moduleLabel: '6. Compendio',
                accent: '#b45309',
                blockType: /outline|bosquejo|point|punto/i.test(k) ? 'heading' : 'explanation',
                compField: k,
                title: `${niceLabel} (Compendio)`,
                content: lines.join('\n'),
                ref: cs.passageRef || pInfo.ref
              });
            }
          }
        });
      }
    } catch (e) {}

    // 6.5 Notas compartidas por Versículo (EBIVerseNotes)
    try {
      if (global.EBIVerseNotes && typeof global.EBIVerseNotes.getAllNotes === 'function') {
        global.EBIVerseNotes.getAllNotes().forEach((vn, idx) => {
          if (!vn || !vn.note) return;
          items.push({
            uid: `wb_vnote_${idx}_${vn.key}`,
            module: 'pasaje',
            moduleLabel: '📖 Nota Versículo',
            accent: '#d97706',
            blockType: 'exegesis',
            title: `Nota de versículo · ${vn.ref}`,
            content: vn.note,
            ref: vn.ref
          });
        });
      }
    } catch (e) {}

    // 7. Bóveda Pastoral (si hay notas cargadas en memoria)
    (ui.vaultNotesCache || []).forEach(n => {
      items.push({
        uid: `wb_vault_${n.id}`,
        module: 'boveda',
        moduleLabel: `Bóveda · ${n.category}`,
        accent: '#d97706',
        blockType: n.category === 'ilustracion' ? 'illustration' : (n.category === 'cita' ? 'quote' : (n.category === 'aplicacion' ? 'application' : 'exegesis')),
        title: n.title,
        content: n.body + (n.authorOrSource ? `\n— ${n.authorOrSource}` : ''),
        ref: (n.refs && n.refs[0]) || '',
        strong: (n.strongs && n.strongs[0]) || '',
        vaultNoteId: n.id
      });
    });

    ui.workbenchItems = items;
    return items;
  }

  // ============================================================================
  // ACCIONES SOBRE EL SERMÓN Y SUS BLOQUES
  // ============================================================================
  function addBlock(type, insertAfterIndex, overrides) {
    const s = ensureActiveSermon();
    const st = store();
    const blk = st ? st.createBlock(type, overrides) : Object.assign({
      id: 'blk_' + Date.now().toString(36),
      type: type || 'explanation',
      title: getBlockDef(type).label,
      content: '',
      color: getBlockDef(type).color,
      includeInOutline: false,
      includeInHandout: false,
      includeInSlides: false
    }, overrides || {});

    if (typeof insertAfterIndex === 'number' && insertAfterIndex >= 0 && insertAfterIndex < s.blocks.length) {
      s.blocks.splice(insertAfterIndex + 1, 0, blk);
    } else {
      s.blocks.push(blk);
    }
    markDirty();
    ui.activeView = 'editor';
    render();
    setTimeout(() => {
      const card = document.querySelector(`.esm-block[data-block-id="${blk.id}"]`);
      if (card) {
        card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        const titleInput = card.querySelector('.esm-block-title-input');
        if (titleInput && !overrides) titleInput.focus();
      }
    }, 40);
    return blk;
  }

  function addWorkbenchItemToSermon(uid) {
    const item = ui.workbenchItems.find(x => x.uid === uid);
    if (!item) return;
    const st = store();
    const blk = st
      ? st.buildBlockFromWorkbenchItem({
          module: item.module,
          blockType: item.blockType,
          title: item.title,
          content: item.content,
          ref: item.ref,
          strong: item.strong,
          vaultNoteId: item.vaultNoteId
        })
      : {
          id: 'blk_' + Date.now().toString(36),
          type: item.blockType || 'exegesis',
          title: item.title,
          content: item.content,
          color: getBlockDef(item.blockType).color,
          source: { module: item.module, ref: item.ref || '', strong: item.strong || '' }
        };

    const s = ensureActiveSermon();
    if (!s.meta.passage && item.ref) s.meta.passage = item.ref;
    s.blocks.push(blk);
    markDirty();
    ui.activeView = 'editor';
    render();
    toast(`✅ Agregado al sermón: ${item.title}`);
  }

  function sendWorkbenchItemToCore(uid, coreField) {
    const item = ui.workbenchItems.find(x => x.uid === uid);
    if (!item) return;
    const s = ensureActiveSermon();
    const cur = String(s.core[coreField] || '').trim();
    s.core[coreField] = cur ? `${cur}\n${item.content}` : item.content;
    ui.coreOpen = true;
    markDirty();
    render();
    const labels = { exegeticalIdea: 'Idea Exegética', homileticalProposition: 'Proposición Homilética', purpose: 'Propósito Pastoral' };
    toast(`🎯 Enviado a ${labels[coreField] || coreField}`);
  }

  function importAllWorkbenchFindings() {
    collectWorkbenchInputs();
    const s = ensureActiveSermon();
    const candidates = ui.workbenchItems.filter(it => it.module !== 'boveda');
    if (!candidates.length) {
      toast('ℹ️ No hay notas ni hallazgos activos en los Pasos 1–6 todavía.');
      return;
    }
    const existingContents = new Set(s.blocks.map(b => `${b.title}::${String(b.content || '').trim()}`));
    let added = 0;
    candidates.forEach(item => {
      const sig = `${item.title}::${String(item.content || '').trim()}`;
      if (existingContents.has(sig)) return;
      const st = store();
      const blk = st ? st.buildBlockFromWorkbenchItem(item) : null;
      if (blk) {
        s.blocks.push(blk);
        existingContents.add(sig);
        added++;
      }
      if (!s.meta.passage && item.ref) s.meta.passage = item.ref;
      if (item.uid === 'wb_arc_main' && !s.core.exegeticalIdea) s.core.exegeticalIdea = item.content;
      if (item.uid === 'wb_ph_mainIdea' && !s.core.homileticalProposition) s.core.homileticalProposition = item.content;
    });
    if (added === 0) {
      toast('ℹ️ Todos los hallazgos actuales de la Mesa ya estaban en tu sermón.');
      return;
    }
    markDirty();
    ui.activeView = 'editor';
    render();
    toast(`⚡ Se importaron ${added} hallazgo(s) de la Mesa de Trabajo al sermón.`);
  }

  function importCompendiumToSermon() {
    collectWorkbenchInputs();
    const s = ensureActiveSermon();
    const compItems = ui.workbenchItems.filter(it => it.module === 'compendio');
    if (!compItems.length) {
      toast('ℹ️ 6. Compendio aún no tiene notas escritas. Escribe tu síntesis en Compendio o usa «⚡ Importar hallazgos de la Mesa».');
      return;
    }

    const existingSigs = new Set(s.blocks.map(b => `${b.title}::${String(b.content || '').trim()}`));
    let addedBlocks = 0;
    let filledCore = 0;

    compItems.forEach(item => {
      if (!s.meta.passage && item.ref) s.meta.passage = item.ref;
      const cf = String(item.compField || '').toLowerCase();
      // Alimentar directamente el Núcleo Homilético si corresponde
      if ((cf === 'exegeticalidea' || cf === 'thesis' || cf === 'mainidea') && !s.core.exegeticalIdea) {
        s.core.exegeticalIdea = item.content;
        filledCore++;
      } else if ((cf === 'bigidea' || cf === 'centraltruth') && !s.core.homileticalProposition) {
        s.core.homileticalProposition = item.content;
        filledCore++;
      } else if ((cf === 'application' || cf === 'savorhands') && !s.core.purpose) {
        s.core.purpose = item.content;
        filledCore++;
      }

      // Si es un bosquejo multilínea, convertir cada punto numerado/romano en un bloque de encabezado o subpunto
      if (item.blockType === 'heading' && item.content.includes('\n')) {
        const lines = item.content.split('\n').map(l => l.trim()).filter(Boolean);
        lines.forEach(ln => {
          const isSub = /^([-•*]|\s*[a-z]\)|\s*\d+\.\d+)/i.test(ln);
          const cleanTitle = ln.replace(/^[-•*]\s*/, '');
          const sig = `${cleanTitle}::`;
          if (existingSigs.has(sig)) return;
          const st = store();
          const blk = st ? st.createBlock(isSub ? 'subheading' : 'heading', {
            title: cleanTitle,
            content: '',
            source: { module: 'compendio', ref: item.ref || '' }
          }) : null;
          if (blk) {
            s.blocks.push(blk);
            existingSigs.add(sig);
            addedBlocks++;
          }
        });
        return;
      }

      const sig = `${item.title}::${String(item.content || '').trim()}`;
      if (existingSigs.has(sig)) return;
      const st = store();
      const blk = st ? st.buildBlockFromWorkbenchItem(item) : null;
      if (blk) {
        s.blocks.push(blk);
        existingSigs.add(sig);
        addedBlocks++;
      }
    });

    if (addedBlocks === 0 && filledCore === 0) {
      toast('ℹ️ Todo el contenido actual del Compendio ya estaba importado en este sermón.');
      return;
    }
    ui.coreOpen = true;
    markDirty();
    ui.activeView = 'editor';
    render();
    toast(`📚 Compendio importado: ${addedBlocks} bloque(s) y ${filledCore} campo(s) del núcleo.`);
  }

  function captureActivePassageBlock() {
    const pInfo = readActivePassageInfo();
    const text = tryResolveLocalBibleText(pInfo);
    const s = ensureActiveSermon();
    if (pInfo.ref && !s.meta.passage) {
      s.meta.passage = pInfo.ref;
    }
    addBlock('scripture', -1, {
      title: pInfo.ref ? `Texto base: ${pInfo.ref} (${pInfo.version})` : `Texto base (${pInfo.version})`,
      content: text || (pInfo.ref ? `Pasaje seleccionado: ${pInfo.ref} (${pInfo.version}). Pega aquí el texto o cárgalo en un taller.` : ''),
      source: { module: 'pasaje', ref: pInfo.ref || '' }
    });
    toast(text ? `📖 Texto de ${pInfo.ref} capturado en el sermón.` : '📖 Bloque de Texto base creado.');
  }

  function moveBlock(blockId, delta) {
    const s = ensureActiveSermon();
    const idx = s.blocks.findIndex(b => b.id === blockId);
    if (idx < 0) return;
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= s.blocks.length) return;
    const [moved] = s.blocks.splice(idx, 1);
    s.blocks.splice(nextIdx, 0, moved);
    markDirty();
    render();
  }

  function reorderBlock(draggedId, targetId) {
    if (!draggedId || !targetId || draggedId === targetId) return;
    const s = ensureActiveSermon();
    const fromIdx = s.blocks.findIndex(b => b.id === draggedId);
    const toIdx = s.blocks.findIndex(b => b.id === targetId);
    if (fromIdx < 0 || toIdx < 0) return;
    const [moved] = s.blocks.splice(fromIdx, 1);
    s.blocks.splice(toIdx, 0, moved);
    markDirty();
    render();
  }

  function duplicateBlock(blockId) {
    const s = ensureActiveSermon();
    const idx = s.blocks.findIndex(b => b.id === blockId);
    if (idx < 0) return;
    const orig = s.blocks[idx];
    const copy = Object.assign({}, orig, {
      id: 'blk_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5),
      title: orig.title ? `${orig.title} (copia)` : 'Copia'
    });
    s.blocks.splice(idx + 1, 0, copy);
    markDirty();
    render();
  }

  function deleteBlock(blockId) {
    const s = ensureActiveSermon();
    const idx = s.blocks.findIndex(b => b.id === blockId);
    if (idx < 0) return;
    s.blocks.splice(idx, 1);
    ui.collapsedBlocks.delete(blockId);
    markDirty();
    render();
  }

  function changeBlockType(blockId, newType) {
    const s = ensureActiveSermon();
    const blk = s.blocks.find(b => b.id === blockId);
    if (!blk) return;
    const def = getBlockDef(newType);
    blk.type = def.id;
    blk.color = def.color;
    blk.level = def.id === 'heading' ? 1 : (def.id === 'subheading' ? 2 : undefined);
    if (def.id === 'prompt') {
      blk.includeInOutline = false;
      blk.includeInHandout = false;
      blk.includeInSlides = false;
    }
    markDirty();
    render();
  }

  function changeBlockColor(blockId, colorId) {
    const s = ensureActiveSermon();
    const blk = s.blocks.find(b => b.id === blockId);
    if (!blk) return;
    blk.color = colorId;
    markDirty();
    render();
  }

  function wrapSelectionAsBlank(blockId) {
    const ta = document.querySelector(`.esm-block[data-block-id="${blockId}"] .esm-block-content-area`);
    const s = ensureActiveSermon();
    const blk = s.blocks.find(b => b.id === blockId);
    if (!ta || !blk) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const val = ta.value;
    if (start === end) {
      const insert = '[[palabra clave]]';
      ta.value = val.slice(0, start) + insert + val.slice(end);
      ta.focus();
      ta.setSelectionRange(start + 2, start + insert.length - 2);
    } else {
      const selected = val.slice(start, end);
      const wrapped = (selected.startsWith('[[') && selected.endsWith(']]'))
        ? selected.slice(2, -2)
        : `[[${selected}]]`;
      ta.value = val.slice(0, start) + wrapped + val.slice(end);
      ta.focus();
      ta.setSelectionRange(start, start + wrapped.length);
    }
    blk.content = ta.value;
    markDirty();
    updateBlockWordBadge(blockId);
  }

  async function sendBlockToVault(blockId) {
    const st = store();
    if (!st) return;
    const s = ensureActiveSermon();
    const blk = s.blocks.find(b => b.id === blockId);
    if (!blk || (!blk.title.trim() && !blk.content.trim())) {
      toast('⚠️ El bloque está vacío.');
      return;
    }
    const catMap = {
      illustration: 'ilustracion',
      quote: 'cita',
      exegesis: 'exegesis',
      application: 'aplicacion',
      heading: 'bosquejo',
      proposition: 'doctrina'
    };
    const res = await st.saveVaultNote({
      category: catMap[blk.type] || 'personal',
      title: blk.title || 'Nota desde sermón',
      body: blk.content || blk.title,
      refs: s.meta.passage ? [s.meta.passage] : [],
      strongs: (blk.source && blk.source.strong) ? [blk.source.strong] : [],
      tags: s.meta.tags || [],
      usedInSermons: [s.id]
    });
    if (res.ok) {
      blk.vaultNoteId = res.note && res.note.id;
      toast(res.savedLocally
        ? '🏛️ Nota guardada en Bóveda en memoria (exporta la bóveda en .json para respaldo local).'
        : '🏛️ Nota guardada en tu Bóveda Pastoral (GitHub).');
      await refreshVaultCache(false);
    } else {
      toast('❌ ' + (res.error || 'No se pudo guardar en la Bóveda.'));
    }
  }

  // ============================================================================
  // PERSISTENCIA (COOLIFY / GITHUB + LOCAL .JSON + BORRADORES)
  // ============================================================================
  async function refreshEnvAndIndexes(force) {
    const st = store();
    if (!st) return;
    ui.env = await st.detectMode(Boolean(force));
    if (ui.env && ui.env.canUseGithub) {
      const idxRes = await st.listSermons(null, { refresh: Boolean(force) });
      if (idxRes && idxRes.ok && Array.isArray(idxRes.series)) {
        ui.seriesList = idxRes.series.map(x => x.name);
      }
      await st.getTemplates();
    }
    render();
  }

  async function refreshVaultCache(force) {
    const st = store();
    if (!st) return;
    const r = await st.getNotesVault(null, { refresh: Boolean(force) });
    if (r && r.ok && r.vault && Array.isArray(r.vault.notes)) {
      ui.vaultNotesCache = r.vault.notes;
      ui.vaultLoadedOnce = true;
      collectWorkbenchInputs();
      render();
    }
  }

  async function handleSaveSermon() {
    const st = store();
    if (!st || ui.saving) return;
    const s = ensureActiveSermon();
    ui.saving = true;
    render();
    try {
      const res = await st.saveSermon(s, {
        path: ui.sermonPath || undefined,
        sha: ui.sermonSha || undefined,
        autoDownloadIfLocal: true
      });
      if (res.ok) {
        ui.sermon = res.sermon || s;
        if (res.path) ui.sermonPath = res.path;
        if (res.sha) ui.sermonSha = res.sha;
        ui.dirty = false;
        if (res.savedLocally) {
          toast('💾 Sermón descargado en tu PC (.sermon.json).');
        } else {
          toast(`☁️ Sermón guardado en GitHub (${res.path}).`);
          const idxRes = await st.listSermons(null, { refresh: true });
          if (idxRes && idxRes.ok && Array.isArray(idxRes.series)) {
            ui.seriesList = idxRes.series.map(x => x.name);
          }
        }
      } else {
        toast('❌ ' + (res.error || 'Error guardando el sermón.'));
        if (res.savedDraftLocally) {
          ui.env = await st.detectMode(true);
        }
      }
    } finally {
      ui.saving = false;
      render();
    }
  }

  async function handleImportLocalJson() {
    const st = store();
    if (!st) return;
    try {
      const file = await st.pickJsonFile();
      if (!file) return;
      const res = await st.importSermonJsonFile(file);
      if (res.ok && res.sermon) {
        ui.sermon = res.sermon;
        ui.sermonPath = '';
        ui.sermonSha = '';
        ui.dirty = true;
        ui.modal = null;
        ui.activeView = 'editor';
        render();
        toast(`📂 Sermón cargado desde PC: ${ui.sermon.meta.title}`);
      }
    } catch (e) {
      toast('❌ Archivo JSON inválido: ' + e.message);
    }
  }

  function handleExportLocalJson() {
    const st = store();
    if (!st) return;
    const r = st.exportSermonJson(ensureActiveSermon());
    if (r && r.ok) toast(`⬇️ Exportado: ${r.filename}`);
  }


  // ============================================================================
  // MEJORA 1 (v23.5): AUTO-INSERCIÓN DE VERSÍCULOS DESDE LAS 9 BIBLIAS LOCALES
  // ============================================================================
  const BOOK_ALIASES = [
    ['Génesis', ['gn', 'gen', 'genesis']],
    ['Éxodo', ['ex', 'exo', 'exodo', 'exod']],
    ['Levítico', ['lv', 'lev', 'levitico']],
    ['Números', ['nm', 'num', 'numeros']],
    ['Deuteronomio', ['dt', 'deut', 'deuteronomio']],
    ['Josué', ['jos', 'josue', 'josh']],
    ['Jueces', ['jue', 'jueces', 'judg']],
    ['Rut', ['rt', 'rut', 'ruth']],
    ['1 Samuel', ['1s', '1sam', '1samuel', '1 sm']],
    ['2 Samuel', ['2s', '2sam', '2samuel', '2 sm']],
    ['1 Reyes', ['1r', '1re', '1rey', '1reyes', '1kgs', '1ki']],
    ['2 Reyes', ['2r', '2re', '2rey', '2reyes', '2kgs', '2ki']],
    ['1 Crónicas', ['1cr', '1cro', '1cronicas', '1chr']],
    ['2 Crónicas', ['2cr', '2cro', '2cronicas', '2chr']],
    ['Esdras', ['esd', 'esdras', 'ezra']],
    ['Nehemías', ['neh', 'nehemias']],
    ['Ester', ['est', 'ester', 'esther']],
    ['Job', ['job']],
    ['Salmos', ['sal', 'salmo', 'salmos', 'ps', 'psa', 'psalm', 'psalms']],
    ['Proverbios', ['pr', 'pro', 'prov', 'proverbios']],
    ['Eclesiastés', ['ec', 'ecl', 'eclesiastes', 'eccl']],
    ['Cantares', ['cnt', 'cant', 'cantares', 'song']],
    ['Isaías', ['is', 'isa', 'isaias']],
    ['Jeremías', ['jer', 'jeremias']],
    ['Lamentaciones', ['lm', 'lam', 'lamentaciones']],
    ['Ezequiel', ['ez', 'eze', 'ezeq', 'ezequiel']],
    ['Daniel', ['dn', 'dan', 'daniel']],
    ['Oseas', ['os', 'ose', 'oseas', 'hos']],
    ['Joel', ['jl', 'joe', 'joel']],
    ['Amós', ['am', 'amo', 'amos']],
    ['Abdías', ['abd', 'abdias', 'obad']],
    ['Jonás', ['jon', 'jonas', 'jonah']],
    ['Miqueas', ['mi', 'miq', 'miqueas', 'mic']],
    ['Nahum', ['nah', 'nahum']],
    ['Habacuc', ['hab', 'habacuc']],
    ['Sofonías', ['sof', 'sofonias', 'zeph']],
    ['Hageo', ['ha', 'hag', 'hageo']],
    ['Zacarías', ['zac', 'zacarias', 'zech']],
    ['Malaquías', ['mal', 'malaquias']],
    ['Mateo', ['mt', 'mat', 'mateo', 'matt']],
    ['Marcos', ['mr', 'mc', 'mar', 'marcos', 'mark']],
    ['Lucas', ['lc', 'lu', 'luc', 'lucas', 'luke']],
    ['Juan', ['jn', 'jua', 'juan', 'john']],
    ['Hechos', ['hch', 'hec', 'hechos', 'acts']],
    ['Romanos', ['ro', 'rom', 'romanos']],
    ['1 Corintios', ['1co', '1cor', '1corintios']],
    ['2 Corintios', ['2co', '2cor', '2corintios']],
    ['Gálatas', ['ga', 'gal', 'galatas']],
    ['Efesios', ['ef', 'efe', 'efesios', 'eph']],
    ['Filipenses', ['fil', 'flp', 'filipenses', 'phil']],
    ['Colosenses', ['col', 'colosenses']],
    ['1 Tesalonicenses', ['1ts', '1tes', '1tesalonicenses', '1th']],
    ['2 Tesalonicenses', ['2ts', '2tes', '2tesalonicenses', '2th']],
    ['1 Timoteo', ['1ti', '1tim', '1timoteo']],
    ['2 Timoteo', ['2ti', '2tim', '2timoteo']],
    ['Tito', ['tit', 'tito', 'titus']],
    ['Filemón', ['flm', 'filemon', 'phlm']],
    ['Hebreos', ['he', 'heb', 'hebreos']],
    ['Santiago', ['stg', 'sant', 'santiago', 'jas', 'james']],
    ['1 Pedro', ['1p', '1pe', '1ped', '1pedro', '1pet']],
    ['2 Pedro', ['2p', '2pe', '2ped', '2pedro', '2pet']],
    ['1 Juan', ['1jn', '1jua', '1juan', '1john']],
    ['2 Juan', ['2jn', '2jua', '2juan', '2john']],
    ['3 Juan', ['3jn', '3jua', '3juan', '3john']],
    ['Judas', ['jud', 'judas', 'jude']],
    ['Apocalipsis', ['ap', 'apo', 'apoc', 'apocalipsis', 'rev']]
  ];

  function getAvailableBibleVersions() {
    if (global.EBIBibleRegistry && typeof global.EBIBibleRegistry.getPlainBibles === 'function') {
      const list = global.EBIBibleRegistry.getPlainBibles().map(x => String(x.id).toUpperCase());
      if (list.length) return list;
    }
    if (global.ExegesisBibleStore && typeof global.ExegesisBibleStore.getAvailableVersions === 'function') {
      const list = global.ExegesisBibleStore.getAvailableVersions();
      if (list.length) return list;
    }
    return ['LBLA', 'NBLA', 'RVR1960', 'NVI', 'NTV', 'RVC', 'DHH94I', 'DHHS94', 'TLAI'];
  }

  function parseBibleRefString(rawStr) {
    const clean = String(rawStr || '').trim().replace(/[–—]/g, '-');
    const m = clean.match(/^([1-3]?\s*[a-zA-ZáéíóúÁÉÍÓÚñÑ\.]+)\s+(\d+)(?:[:\.,]\s*(\d+)(?:\s*-\s*(\d+))?)?$/);
    if (!m) return null;
    const rawBook = m[1].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[\.\s]+/g, '');
    let bookName = '';
    for (let i = 0; i < BOOK_ALIASES.length; i++) {
      const [canonical, aliases] = BOOK_ALIASES[i];
      const normCan = canonical.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '');
      if (rawBook === normCan || aliases.includes(rawBook)) {
        bookName = canonical;
        break;
      }
    }
    if (!bookName) {
      for (let i = 0; i < BOOK_ALIASES.length; i++) {
        const [canonical] = BOOK_ALIASES[i];
        const normCan = canonical.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '');
        if (normCan.startsWith(rawBook) && rawBook.length >= 2) {
          bookName = canonical;
          break;
        }
      }
    }
    if (!bookName) return null;
    const chapter = Math.max(1, Number(m[2]) || 1);
    const vStart = m[3] ? Math.max(1, Number(m[3])) : 1;
    const vEnd = m[4] ? Math.max(vStart, Number(m[4])) : (m[3] ? vStart : 200);
    const formattedRef = m[3]
      ? (m[4] && Number(m[4]) !== vStart ? `${bookName} ${chapter}:${vStart}-${vEnd}` : `${bookName} ${chapter}:${vStart}`)
      : `${bookName} ${chapter}`;
    return { bookName, chapter, vStart, vEnd, formattedRef };
  }

  async function lookupVersesFromLocalBibles(refStr, version) {
    const parsed = parseBibleRefString(refStr);
    if (!parsed) return { ok: false, error: 'Escribe una cita válida, por ejemplo: Col 2:14, Ro 8:28-30 o Sal 23:1-3.' };
    const ver = String(version || 'LBLA').toUpperCase();
    let lines = [];

    // 1. Vía oficial: ExegesisBibleStore.getVersesForPassage
    if (global.ExegesisBibleStore && typeof global.ExegesisBibleStore.getVersesForPassage === 'function') {
      try {
        const verses = await global.ExegesisBibleStore.getVersesForPassage(ver, parsed.bookName, parsed.chapter, parsed.vStart, parsed.vEnd);
        if (Array.isArray(verses) && verses.length) {
          lines = verses.map(v => {
            if (typeof v === 'string') return v.trim();
            const num = v.verse || v.v || v.num || '';
            const txt = String(v.text || v.content || '').trim();
            return num ? `${num} ${txt}` : txt;
          }).filter(Boolean);
        }
      } catch (e) {}
    }

    // 2. Respaldo directo en memoria window.__EXEGESIS_BIBLES__
    if (!lines.length && global.__EXEGESIS_BIBLES__) {
      try {
        const bibles = global.__EXEGESIS_BIBLES__;
        const bObj = bibles[ver] || Object.values(bibles)[0];
        if (bObj && typeof bObj === 'object') {
          const norm = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '');
          const tb = norm(parsed.bookName);
          const bk = Object.keys(bObj).find(k => norm(k) === tb || norm(k).startsWith(tb));
          const chObj = bk && bObj[bk] && (bObj[bk][String(parsed.chapter)] || bObj[bk][parsed.chapter]);
          if (chObj && typeof chObj === 'object') {
            const nums = Object.keys(chObj).map(Number).filter(n => n >= parsed.vStart && n <= parsed.vEnd).sort((a, b) => a - b);
            lines = nums.map(n => `${n} ${String(chObj[String(n)] || chObj[n] || '').trim()}`).filter(Boolean);
          }
        }
      } catch (e) {}
    }

    if (!lines.length) {
      return { ok: false, error: `No se encontró «${parsed.formattedRef}» en ${ver}. Verifica el capítulo/versículo o prueba otra versión.` };
    }
    return {
      ok: true,
      ref: parsed.formattedRef,
      version: ver,
      text: lines.join('\n'),
      formattedBlock: `«${lines.join(' ')}» (${parsed.formattedRef} ${ver})`
    };
  }

  function openVersePickerModal(targetBlockId) {
    const pInfo = readActivePassageInfo();
    ui.modal = {
      type: 'verse-picker',
      targetBlockId: targetBlockId || '',
      refInput: pInfo.ref || 'Col 2:14',
      version: pInfo.version || 'LBLA',
      loading: false,
      result: null,
      error: ''
    };
    render();
    setTimeout(() => {
      const inp = document.getElementById('esmVerseRefInput');
      if (inp) { inp.focus(); inp.select(); }
    }, 30);
  }

  async function runVerseLookupInModal() {
    if (!ui.modal || ui.modal.type !== 'verse-picker') return;
    const refVal = ((document.getElementById('esmVerseRefInput') || {}).value || ui.modal.refInput || '').trim();
    const verVal = ((document.getElementById('esmVerseVerSelect') || {}).value || ui.modal.version || 'LBLA').trim();
    ui.modal.refInput = refVal;
    ui.modal.version = verVal;
    ui.modal.loading = true;
    ui.modal.error = '';
    render();

    const res = await lookupVersesFromLocalBibles(refVal, verVal);
    if (!ui.modal || ui.modal.type !== 'verse-picker') return;
    ui.modal.loading = false;
    if (res.ok) {
      ui.modal.result = res;
      ui.modal.error = '';
    } else {
      ui.modal.result = null;
      ui.modal.error = res.error;
    }
    render();
  }

  function confirmInsertVerseFromModal(asNewBlock) {
    if (!ui.modal || !ui.modal.result) return;
    const r = ui.modal.result;
    const s = ensureActiveSermon();
    if (!asNewBlock && ui.modal.targetBlockId) {
      const blk = s.blocks.find(b => b.id === ui.modal.targetBlockId);
      if (blk) {
        const cur = String(blk.content || '').trim();
        blk.content = cur ? `${cur}\n\n${r.formattedBlock}` : r.formattedBlock;
        markDirty();
        ui.modal = null;
        render();
        toast(`📖 Insertado ${r.ref} (${r.version}) en el bloque.`);
        return;
      }
    }
    ui.modal = null;
    addBlock('scripture', undefined, {
      title: `${r.ref} (${r.version})`,
      content: r.text,
      source: { module: 'biblia_local', ref: r.ref }
    });
    toast(`📖 Bloque creado con ${r.ref} (${r.version}).`);
  }

  // ============================================================================
  // MEJORA 2 (v23.5): GUARDAR ESTRUCTURA ACTUAL COMO PLANTILLA PERSONALIZADA
  // ============================================================================
  function openSaveTemplateModal() {
    const s = ensureActiveSermon();
    ui.modal = {
      type: 'save-template',
      tplName: s.meta.title ? `Plantilla · ${s.meta.title.slice(0, 36)}` : 'Mi plantilla expositiva',
      tplDesc: 'Estructura personalizada basada en mi esquema de predicación.',
      targetMinutes: s.meta.targetMinutes || 40,
      saving: false
    };
    render();
    setTimeout(() => {
      const inp = document.getElementById('esmSaveTplName');
      if (inp) { inp.focus(); inp.select(); }
    }, 30);
  }

  async function handleSaveCustomTemplate() {
    const st = store();
    if (!st || !ui.modal || ui.modal.type !== 'save-template') return;
    const s = ensureActiveSermon();
    const name = ((document.getElementById('esmSaveTplName') || {}).value || '').trim();
    const description = ((document.getElementById('esmSaveTplDesc') || {}).value || '').trim();
    const targetMinutes = Math.max(5, Math.min(180, Number((document.getElementById('esmSaveTplMin') || {}).value) || 40));
    if (!name) {
      toast('⚠️ Escribe un nombre para la plantilla.');
      return;
    }

    const existingRes = await st.getTemplates();
    const list = (existingRes && Array.isArray(existingRes.templates)) ? existingRes.templates.slice() : st.DEFAULT_TEMPLATES.slice();
    const newTpl = {
      id: 'tpl_custom_' + Date.now().toString(36),
      name,
      description,
      targetMinutes,
      isCustom: true,
      blocks: (s.blocks || []).map(b => ({
        type: b.type,
        level: b.level,
        title: b.title || getBlockDef(b.type).label,
        content: '',
        color: b.color || getBlockDef(b.type).color,
        includeInOutline: Boolean(b.includeInOutline),
        includeInHandout: Boolean(b.includeInHandout),
        includeInSlides: Boolean(b.includeInSlides)
      }))
    };

    list.push(newTpl);
    ui.modal.saving = true;
    render();
    const res = await st.saveTemplates(list);
    if (res.ok) {
      ui.modal = null;
      render();
      toast(res.savedLocally
        ? `💾 Plantilla «${name}» guardada en sesión local.`
        : `☁️ Plantilla «${name}» guardada en GitHub (sermones/_plantillas.json).`);
    } else {
      ui.modal.saving = false;
      render();
      toast('❌ ' + (res.error || 'No se pudo guardar la plantilla.'));
    }
  }

  async function handleDeleteCustomTemplate(tplId, tplName) {
    const st = store();
    if (!st) return;
    if (!global.confirm(`¿Eliminar la plantilla personalizada «${tplName}»?`)) return;
    const existingRes = await st.getTemplates();
    const list = ((existingRes && Array.isArray(existingRes.templates)) ? existingRes.templates : []).filter(t => t.id !== tplId);
    const res = await st.saveTemplates(list);
    if (res.ok) {
      toast('🗑️ Plantilla eliminada.');
      await openTemplatesModal();
    } else {
      toast('❌ ' + (res.error || 'No se pudo eliminar la plantilla.'));
    }
  }

  // ============================================================================
  // MEJORA 3 (v23.5): AUDITORÍA EXEGÉTICA/HOMILÉTICA DEL SERMÓN CON IA (MESA-AI)
  // ============================================================================
  function sendSermonToAiAudit() {
    if (global.EBIAccessControl && typeof global.EBIAccessControl.canAccessModule === 'function' && !global.EBIAccessControl.canAccessModule('mesa-ai')) {
      toast('🔒 El Asistente Exegético IA está reservado al Administrador.');
      return;
    }
    const s = ensureActiveSermon();
    const st = store();
    const md = st ? st.buildSermonMarkdown(s, { includePrompts: false }) : '';
    const prompt = [
      'SOLICITUD DE AUDITORÍA HOMILÉTICA Y FIDELIDAD TEXTUAL (EBI):',
      'Instrucciones estrictas: sé totalmente neutral en lo doctrinal (no presupongas sistemas teológicos externos), prioriza 100 % lo que declara textualmente el pasaje bíblico y evalúa:',
      '1. Fidelidad de la Idea Exegética y la Proposición Homilética al flujo real del pasaje base.',
      '2. Coherencia lógica y transiciones entre los puntos principales y subpuntos.',
      '3. Si algún bloque introduce afirmaciones no sustentadas en el texto o pierde el hilo argumental.',
      '4. Claridad de la aplicación práctica (Cabeza, Corazón, Manos) y ajuste al tiempo objetivo.',
      '',
      '--- BORRADOR DEL SERMÓN ---',
      md
    ].join('\n');

    parkSermonTabIfNeeded();
    if (global.EBIBiblearcDesk && typeof global.EBIBiblearcDesk.openModule === 'function') {
      global.EBIBiblearcDesk.openModule('mesa-ai');
    } else if (typeof global.openSubTab === 'function') {
      global.openSubTab(null, 'mesa-ai', 'mesa-tab');
    }

    setTimeout(() => {
      const aiInput = document.getElementById('aiInput');
      if (aiInput) {
        aiInput.value = prompt;
        aiInput.focus();
        aiInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      toast('✨ Sermón enviado al Asistente Exegético IA. Pulsa «Analizar Directo» o «Copiar Prompt».');
    }, 80);
  }

  // ---- Modales (Nuevo desde plantilla / Abrir de GitHub / Borradores Coolify) ----
  async function openTemplatesModal() {
    const st = store();
    let templates = st ? st.DEFAULT_TEMPLATES : [];
    if (st) {
      const res = await st.getTemplates();
      if (res && res.ok && Array.isArray(res.templates)) templates = res.templates;
    }
    ui.modal = { type: 'templates', templates };
    render();
  }

  function startNewFromTemplate(tplId) {
    const st = store();
    if (!st) return;
    if (ui.dirty && !global.confirm('Tienes cambios sin guardar en el sermón actual. ¿Crear uno nuevo de todas formas?')) {
      return;
    }
    const pInfo = readActivePassageInfo();
    if (tplId === '__blank__') {
      ui.sermon = st.createEmptySermon({
        meta: {
          title: pInfo.ref ? `Sermón sobre ${pInfo.ref}` : 'Nuevo sermón en blanco',
          passage: pInfo.ref || '',
          passageRefs: pInfo.ref ? [pInfo.ref] : []
        },
        blocks: [st.createBlock('scripture', { title: pInfo.ref ? `Texto base: ${pInfo.ref}` : 'Texto base' })]
      });
    } else {
      ui.sermon = st.createSermonFromTemplate(tplId, {
        title: pInfo.ref ? `Sermón sobre ${pInfo.ref}` : undefined,
        passage: pInfo.ref || '',
        passageRefs: pInfo.ref ? [pInfo.ref] : []
      });
    }
    ui.sermonPath = '';
    ui.sermonSha = '';
    ui.dirty = true;
    ui.modal = null;
    ui.activeView = 'editor';
    st.setCurrentSermon(ui.sermon, { path: '', sha: '', dirty: true });
    render();
    toast('✨ Nuevo sermón creado.');
  }

  async function openLibraryModal() {
    const st = store();
    ui.modal = { type: 'open', loading: true, items: [], series: [], filterQ: '', filterSeries: '', filterStatus: '', error: '' };
    render();
    if (!st) return;
    ui.env = await st.detectMode(false);
    const res = await st.listSermons(null, { refresh: true });
    if (res.ok) {
      ui.modal.loading = false;
      ui.modal.items = res.items || [];
      ui.modal.series = res.series || [];
      ui.seriesList = (res.series || []).map(x => x.name);
    } else {
      ui.modal.loading = false;
      ui.modal.error = res.error || 'No se pudo cargar la biblioteca de sermones.';
    }
    render();
  }

  async function loadSermonFromGithub(pathStr) {
    const st = store();
    if (!st) return;
    if (ui.dirty && !global.confirm('Tienes cambios sin guardar. ¿Abrir el sermón seleccionado y reemplazar el actual?')) {
      return;
    }
    const res = await st.getSermon({ path: pathStr });
    if (!res.ok) {
      toast('❌ ' + (res.error || 'No se pudo abrir el sermón.'));
      return;
    }
    ui.sermon = res.sermon;
    ui.sermonPath = res.path || pathStr;
    ui.sermonSha = res.sha || '';
    ui.dirty = false;
    ui.modal = null;
    ui.activeView = 'editor';
    render();
    toast(`📂 Sermón abierto: ${ui.sermon.meta.title}`);
  }

  async function deleteSermonFromGithub(pathStr, titleStr) {
    const st = store();
    if (!st) return;
    if (!global.confirm(`¿Eliminar permanentemente el sermón «${titleStr}» de GitHub?`)) return;
    const res = await st.deleteSermon({ path: pathStr });
    if (!res.ok) {
      toast('❌ ' + (res.error || 'No se pudo eliminar.'));
      return;
    }
    toast('🗑️ Sermón eliminado de GitHub.');
    if (ui.sermonPath === pathStr) {
      ui.sermonPath = '';
      ui.sermonSha = '';
    }
    await openLibraryModal();
  }

  async function openDraftsModal() {
    const st = store();
    ui.modal = { type: 'drafts', loading: true, drafts: [], error: '' };
    render();
    if (!st) return;
    const res = await st.listServerDrafts();
    ui.modal.loading = false;
    if (res.ok) ui.modal.drafts = res.drafts || [];
    else ui.modal.error = res.error || 'No se pudieron consultar los borradores.';
    render();
  }

  async function recoverServerDraft(fileName) {
    const st = store();
    if (!st) return;
    const res = await st.getServerDraft(fileName);
    if (!res.ok || !res.draft || !res.draft.record) {
      toast('❌ No se pudo recuperar el borrador.');
      return;
    }
    ui.sermon = st.normalizeSermon(res.draft.record);
    ui.sermonPath = res.draft._targetPath || '';
    ui.sermonSha = '';
    ui.dirty = true;
    ui.modal = null;
    ui.activeView = 'editor';
    st.setCurrentSermon(ui.sermon, { path: ui.sermonPath, sha: '', dirty: true });
    render();
    toast('♻️ Borrador recuperado desde Coolify. Pulsa «Guardar» para sincronizarlo en GitHub.');
  }

  async function discardServerDraft(fileName) {
    const st = store();
    if (!st) return;
    if (!global.confirm(`¿Descartar el borrador local «${fileName}» del servidor Coolify?`)) return;
    const res = await st.deleteServerDraft(fileName);
    if (res.ok) {
      toast('🗑️ Borrador descartado.');
      ui.env = await st.detectMode(true);
      await openDraftsModal();
    }
  }

  // ============================================================================
  // ACTUALIZACIONES EN VIVO SIN PERDER EL FOCO AL ESCRIBIR
  // ============================================================================
  function updateLiveHeaderStats() {
    const st = store();
    const s = ensureActiveSermon();
    const est = st ? st.estimateSermonTime(s) : { spokenWords: 0, estimatedMinutes: 0, targetMinutes: 40, wpm: 130, status: 'under' };
    s.meta.wordCount = est.spokenWords;
    s.meta.estimatedMinutes = est.estimatedMinutes;

    const dirtyEl = document.getElementById('esmDirtyBadge');
    if (dirtyEl) dirtyEl.style.display = ui.dirty ? 'inline-flex' : 'none';

    const pillEl = document.getElementById('esmPacePill');
    if (pillEl) {
      pillEl.className = `esm-pace-pill ${est.status}`;
      pillEl.innerHTML = `⏱️ <strong>~${est.estimatedMinutes} min</strong> / ${est.targetMinutes} min · ${est.spokenWords} pal. (${est.wpm} ppm)`;
    }
    const barFill = document.getElementById('esmPaceBarFill');
    if (barFill) {
      const pct = Math.min(100, Math.round((est.estimatedMinutes / Math.max(1, est.targetMinutes)) * 100));
      barFill.className = `esm-pace-bar-fill ${est.status}`;
      barFill.style.width = `${pct}%`;
    }
  }

  function updateBlockWordBadge(blockId) {
    const s = ensureActiveSermon();
    const blk = s.blocks.find(b => b.id === blockId);
    const el = document.querySelector(`.esm-block[data-block-id="${blockId}"] .esm-block-wc`);
    if (el && blk) {
      const w = countWords(blk.title) + countWords(blk.content);
      const dur = formatBlockDuration(w, s.meta.wpm);
      el.textContent = blk.type === 'prompt' ? `${w} pal. (no suma tiempo)` : `${w} pal. · ~${dur}`;
    }
    updateLiveHeaderStats();
  }

  // ============================================================================
  // RENDERIZADO DE INTERFAZ
  // ============================================================================
  function renderTopbar(s, est) {
    const env = ui.env || { mode: 'local-fallback', canUseGithub: false, pendingSermonDrafts: 0 };
    const envClass = env.canUseGithub ? 'is-github' : 'is-local';
    const envLabel = env.canUseGithub
      ? `☁️ GitHub (${env.sermonsFolder || 'sermones'}/)`
      : (env.mode === 'server-admin-no-token' ? '⚠️ Sin GITHUB_TOKEN' : '💾 Local (.json)');

    const draftsBtn = (env.pendingSermonDrafts > 0)
      ? `<button type="button" class="esm-btn warning sm" data-action="open-drafts" title="Recuperar borradores protegidos en el volumen Coolify">📌 ${env.pendingSermonDrafts} Borrador(es)</button>`
      : '';

    const saveLabel = ui.saving
      ? 'Guardando…'
      : (env.canUseGithub ? '☁️ Guardar en GitHub' : '💾 Guardar (.json)');

    return `
      <div class="esm-topbar">
        <div class="esm-topbar-left">
          <span class="esm-title-badge">🎤 Constructor de Sermón</span>
          <span class="esm-env-pill ${envClass}" title="${esc(env.reason || '')}">${esc(envLabel)}</span>
          <span id="esmDirtyBadge" class="esm-dirty-dot" style="display:${ui.dirty ? 'inline-flex' : 'none'};">● Sin guardar</span>
          ${draftsBtn}
        </div>
        <div class="esm-topbar-right">
          <button type="button" class="esm-btn sm ${ui.trayCollapsed ? '' : 'active'}" data-action="toggle-tray" title="Mostrar u ocultar la Bandeja de Insumos de la Mesa de Trabajo">◫ Insumos</button>
          <button type="button" class="esm-btn sm" data-action="font-dec" title="Reducir letra del editor">A−</button>
          <span style="font-size:0.75rem;font-weight:700;color:var(--esm-text-muted);">${ui.editorFontSize}px</span>
          <button type="button" class="esm-btn sm" data-action="font-inc" title="Aumentar letra del editor">A+</button>
          <button type="button" class="esm-btn sm" data-action="open-templates" title="Crear nuevo sermón desde plantilla homilética">➕ Nuevo</button>
          <button type="button" class="esm-btn sm" data-action="open-vault" title="Abrir Bóveda Pastoral de notas, ilustraciones y citas">🏛️ Bóveda</button>
          <button type="button" class="esm-btn sm" data-action="open-series" title="Abrir Gestor de Series y Calendario de Sermones">📅 Series</button>
          <button type="button" class="esm-btn sm" data-action="open-library" title="Abrir sermón desde GitHub o desde PC (.json)">📂 Abrir</button>
          <button type="button" class="esm-btn primary sm" data-action="save-sermon" ${ui.saving ? 'disabled' : ''} title="Guardar cambios (Ctrl+S)">${saveLabel}</button>
          <button type="button" class="esm-btn sm" data-action="export-json" title="Descargar copia local .sermon.json">⬇️ .json</button>
          <button type="button" class="esm-btn sm" data-action="open-verse-picker" title="Buscar e insertar versículos desde tus 9 Biblias locales">📖 + Versículo</button>
          ${!(global.EBIAccessControl && typeof global.EBIAccessControl.canAccessModule === 'function' && !global.EBIAccessControl.canAccessModule('mesa-ai')) ? '<button type="button" class="esm-btn sm" data-action="audit-sermon-ai" title="Enviar este sermón al Asistente Exegético IA para auditar fidelidad al texto">✨ Auditar IA</button>' : ''}
          <button type="button" class="esm-btn success sm" data-action="open-podium" title="Abrir Modo Púlpito a pantalla completa con cronómetro (F9)">🎙️ Modo Púlpito</button>
        </div>
      </div>
    `;
  }

  function renderSubbar(s, est) {
    const pct = Math.min(100, Math.round((est.estimatedMinutes / Math.max(1, est.targetMinutes)) * 100));
    const tabs = [
      { id: 'editor',   label: `🧱 Bloques (${s.blocks.length})` },
      { id: 'outline',  label: '🗂️ Bosquejo' },
      { id: 'handout',  label: '📄 Hoja Iglesia' },
      { id: 'slides',   label: '🖥️ Diapositivas' },
      { id: 'markdown', label: '📝 Markdown' }
    ];
    return `
      <div class="esm-subbar">
        <div class="esm-view-tabs" role="tablist">
          ${tabs.map(t => `<button type="button" class="esm-view-tab ${ui.activeView === t.id ? 'active' : ''}" data-view="${t.id}" role="tab" aria-selected="${ui.activeView === t.id}">${t.label}</button>`).join('')}
        </div>
        <div class="esm-timer-box">
          <div id="esmPacePill" class="esm-pace-pill ${est.status}" title="Cálculo en tiempo real excluyendo indicaciones de púlpito (Prompts)">
            ⏱️ <strong>~${est.estimatedMinutes} min</strong> / ${est.targetMinutes} min · ${est.spokenWords} pal. (${est.wpm} ppm)
          </div>
          <div class="esm-pace-bar" title="Progreso respecto a tu tiempo objetivo">
            <div id="esmPaceBarFill" class="esm-pace-bar-fill ${est.status}" style="width:${pct}%;"></div>
          </div>
        </div>
      </div>
    `;
  }

  function renderWorkbenchTray() {
    const filters = [
      { id: 'all',         label: 'Todos' },
      { id: 'pasaje',      label: 'Pasaje' },
      { id: 'morfologia',  label: '1. Morf.' },
      { id: 'markup',      label: '2. Markup' },
      { id: 'fraseo',      label: '3. Fraseo' },
      { id: 'arcing',      label: '4. Arcing' },
      { id: 'diagramming', label: '5. Diag.' },
      { id: 'compendio',   label: '6. Comp.' },
      { id: 'boveda',      label: '🏛️ Bóveda' }
    ];

    const filtered = ui.trayFilter === 'all'
      ? ui.workbenchItems
      : ui.workbenchItems.filter(it => it.module === ui.trayFilter);

    const cardsHtml = filtered.length
      ? filtered.map(it => `
          <div class="esm-input-card" style="border-left-color:${esc(it.accent || '#2563eb')};">
            <div class="esm-input-card-head">
              <span>${esc(it.moduleLabel)}</span>
              ${it.strong ? `<span>${esc(it.strong)}</span>` : (it.ref ? `<span>${esc(it.ref)}</span>` : '')}
            </div>
            <div class="esm-input-card-title">${esc(it.title)}</div>
            <div class="esm-input-card-body">${esc(it.content)}</div>
            <div class="esm-input-card-btns">
              <button type="button" class="esm-btn primary xs" data-action="wb-add" data-uid="${esc(it.uid)}">➕ Al sermón</button>
              <button type="button" class="esm-btn xs" data-action="wb-prop" data-uid="${esc(it.uid)}" title="Enviar a Proposición Homilética">🎯 Proposición</button>
              <button type="button" class="esm-btn xs" data-action="wb-exeg" data-uid="${esc(it.uid)}" title="Enviar a Idea Exegética">📖 Idea Exeg.</button>
            </div>
          </div>
        `).join('')
      : `<div class="esm-empty-tray">
           ${ui.trayFilter === 'boveda'
             ? 'Tu Bóveda Pastoral aún no tiene notas cargadas.<br><br><button type="button" class="esm-btn sm" data-action="load-vault">🔄 Consultar Bóveda</button>'
             : 'No se detectaron notas en este filtro.<br>Toma apuntes en los Pasos 1–6 de la Mesa o pulsa <strong>🔄 Actualizar</strong>.'}
         </div>`;

    return `
      <aside class="esm-tray" aria-label="Bandeja de insumos de la Mesa de Trabajo">
        <div class="esm-tray-header">
          <span class="esm-tray-title">📥 Insumos de la Mesa (${ui.workbenchItems.length})</span>
          <button type="button" class="esm-btn xs" data-action="refresh-wb" title="Leer hallazgos actuales de los Pasos 1–6">🔄</button>
        </div>
        <div class="esm-tray-actions">
          <button type="button" class="esm-btn primary sm" data-action="import-compendium" title="Trae tu Compendio (Idea, Bosquejo y Notas My Bible) estructurado en bloques del sermón">📚 Importar Compendio → Sermón</button>
          <button type="button" class="esm-btn sm" data-action="import-all-wb" title="Trae en un clic todos los hallazgos escritos en los Pasos 1–6 sin duplicados">⚡ Importar toda la Mesa (1–6)</button>
          <button type="button" class="esm-btn sm" data-action="capture-passage" title="Inserta un bloque de Texto base con el pasaje activo">📖 Capturar pasaje activo</button>
        </div>
        <div class="esm-tray-filters">
          ${filters.map(f => `<button type="button" class="esm-filter-chip ${ui.trayFilter === f.id ? 'active' : ''}" data-tray-filter="${f.id}">${f.label}</button>`).join('')}
        </div>
        <div class="esm-tray-list">
          ${cardsHtml}
        </div>
      </aside>
    `;
  }

  function renderMetaAndCore(s) {
    const st = store();
    const statuses = st ? st.SERMON_STATUSES : [
      { id: 'borrador', label: 'Borrador' },
      { id: 'en_preparacion', label: 'En preparación' },
      { id: 'listo', label: 'Listo para púlpito' },
      { id: 'predicado', label: 'Predicado' },
      { id: 'archivado', label: 'Archivado' }
    ];
    const tagsStr = Array.isArray(s.meta.tags) ? s.meta.tags.join(', ') : '';

    return `
      <div class="esm-panel-card">
        <div class="esm-panel-summary" data-action="toggle-meta">
          <span>📋 Datos del Sermón — <strong>${esc(s.meta.title || 'Sin título')}</strong> ${s.meta.passage ? `(${esc(s.meta.passage)})` : ''}</span>
          <span>${ui.metaOpen ? '▾ Ocultar' : '▸ Mostrar'}</span>
        </div>
        ${ui.metaOpen ? `
          <div class="esm-meta-grid">
            <div class="esm-field span-2">
              <label for="esmFieldTitle">Título del Sermón</label>
              <input id="esmFieldTitle" class="esm-input" data-meta="title" value="${esc(s.meta.title)}" placeholder="Ej. Trasladados al Reino de su amado Hijo" />
            </div>
            <div class="esm-field">
              <label for="esmFieldPassage">Pasaje Bíblico</label>
              <input id="esmFieldPassage" class="esm-input" data-meta="passage" value="${esc(s.meta.passage)}" placeholder="Ej. Colosenses 1:13-20" />
            </div>
            <div class="esm-field">
              <label for="esmFieldSeries">Serie</label>
              <input id="esmFieldSeries" class="esm-input" list="esmSeriesDatalist" data-meta="series" value="${esc(s.meta.series)}" placeholder="Ej. Colosenses" />
              <datalist id="esmSeriesDatalist">
                ${ui.seriesList.map(sn => `<option value="${esc(sn)}"></option>`).join('')}
              </datalist>
            </div>
            <div class="esm-field">
              <label for="esmFieldSubtitle">Subtítulo / Enfoque</label>
              <input id="esmFieldSubtitle" class="esm-input" data-meta="subtitle" value="${esc(s.meta.subtitle)}" placeholder="Subtítulo opcional" />
            </div>
            <div class="esm-field">
              <label for="esmFieldDate">Fecha de Predicación</label>
              <input id="esmFieldDate" type="date" class="esm-input" data-meta="preachDate" value="${esc(s.meta.preachDate)}" />
            </div>
            <div class="esm-field">
              <label for="esmFieldStatus">Estado</label>
              <select id="esmFieldStatus" class="esm-select" data-meta="status">
                ${statuses.map(o => `<option value="${esc(o.id)}" ${s.meta.status === o.id ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
              </select>
            </div>
            <div class="esm-field">
              <label for="esmFieldOccasion">Ocasión / Reunión</label>
              <input id="esmFieldOccasion" class="esm-input" data-meta="occasion" value="${esc(s.meta.occasion)}" placeholder="Culto dominical, Escuela bíblica…" />
            </div>
            <div class="esm-field">
              <label for="esmFieldTargetMin">Meta (min) / Ritmo (ppm)</label>
              <div style="display:flex;gap:6px;">
                <input id="esmFieldTargetMin" type="number" min="5" max="180" class="esm-input" data-meta="targetMinutes" value="${esc(s.meta.targetMinutes)}" title="Duración objetivo en minutos" />
                <input id="esmFieldWpm" type="number" min="80" max="240" class="esm-input" data-meta="wpm" value="${esc(s.meta.wpm)}" title="Palabras por minuto de predicación" />
              </div>
            </div>
            <div class="esm-field span-2">
              <label for="esmFieldTags">Etiquetas temáticas (separadas por coma)</label>
              <input id="esmFieldTags" class="esm-input" data-meta="tags" value="${esc(tagsStr)}" placeholder="redencion, cristologia, gracia" />
            </div>
            <div class="esm-field">
              <label for="esmFieldStudyRef">Estudio vinculado (estudios/)</label>
              <input id="esmFieldStudyRef" class="esm-input" data-meta="studyRef" value="${esc(s.meta.studyRef)}" placeholder="estudios/colosenses-1-13-20.json" />
            </div>
          </div>
          ${Array.isArray(s.deliveryLog) && s.deliveryLog.length ? `
            <div style="padding:0 14px 12px;font-size:0.78rem;color:var(--esm-text-sec);">
              <strong>📅 Historial de Predicación (${s.deliveryLog.length}):</strong>
              ${s.deliveryLog.slice(0, 3).map(d => `<span class="esm-source-tag" style="margin-left:6px;">${esc(d.date)} · ${esc(d.place || "Iglesia")} · ${d.actualMinutes || 0} min</span>`).join("")}
            </div>
          ` : ""}
        ` : ''}
      </div>

      <div class="esm-panel-card">
        <div class="esm-panel-summary" data-action="toggle-core">
          <span>🎯 Núcleo Homilético (Idea Exegética · Proposición · Propósito)</span>
          <span>${ui.coreOpen ? '▾ Ocultar' : '▸ Mostrar'}</span>
        </div>
        ${ui.coreOpen ? `
          <div class="esm-core-grid" style="padding-top:12px;">
            <div class="esm-field">
              <label for="esmCoreExeg">1. Idea Exegética (Qué dijo el texto)</label>
              <textarea id="esmCoreExeg" class="esm-textarea" data-ebi-no-rich="1" data-no-rich-notes="1" rows="3" data-core="exegeticalIdea" placeholder="Síntesis textual de lo que el autor comunicó a su audiencia original…">${esc(s.core.exegeticalIdea)}</textarea>
            </div>
            <div class="esm-field">
              <label for="esmCoreProp">2. Proposición Homilética (Verdad central hoy)</label>
              <textarea id="esmCoreProp" class="esm-textarea" data-ebi-no-rich="1" data-no-rich-notes="1" rows="3" data-core="homileticalProposition" placeholder="Una sola oración clara, memorable y fiel al texto para la congregación…">${esc(s.core.homileticalProposition)}</textarea>
            </div>
            <div class="esm-field">
              <label for="esmCorePurp">3. Propósito Pastoral (Cabeza, Corazón, Manos)</label>
              <textarea id="esmCorePurp" class="esm-textarea" data-ebi-no-rich="1" data-no-rich-notes="1" rows="3" data-core="purpose" placeholder="¿Qué transformación o respuesta en fe y obediencia busca este sermón?">${esc(s.core.purpose)}</textarea>
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  function renderAddBar() {
    const st = store();
    const types = st ? Object.values(st.BLOCK_TYPES) : [];
    return `
      <div class="esm-addbar">
        <span class="esm-addbar-label">+ Bloque:</span>
        ${types.map(t => `<button type="button" class="esm-add-chip" data-action="add-block" data-type="${esc(t.id)}" title="Añadir bloque de tipo ${esc(t.label)}">${t.icon} ${esc(t.label)}</button>`).join('')}
      </div>
    `;
  }

  function renderBlockCard(blk, idx, total, wpm) {
    const st = store();
    const types = st ? Object.values(st.BLOCK_TYPES) : [];
    const isCollapsed = ui.collapsedBlocks.has(blk.id);
    const words = countWords(blk.title) + countWords(blk.content);
    const dur = formatBlockDuration(words, wpm);
    const srcTag = blk.source
      ? `<span class="esm-source-tag" title="Importado desde la Mesa de Trabajo">🔗 ${esc(blk.source.module || 'mesa')}${blk.source.strong ? ' · ' + esc(blk.source.strong) : ''}${blk.source.ref ? ' · ' + esc(blk.source.ref) : ''}</span>`
      : (blk.vaultNoteId ? `<span class="esm-source-tag">🏛️ Bóveda</span>` : '');

    const classes = [
      'esm-block',
      blk.type === 'subheading' ? 'is-subheading' : '',
      blk.type === 'prompt' ? 'is-prompt' : '',
      isCollapsed ? 'is-collapsed' : ''
    ].filter(Boolean).join(' ');

    return `
      <article class="${classes}" data-block-id="${esc(blk.id)}" data-color="${esc(blk.color || 'slate')}">
        <div class="esm-block-head">
          <div class="esm-block-head-left">
            <span class="esm-drag-handle" data-drag-handle="${esc(blk.id)}" title="Arrastra para reordenar este bloque">⋮⋮</span>
            <select class="esm-type-select" data-blk-type="${esc(blk.id)}" aria-label="Tipo de bloque">
              ${types.map(t => `<option value="${esc(t.id)}" ${blk.type === t.id ? 'selected' : ''}>${t.icon} ${esc(t.label)}</option>`).join('')}
            </select>
            <div class="esm-color-dots" title="Cambiar color del bloque">
              ${COLOR_SWATCHES.map(sw => `<button type="button" class="esm-color-dot ${blk.color === sw.id ? 'active' : ''}" style="background:${sw.hex};" data-action="blk-color" data-id="${esc(blk.id)}" data-color="${sw.id}" title="${sw.label}" aria-label="Color ${sw.label}"></button>`).join('')}
            </div>
            ${srcTag}
          </div>
          <div class="esm-block-head-right">
            <button type="button" class="esm-btn xs" data-action="blk-up" data-id="${esc(blk.id)}" ${idx === 0 ? 'disabled' : ''} title="Subir bloque">↑</button>
            <button type="button" class="esm-btn xs" data-action="blk-down" data-id="${esc(blk.id)}" ${idx === total - 1 ? 'disabled' : ''} title="Bajar bloque">↓</button>
            <button type="button" class="esm-btn xs" data-action="blk-add-below" data-index="${idx}" title="Insertar bloque debajo">＋</button>
            <button type="button" class="esm-btn xs" data-action="blk-dup" data-id="${esc(blk.id)}" title="Duplicar bloque">⧉</button>
            <button type="button" class="esm-btn xs" data-action="blk-collapse" data-id="${esc(blk.id)}" title="Plegar o expandir">${isCollapsed ? '▸' : '▾'}</button>
            <button type="button" class="esm-btn danger xs" data-action="blk-del" data-id="${esc(blk.id)}" title="Eliminar bloque">✕</button>
          </div>
        </div>
        <div class="esm-block-body">
          <input type="text" class="esm-block-title-input" data-blk-title="${esc(blk.id)}" value="${esc(blk.title)}" placeholder="Encabezado o título del bloque…" />
          <textarea class="esm-block-content-area" data-ebi-no-rich="1" data-no-rich-notes="1" data-blk-content="${esc(blk.id)}" rows="${blk.type === 'heading' || blk.type === 'subheading' ? 2 : 4}" placeholder="${blk.type === 'prompt' ? 'Ej. [Leer despacio v.13 · Hacer pausa de 3 segundos · Minuto 15]' : 'Desarrolla aquí el contenido del bloque… (Usa [[palabra]] para crear un hueco en la Hoja Congregacional)'}">${esc(blk.content)}</textarea>
        </div>
        <div class="esm-block-foot">
          <div class="esm-block-flags">
            ${blk.type === 'prompt'
              ? '<span class="esm-prompt-note">⏱️ Solo visible para el predicador (excluido de Bosquejo, Hoja y tiempo)</span>'
              : `
                <label class="esm-flag-lbl"><input type="checkbox" data-blk-flag="includeInOutline" data-id="${esc(blk.id)}" ${blk.includeInOutline ? 'checked' : ''} /> Bosquejo</label>
                <label class="esm-flag-lbl"><input type="checkbox" data-blk-flag="includeInHandout" data-id="${esc(blk.id)}" ${blk.includeInHandout ? 'checked' : ''} /> Hoja</label>
                <label class="esm-flag-lbl"><input type="checkbox" data-blk-flag="includeInSlides" data-id="${esc(blk.id)}" ${blk.includeInSlides ? 'checked' : ''} /> Diapositivas</label>
                <button type="button" class="esm-btn xs" data-action="blk-blank" data-id="${esc(blk.id)}" title="Convertir texto seleccionado en [[hueco]] para llenar en la hoja de la iglesia">[[Hueco]]</button>
                <button type="button" class="esm-btn xs" data-action="blk-insert-verse" data-id="${esc(blk.id)}" title="Insertar cita bíblica desde las 9 Biblias locales dentro de este bloque">📖 + Vers.</button>
                <button type="button" class="esm-btn xs" data-action="blk-to-vault" data-id="${esc(blk.id)}" title="Guardar este bloque en tu Bóveda Pastoral para futuros sermones">🏛️ A Bóveda</button>
              `}
          </div>
          <span class="esm-block-wc">${blk.type === 'prompt' ? `${words} pal. (no suma tiempo)` : `${words} pal. · ~${dur}`}</span>
        </div>
      </article>
    `;
  }

  function renderEditorView(s) {
    const blocksHtml = s.blocks.length
      ? s.blocks.map((b, idx) => renderBlockCard(b, idx, s.blocks.length, s.meta.wpm)).join('')
      : `<div class="esm-empty-tray">Tu sermón aún no tiene bloques. Añade un bloque arriba o importa hallazgos desde la <strong>Bandeja de Insumos</strong>.</div>`;

    return `
      ${renderMetaAndCore(s)}
      ${renderAddBar()}
      <div class="esm-blocks-list" id="esmBlocksList">
        ${blocksHtml}
      </div>
    `;
  }

  function renderOutlineView(s) {
    const st = store();
    const out = st ? st.buildOutline(s) : { title: s.meta.title, items: [] };
    return `
      <div class="esm-preview-sheet">
        <div class="esm-preview-toolbar">
          <strong>🗂️ Bosquejo Estructural Automático</strong>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="esm-btn sm" data-action="copy-outline">📋 Copiar texto</button>
            <button type="button" class="esm-btn sm" data-action="print-outline">🖨️ Imprimir / PDF</button>
            <button type="button" class="esm-btn sm" data-action="export-podium-html">📱 HTML Púlpito</button>
          </div>
        </div>
        <h2 style="margin:0 0 4px;">${esc(out.title)}</h2>
        <p style="margin:0 0 12px;color:var(--esm-text-muted);font-size:0.9em;">
          ${[out.series ? `Serie: ${esc(out.series)}` : '', out.passage ? `Pasaje: ${esc(out.passage)}` : '', out.preachDate ? `Fecha: ${esc(out.preachDate)}` : ''].filter(Boolean).join(' · ')}
        </p>
        ${out.proposition ? `<blockquote style="margin:0 0 14px;padding:10px 14px;border-left:4px solid #7c3aed;background:var(--esm-bg-subtle);border-radius:6px;"><strong>Proposición:</strong> ${esc(out.proposition)}</blockquote>` : ''}
        ${out.items.length
          ? out.items.map(it => `
              <div class="esm-outline-item level-${it.level || 1}">
                <strong>${esc(it.title)}</strong>
                ${it.summary ? `<div style="margin-top:3px;color:var(--esm-text-sec);white-space:pre-wrap;">${esc(it.summary)}</div>` : ''}
              </div>
            `).join('')
          : '<p style="color:var(--esm-text-muted);">Marca la casilla «Bosquejo» en los bloques que desees incluir aquí.</p>'}
      </div>
    `;
  }

  function renderHandoutView(s) {
    const st = store();
    const h = st ? st.buildHandout(s, { withFillBlanks: ui.handoutFillBlanks }) : { title: s.meta.title, sections: [] };
    return `
      <div class="esm-preview-sheet">
        <div class="esm-preview-toolbar">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <strong>📄 Hoja de Estudio Congregacional</strong>
            <label class="esm-flag-lbl">
              <input type="checkbox" data-action="toggle-handout-blanks" ${ui.handoutFillBlanks ? 'checked' : ''} />
              Mostrar espacios en blanco (<code>[[palabra]]</code> → <code>________</code>)
            </label>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="esm-btn sm" data-action="print-handout">🖨️ Imprimir / PDF</button>
          </div>
        </div>
        <h2 style="margin:0 0 4px;">${esc(h.title)}</h2>
        <p style="margin:0 0 14px;color:var(--esm-text-muted);font-size:0.9em;">
          ${[h.series, h.passage, h.preachDate].filter(Boolean).map(esc).join(' · ')}
        </p>
        ${h.proposition ? `<p style="padding:10px 12px;border:1px solid var(--esm-border-strong);border-radius:8px;background:var(--esm-bg-subtle);"><strong>Idea central:</strong> ${esc(h.proposition)}</p>` : ''}
        ${h.sections.length
          ? h.sections.map(sec => `
              <div style="margin:14px 0;">
                <div style="font-weight:800;font-size:${sec.level === 2 ? '0.98em' : '1.08em'};margin-bottom:4px;">${esc(sec.title)}</div>
                ${sec.content ? `<div style="white-space:pre-wrap;color:var(--esm-text-sec);">${esc(sec.content)}</div>` : ''}
              </div>
            `).join('')
          : '<p style="color:var(--esm-text-muted);">Marca la casilla «Hoja» en los bloques que deseas entregar a la congregación.</p>'}
      </div>
    `;
  }

  function renderSlidesView(s) {
    const st = store();
    const slides = st ? st.buildSlidesData(s) : [];
    return `
      <div class="esm-preview-sheet" style="max-width:1100px;">
        <div class="esm-preview-toolbar">
          <strong>🖥️ Vista de Diapositivas (${slides.length} láminas)</strong>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="esm-btn primary sm" data-action="present-slides">🖥️ Proyectar Pantalla Completa</button>
            <button type="button" class="esm-btn sm" data-action="download-slides">⬇️ Descargar HTML</button>
          </div>
        </div>
        <div class="esm-slides-grid">
          ${slides.map((sl, i) => `
            <div class="esm-slide-card">
              <span class="esm-slide-num">${i + 1} / ${slides.length}</span>
              <div class="esm-slide-kind">${esc(sl.kind)}</div>
              <div class="esm-slide-title">${esc(sl.title)}</div>
              ${sl.subtitle ? `<div style="font-size:0.8rem;color:#bfdbfe;font-weight:600;">${esc(sl.subtitle)}</div>` : ''}
              ${sl.body ? `<div class="esm-slide-body">${esc(sl.body)}</div>` : ''}
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  function renderMarkdownView(s) {
    const st = store();
    const md = st ? st.buildSermonMarkdown(s, { includePrompts: ui.mdIncludePrompts }) : '';
    return `
      <div class="esm-preview-sheet">
        <div class="esm-preview-toolbar">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <strong>📝 Exportación Markdown (.md)</strong>
            <label class="esm-flag-lbl">
              <input type="checkbox" data-action="toggle-md-prompts" ${ui.mdIncludePrompts ? 'checked' : ''} />
              Incluir indicaciones de púlpito
            </label>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="esm-btn sm" data-action="copy-md">📋 Copiar</button>
            <button type="button" class="esm-btn primary sm" data-action="download-md">⬇️ Descargar .md</button>
          </div>
        </div>
        <textarea class="esm-md-pre" data-ebi-no-rich="1" data-no-rich-notes="1" readonly>${esc(md)}</textarea>
      </div>
    `;
  }

  function renderModal() {
    if (!ui.modal) return '';
    const m = ui.modal;

    if (m.type === 'templates') {
      return `
        <div class="esm-modal-backdrop" data-action="close-modal-backdrop">
          <div class="esm-modal" role="dialog" aria-modal="true" aria-label="Elegir plantilla de sermón">
            <div class="esm-modal-head">
              <strong>✨ Nuevo Sermón — Plantillas Homiléticas</strong>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="esm-btn primary sm" data-action="open-save-template" title="Guardar la estructura de bloques del sermón actual como nueva plantilla reutilizable">💾 Guardar sermón actual como plantilla</button>
                <button type="button" class="esm-btn sm" data-action="close-modal">✕</button>
              </div>
            </div>
            <div class="esm-modal-body">
              <div class="esm-tpl-grid">
                ${(m.templates || []).map(tpl => `
                  <div class="esm-tpl-card" data-action="pick-template" data-tpl="${esc(tpl.id)}">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                      <strong>${esc(tpl.name)}</strong>
                      <div style="display:flex;align-items:center;gap:4px;">
                        <span class="esm-status-badge">${tpl.targetMinutes || 40} min</span>
                        ${tpl.isCustom ? `<button type="button" class="esm-btn danger xs" data-action="del-custom-tpl" data-tpl="${esc(tpl.id)}" data-name="${esc(tpl.name)}" title="Eliminar plantilla personalizada">✕</button>` : ''}
                      </div>
                    </div>
                    <div style="font-size:0.8rem;color:var(--esm-text-sec);line-height:1.45;">${esc(tpl.description || '')}</div>
                    <div style="font-size:0.74rem;color:var(--esm-text-muted);">${(tpl.blocks || []).length} bloques preconfigurados</div>
                  </div>
                `).join('')}
                <div class="esm-tpl-card" data-action="pick-template" data-tpl="__blank__">
                  <strong>📄 Lienzo en blanco</strong>
                  <div style="font-size:0.8rem;color:var(--esm-text-sec);">Empieza solo con un bloque de Texto base y arma tu propia estructura.</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    if (m.type === 'save-template') {
      return `
        <div class="esm-modal-backdrop" data-action="close-modal-backdrop">
          <div class="esm-modal" role="dialog" aria-modal="true" aria-label="Guardar como plantilla">
            <div class="esm-modal-head">
              <strong>💾 Guardar Estructura Actual como Plantilla</strong>
              <button type="button" class="esm-btn sm" data-action="close-modal">✕</button>
            </div>
            <div class="esm-modal-body">
              <p style="margin:0;font-size:0.82rem;color:var(--esm-text-sec);">
                Se guardará el orden, tipo, color y configuración de entregables de tus bloques actuales (sin copiar el texto personal) en <code>sermones/_plantillas.json</code>.
              </p>
              <div class="esm-field">
                <label for="esmSaveTplName">Nombre de la plantilla</label>
                <input id="esmSaveTplName" class="esm-input" value="${esc(m.tplName || '')}" placeholder="Ej. Expositivo 3 puntos + Llamado" />
              </div>
              <div class="esm-field">
                <label for="esmSaveTplDesc">Descripción</label>
                <input id="esmSaveTplDesc" class="esm-input" value="${esc(m.tplDesc || '')}" placeholder="Cuándo usar este molde…" />
              </div>
              <div class="esm-field">
                <label for="esmSaveTplMin">Duración objetivo (minutos)</label>
                <input id="esmSaveTplMin" type="number" min="5" max="180" class="esm-input" value="${esc(m.targetMinutes || 40)}" />
              </div>
              <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:6px;">
                <button type="button" class="esm-btn sm" data-action="close-modal">Cancelar</button>
                <button type="button" class="esm-btn primary sm" data-action="confirm-save-template" ${m.saving ? 'disabled' : ''}>${m.saving ? 'Guardando…' : '💾 Guardar Plantilla'}</button>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    if (m.type === 'verse-picker') {
      const versions = getAvailableBibleVersions();
      return `
        <div class="esm-modal-backdrop" data-action="close-modal-backdrop">
          <div class="esm-modal" role="dialog" aria-modal="true" aria-label="Insertar versículo bíblico">
            <div class="esm-modal-head">
              <strong>📖 Insertar Versículo desde las 9 Biblias Locales</strong>
              <button type="button" class="esm-btn sm" data-action="close-modal">✕</button>
            </div>
            <div class="esm-modal-body">
              <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                <input id="esmVerseRefInput" type="text" class="esm-input" style="flex:2;min-width:190px;" value="${esc(m.refInput || '')}" placeholder="Ej. Col 2:14, Ro 8:28-30, Sal 23:1-3" />
                <select id="esmVerseVerSelect" class="esm-select" style="flex:1;min-width:110px;">
                  ${versions.map(v => `<option value="${esc(v)}" ${m.version === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}
                </select>
                <button type="button" class="esm-btn primary sm" data-action="lookup-verse" ${m.loading ? 'disabled' : ''}>${m.loading ? 'Buscando…' : '🔎 Buscar'}</button>
              </div>
              ${m.error ? `<div style="padding:10px;border-radius:8px;background:rgba(220,38,38,0.1);color:#dc2626;font-size:0.82rem;">${esc(m.error)}</div>` : ''}
              ${m.result ? `
                <div style="padding:12px 14px;border-radius:8px;border:1px solid var(--esm-border-strong);background:var(--esm-bg-subtle);font-family:var(--ui-font-serif,Georgia,serif);line-height:1.6;white-space:pre-wrap;max-height:260px;overflow-y:auto;">
                  <div style="font-family:inherit;font-weight:800;font-size:0.84rem;color:var(--esm-primary);margin-bottom:6px;">${esc(m.result.ref)} (${esc(m.result.version)})</div>
                  ${esc(m.result.text)}
                </div>
                <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;">
                  ${m.targetBlockId ? `<button type="button" class="esm-btn primary sm" data-action="insert-verse-into-blk">➕ Insertar en este bloque</button>` : ''}
                  <button type="button" class="esm-btn ${m.targetBlockId ? '' : 'primary'} sm" data-action="insert-verse-new-blk">📖 Crear bloque Texto base</button>
                </div>
              ` : '<div style="font-size:0.8rem;color:var(--esm-text-muted);">Escribe una referencia bíblica y pulsa <strong>🔎 Buscar</strong> (o Enter) para previsualizar el texto exacto de tu Biblia local.</div>'}
            </div>
          </div>
        </div>
      `;
    }

    if (m.type === 'open') {
      const st = store();
      const filtered = st
        ? st.filterSermonIndex(m.items || [], { q: m.filterQ, series: m.filterSeries, status: m.filterStatus })
        : (m.items || []);

      return `
        <div class="esm-modal-backdrop" data-action="close-modal-backdrop">
          <div class="esm-modal" role="dialog" aria-modal="true" aria-label="Abrir sermón">
            <div class="esm-modal-head">
              <strong>📂 Biblioteca de Sermones (GitHub y Local)</strong>
              <div style="display:flex;gap:6px;">
                <button type="button" class="esm-btn sm" data-action="import-local-json">📁 Abrir .json desde PC</button>
                <button type="button" class="esm-btn sm" data-action="close-modal">✕</button>
              </div>
            </div>
            <div class="esm-modal-body">
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <input type="text" class="esm-input" style="flex:2;min-width:180px;" data-modal-filter="q" value="${esc(m.filterQ || '')}" placeholder="🔎 Buscar por título, pasaje, serie o etiqueta…" />
                <select class="esm-select" style="flex:1;min-width:140px;" data-modal-filter="series">
                  <option value="">Todas las series</option>
                  ${(m.series || []).map(sr => `<option value="${esc(sr.name)}" ${m.filterSeries === sr.name ? 'selected' : ''}>${esc(sr.name)} (${sr.count})</option>`).join('')}
                </select>
                <select class="esm-select" style="flex:1;min-width:130px;" data-modal-filter="status">
                  <option value="">Todos los estados</option>
                  ${(st ? st.SERMON_STATUSES : []).map(o => `<option value="${esc(o.id)}" ${m.filterStatus === o.id ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
                </select>
              </div>
              ${m.loading ? '<div style="padding:20px;text-align:center;">Consultando índice en GitHub…</div>' : ''}
              ${m.error ? `<div style="padding:12px;border-radius:8px;background:rgba(220,38,38,0.1);color:#dc2626;font-size:0.84rem;">${esc(m.error)}</div>` : ''}
              ${!m.loading && !filtered.length
                ? `<div class="esm-empty-tray">No se encontraron sermones en el índice remoto.<br>Puedes abrir un archivo <code>.sermon.json</code> desde tu PC o guardar tu primer sermón en GitHub.</div>`
                : filtered.map(it => `
                    <div class="esm-lib-row">
                      <div style="min-width:220px;flex:1;">
                        <div style="font-weight:800;font-size:0.9rem;">${esc(it.title)}</div>
                        <div style="font-size:0.78rem;color:var(--esm-text-muted);margin-top:2px;">
                          ${[it.passage, it.series ? `Serie: ${it.series}` : '', it.preachDate, `~${it.estimatedMinutes || 0} min`].filter(Boolean).map(esc).join(' · ')}
                        </div>
                      </div>
                      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                        <span class="esm-status-badge">${esc(it.status || 'borrador')}</span>
                        <button type="button" class="esm-btn primary sm" data-action="load-gh-sermon" data-path="${esc(it.path)}">Abrir</button>
                        <button type="button" class="esm-btn danger sm" data-action="del-gh-sermon" data-path="${esc(it.path)}" data-title="${esc(it.title)}">🗑️</button>
                      </div>
                    </div>
                  `).join('')}
            </div>
          </div>
        </div>
      `;
    }

    if (m.type === 'drafts') {
      return `
        <div class="esm-modal-backdrop" data-action="close-modal-backdrop">
          <div class="esm-modal" role="dialog" aria-modal="true" aria-label="Borradores en servidor Coolify">
            <div class="esm-modal-head">
              <strong>📌 Borradores Protegidos en Coolify (.drafts/)</strong>
              <button type="button" class="esm-btn sm" data-action="close-modal">✕</button>
            </div>
            <div class="esm-modal-body">
              <p style="margin:0;font-size:0.82rem;color:var(--esm-text-sec);">
                Si algún guardado hacia GitHub falló por red o token, tu sermón quedó respaldado aquí en el volumen persistente de Coolify.
              </p>
              ${m.loading ? '<div style="padding:18px;text-align:center;">Cargando borradores…</div>' : ''}
              ${m.error ? `<div style="color:#dc2626;font-size:0.84rem;">${esc(m.error)}</div>` : ''}
              ${!m.loading && !(m.drafts || []).length
                ? '<div class="esm-empty-tray">No hay borradores pendientes. Todo está sincronizado con GitHub.</div>'
                : (m.drafts || []).map(dr => `
                    <div class="esm-lib-row">
                      <div style="flex:1;min-width:200px;">
                        <div style="font-weight:800;font-size:0.88rem;">${esc(dr.title || dr.file)}</div>
                        <div style="font-size:0.75rem;color:var(--esm-text-muted);">${esc(dr.savedAt)} · ${esc(dr.targetPath || dr.file)}</div>
                        ${dr.lastError ? `<div style="font-size:0.74rem;color:#dc2626;margin-top:2px;">Último error: ${esc(dr.lastError)}</div>` : ''}
                      </div>
                      <div style="display:flex;gap:6px;">
                        <button type="button" class="esm-btn primary sm" data-action="recover-draft" data-file="${esc(dr.file)}">♻️ Recuperar</button>
                        <button type="button" class="esm-btn danger sm" data-action="discard-draft" data-file="${esc(dr.file)}">Descartar</button>
                      </div>
                    </div>
                  `).join('')}
            </div>
          </div>
        </div>
      `;
    }
    return '';
  }

  function render() {
    const mount = document.getElementById(MOUNT_ID);
    if (!mount) return;
    const s = ensureActiveSermon();
    const st = store();
    const est = st ? st.estimateSermonTime(s) : { spokenWords: 0, estimatedMinutes: 0, targetMinutes: 40, wpm: 130, status: 'under' };

    let mainCanvasHtml = '';
    if (ui.activeView === 'outline') mainCanvasHtml = renderOutlineView(s);
    else if (ui.activeView === 'handout') mainCanvasHtml = renderHandoutView(s);
    else if (ui.activeView === 'slides') mainCanvasHtml = renderSlidesView(s);
    else if (ui.activeView === 'markdown') mainCanvasHtml = renderMarkdownView(s);
    else mainCanvasHtml = renderEditorView(s);

    mount.innerHTML = `
      <div class="esm-root" style="--esm-font-size:${ui.editorFontSize}px;">
        ${renderTopbar(s, est)}
        ${renderSubbar(s, est)}
        <div class="esm-body ${ui.trayCollapsed ? 'tray-collapsed' : ''}">
          ${renderWorkbenchTray()}
          <main class="esm-canvas">
            ${mainCanvasHtml}
          </main>
        </div>
        ${renderModal()}
      </div>
    `;
  }

  // ============================================================================
  // EVENTOS DELEGADOS (CLICS, INPUT EN VIVO, DRAG & DROP Y ATAJOS)
  // ============================================================================
  function bindEvents() {
    const mount = document.getElementById(MOUNT_ID);
    if (!mount || mount.dataset.esmBound === '1') return;
    mount.dataset.esmBound = '1';

    // Clics delegados
    mount.addEventListener('click', async (ev) => {
      const target = ev.target.closest('[data-action], [data-view], [data-tray-filter]');
      if (!target) return;

      if (target.dataset.view) {
        ui.activeView = target.dataset.view;
        render();
        return;
      }

      if (target.dataset.trayFilter) {
        ui.trayFilter = target.dataset.trayFilter;
        if (ui.trayFilter === 'boveda' && !ui.vaultLoadedOnce) {
          await refreshVaultCache(false);
        } else {
          render();
        }
        return;
      }

      const action = target.dataset.action;
      if (action === 'close-modal-backdrop') {
        if (ev.target === target) { ui.modal = null; render(); }
        return;
      }
      if (action === 'close-modal') { ui.modal = null; render(); return; }
      if (action === 'toggle-tray') { ui.trayCollapsed = !ui.trayCollapsed; render(); return; }
      if (action === 'toggle-meta') { ui.metaOpen = !ui.metaOpen; render(); return; }
      if (action === 'toggle-core') { ui.coreOpen = !ui.coreOpen; render(); return; }
      if (action === 'font-dec') { ui.editorFontSize = Math.max(13, ui.editorFontSize - 1); render(); return; }
      if (action === 'font-inc') { ui.editorFontSize = Math.min(28, ui.editorFontSize + 1); render(); return; }
      if (action === 'open-templates') { await openTemplatesModal(); return; }
      if (action === 'del-custom-tpl') { ev.stopPropagation(); await handleDeleteCustomTemplate(target.dataset.tpl, target.dataset.name); return; }
      if (action === 'pick-template') { startNewFromTemplate(target.dataset.tpl); return; }
      if (action === 'open-save-template') { openSaveTemplateModal(); return; }
      if (action === 'confirm-save-template') { await handleSaveCustomTemplate(); return; }
      if (action === 'open-verse-picker') { openVersePickerModal(''); return; }
      if (action === 'blk-insert-verse') { openVersePickerModal(target.dataset.id); return; }
      if (action === 'lookup-verse') { await runVerseLookupInModal(); return; }
      if (action === 'insert-verse-into-blk') { confirmInsertVerseFromModal(false); return; }
      if (action === 'insert-verse-new-blk') { confirmInsertVerseFromModal(true); return; }
      if (action === 'audit-sermon-ai') { sendSermonToAiAudit(); return; }
      if (action === 'open-vault') {
        if (global.EBINotesVault && typeof global.EBINotesVault.openVault === 'function') global.EBINotesVault.openVault();
        else toast('⚠️ Módulo Bóveda Pastoral no cargado.');
        return;
      }
      if (action === 'open-series') {
        if (global.EBINotesVault && typeof global.EBINotesVault.openSeries === 'function') global.EBINotesVault.openSeries();
        else toast('⚠️ Módulo Gestor de Series no cargado.');
        return;
      }
      if (action === 'open-library') { await openLibraryModal(); return; }
      if (action === 'open-drafts') { await openDraftsModal(); return; }
      if (action === 'save-sermon') { await handleSaveSermon(); return; }
      if (action === 'export-json') { handleExportLocalJson(); return; }
      if (action === 'import-local-json') { await handleImportLocalJson(); return; }
      if (action === 'load-gh-sermon') { await loadSermonFromGithub(target.dataset.path); return; }
      if (action === 'del-gh-sermon') { await deleteSermonFromGithub(target.dataset.path, target.dataset.title); return; }
      if (action === 'recover-draft') { await recoverServerDraft(target.dataset.file); return; }
      if (action === 'discard-draft') { await discardServerDraft(target.dataset.file); return; }
      if (action === 'refresh-wb') { collectWorkbenchInputs(); render(); toast('🔄 Insumos de la Mesa actualizados.'); return; }
      if (action === 'load-vault') { await refreshVaultCache(true); return; }
      if (action === 'import-compendium') { importCompendiumToSermon(); return; }
      if (action === 'import-all-wb') { importAllWorkbenchFindings(); return; }
      if (action === 'capture-passage') { captureActivePassageBlock(); return; }
      if (action === 'wb-add') { addWorkbenchItemToSermon(target.dataset.uid); return; }
      if (action === 'wb-prop') { sendWorkbenchItemToCore(target.dataset.uid, 'homileticalProposition'); return; }
      if (action === 'wb-exeg') { sendWorkbenchItemToCore(target.dataset.uid, 'exegeticalIdea'); return; }
      if (action === 'add-block') { addBlock(target.dataset.type); return; }
      if (action === 'blk-up') { moveBlock(target.dataset.id, -1); return; }
      if (action === 'blk-down') { moveBlock(target.dataset.id, 1); return; }
      if (action === 'blk-add-below') { addBlock('explanation', Number(target.dataset.index)); return; }
      if (action === 'blk-dup') { duplicateBlock(target.dataset.id); return; }
      if (action === 'blk-del') { deleteBlock(target.dataset.id); return; }
      if (action === 'blk-color') { changeBlockColor(target.dataset.id, target.dataset.color); return; }
      if (action === 'blk-blank') { wrapSelectionAsBlank(target.dataset.id); return; }
      if (action === 'blk-to-vault') { await sendBlockToVault(target.dataset.id); return; }
      if (action === 'blk-collapse') {
        const bid = target.dataset.id;
        if (ui.collapsedBlocks.has(bid)) ui.collapsedBlocks.delete(bid);
        else ui.collapsedBlocks.add(bid);
        render();
        return;
      }
      if (action === 'open-podium') {
        if (global.EBIPodiumMode && typeof global.EBIPodiumMode.open === 'function') global.EBIPodiumMode.open(ensureActiveSermon());
        else toast('⚠️ Módulo Modo Púlpito no cargado.');
        return;
      }
      if (action === 'export-podium-html') {
        if (global.EBIPodiumMode) global.EBIPodiumMode.exportStandalonePodiumHtml(ensureActiveSermon());
        return;
      }
      if (action === 'print-outline') {
        if (global.EBIPodiumMode) global.EBIPodiumMode.openPrintableDeliverable(ensureActiveSermon(), 'outline');
        else global.print();
        return;
      }
      if (action === 'print-handout') {
        if (global.EBIPodiumMode) global.EBIPodiumMode.openPrintableDeliverable(ensureActiveSermon(), 'handout', { withFillBlanks: ui.handoutFillBlanks });
        else global.print();
        return;
      }
      if (action === 'present-slides') {
        if (global.EBIPodiumMode) global.EBIPodiumMode.openPrintableDeliverable(ensureActiveSermon(), 'slides', { download: false });
        return;
      }
      if (action === 'download-slides') {
        if (global.EBIPodiumMode) global.EBIPodiumMode.openPrintableDeliverable(ensureActiveSermon(), 'slides', { download: true });
        return;
      }
      if (action === 'copy-outline') {
        const st = store();
        const out = st ? st.buildOutline(ensureActiveSermon()) : null;
        if (out && navigator.clipboard) {
          const txt = [out.title, out.passage, out.proposition ? `Proposición: ${out.proposition}` : '', '', ...out.items.map(i => `${i.level === 2 ? '   - ' : '• '}${i.title}${i.summary ? '\n  ' + i.summary : ''}`)].filter(Boolean).join('\n');
          navigator.clipboard.writeText(txt).then(() => toast('📋 Bosquejo copiado al portapapeles.'));
        }
        return;
      }
      if (action === 'copy-md') {
        const st = store();
        const md = st ? st.buildSermonMarkdown(ensureActiveSermon(), { includePrompts: ui.mdIncludePrompts }) : '';
        if (navigator.clipboard) navigator.clipboard.writeText(md).then(() => toast('📋 Markdown copiado al portapapeles.'));
        return;
      }
      if (action === 'download-md') {
        const st = store();
        const s = ensureActiveSermon();
        const md = st ? st.buildSermonMarkdown(s, { includePrompts: ui.mdIncludePrompts }) : '';
        const blob = new Blob([md], { type: 'text/markdown; charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${(s.meta.preachDate || 'sermon')}_${(s.id || 'ebi')}.md`;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { try { document.body.removeChild(a); URL.revokeObjectURL(url); } catch (e) {} }, 250);
        toast('⬇️ Archivo Markdown descargado.');
        return;
      }
    });

    // Inputs en vivo (sin re-render destructivo)
    mount.addEventListener('input', (ev) => {
      const el = ev.target;
      const s = ensureActiveSermon();

      if (el.dataset.meta) {
        const key = el.dataset.meta;
        if (key === 'tags') {
          s.meta.tags = String(el.value || '').split(',').map(x => x.trim().toLowerCase().replace(/^#/, '')).filter(Boolean);
        } else if (key === 'targetMinutes' || key === 'wpm') {
          s.meta[key] = Number(el.value) || (key === 'wpm' ? 130 : 40);
        } else {
          s.meta[key] = el.value;
          if (key === 'passage') s.meta.passageRefs = el.value.trim() ? [el.value.trim()] : [];
        }
        markDirty();
        return;
      }

      if (el.dataset.core) {
        s.core[el.dataset.core] = el.value;
        markDirty();
        return;
      }

      if (el.dataset.blkTitle) {
        const blk = s.blocks.find(b => b.id === el.dataset.blkTitle);
        if (blk) {
          blk.title = el.value;
          markDirty();
          updateBlockWordBadge(blk.id);
        }
        return;
      }

      if (el.dataset.blkContent) {
        const blk = s.blocks.find(b => b.id === el.dataset.blkContent);
        if (blk) {
          blk.content = el.value;
          markDirty();
          updateBlockWordBadge(blk.id);
        }
        return;
      }

      if (el.dataset.modalFilter && ui.modal && ui.modal.type === 'open') {
        const k = el.dataset.modalFilter;
        if (k === 'q') ui.modal.filterQ = el.value;
        else if (k === 'series') ui.modal.filterSeries = el.value;
        else if (k === 'status') ui.modal.filterStatus = el.value;
        const caret = el.selectionStart;
        render();
        const refocused = mount.querySelector(`[data-modal-filter="${k}"]`);
        if (refocused && k === 'q') {
          refocused.focus();
          try { refocused.setSelectionRange(caret, caret); } catch (e) {}
        }
      }
    });

    // Cambios en selectores y checkboxes
    mount.addEventListener('change', (ev) => {
      const el = ev.target;
      const s = ensureActiveSermon();

      if (el.dataset.blkType) {
        changeBlockType(el.dataset.blkType, el.value);
        return;
      }
      if (el.dataset.blkFlag) {
        const blk = s.blocks.find(b => b.id === el.dataset.id);
        if (blk) {
          blk[el.dataset.blkFlag] = Boolean(el.checked);
          markDirty();
        }
        return;
      }
      if (el.dataset.action === 'toggle-handout-blanks') {
        ui.handoutFillBlanks = Boolean(el.checked);
        render();
        return;
      }
      if (el.dataset.action === 'toggle-md-prompts') {
        ui.mdIncludePrompts = Boolean(el.checked);
        render();
        return;
      }
      if (el.dataset.meta === 'status') {
        s.meta.status = el.value;
        markDirty();
        return;
      }
      if (el.dataset.modalFilter && ui.modal && ui.modal.type === 'open') {
        const k = el.dataset.modalFilter;
        if (k === 'series') ui.modal.filterSeries = el.value;
        else if (k === 'status') ui.modal.filterStatus = el.value;
        render();
      }
    });

    // Drag & Drop HTML5 activado solo al agarrar el manejador ⋮⋮
    mount.addEventListener('pointerdown', (ev) => {
      const handle = ev.target.closest('[data-drag-handle]');
      if (!handle) return;
      const card = handle.closest('.esm-block');
      if (card) card.setAttribute('draggable', 'true');
    });

    mount.addEventListener('pointerup', () => {
      mount.querySelectorAll('.esm-block[draggable="true"]').forEach(c => c.removeAttribute('draggable'));
    });

    mount.addEventListener('dragstart', (ev) => {
      const card = ev.target.closest('.esm-block');
      if (!card) return;
      ui.draggingBlockId = card.dataset.blockId;
      card.classList.add('is-dragging');
      if (ev.dataTransfer) {
        ev.dataTransfer.effectAllowed = 'move';
        ev.dataTransfer.setData('text/plain', ui.draggingBlockId);
      }
    });

    mount.addEventListener('dragover', (ev) => {
      if (!ui.draggingBlockId) return;
      const card = ev.target.closest('.esm-block');
      if (!card || card.dataset.blockId === ui.draggingBlockId) return;
      ev.preventDefault();
      mount.querySelectorAll('.esm-block.is-drag-over').forEach(c => c.classList.remove('is-drag-over'));
      card.classList.add('is-drag-over');
    });

    mount.addEventListener('drop', (ev) => {
      if (!ui.draggingBlockId) return;
      const card = ev.target.closest('.esm-block');
      ev.preventDefault();
      const draggedId = ui.draggingBlockId;
      ui.draggingBlockId = null;
      mount.querySelectorAll('.esm-block.is-drag-over, .esm-block.is-dragging').forEach(c => {
        c.classList.remove('is-drag-over', 'is-dragging');
        c.removeAttribute('draggable');
      });
      if (card && card.dataset.blockId && card.dataset.blockId !== draggedId) {
        reorderBlock(draggedId, card.dataset.blockId);
      }
    });

    mount.addEventListener('dragend', () => {
      ui.draggingBlockId = null;
      mount.querySelectorAll('.esm-block.is-drag-over, .esm-block.is-dragging').forEach(c => {
        c.classList.remove('is-drag-over', 'is-dragging');
        c.removeAttribute('draggable');
      });
    });

    mount.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && ev.target && ev.target.id === 'esmVerseRefInput') {
        ev.preventDefault();
        runVerseLookupInModal();
      }
    });

    // Atajo Ctrl+S / Cmd+S cuando mesa-sermon está visible
    global.addEventListener('keydown', (ev) => {
      if ((ev.ctrlKey || ev.metaKey) && String(ev.key || '').toLowerCase() === 's') {
        const panel = document.getElementById(TAB_ID);
        if (panel && panel.offsetParent !== null && panel.classList.contains('active')) {
          ev.preventDefault();
          handleSaveSermon();
        }
      }
      if (ev.key === 'F9') {
        const panel = document.getElementById(TAB_ID);
        if (panel && panel.offsetParent !== null && panel.classList.contains('active') && global.EBIPodiumMode) {
          ev.preventDefault();
          global.EBIPodiumMode.open(ensureActiveSermon());
        }
      }
    });
  }

  // ============================================================================
  // PUENTE NATIVO CON EBIBiblearcDesk (CENTER DOCK + SPLIT PANES + COMPENDIO)
  // ============================================================================
  let _dockObserver = null;
  let _compObserver = null;
  let _dockMutating = false;

  function getDeskStateSafe() {
    if (global.EBIBiblearcDesk && typeof global.EBIBiblearcDesk.getState === 'function') {
      try { return global.EBIBiblearcDesk.getState() || {}; } catch (e) {}
    }
    const stage = document.getElementById('ebiDeskStage');
    return {
      layout: (stage && !stage.classList.contains('layout-single')) ? 'split' : 'single',
      activeSlot: (stage && stage.dataset.activeSlot === 'right') ? 'right' : 'left',
      leftTab: '',
      rightTab: ''
    };
  }

  function getMountedPanelIdInSlot(slot) {
    const body = document.getElementById(slot === 'right' ? 'ebiPaneBodyRight' : 'ebiPaneBodyLeft');
    if (!body) return '';
    const child = Array.from(body.children).find(el => el.classList && el.classList.contains('mesa-tab-content'));
    return child ? child.id : '';
  }

  function parkSermonTabIfNeeded(onlyIfInSlot) {
    if (onlyIfInSlot && ui.deskMountedSlot && ui.deskMountedSlot !== onlyIfInSlot) {
      return false;
    }
    const panel = document.getElementById(TAB_ID);
    const parking = document.getElementById('ebiPaneParking');
    let parked = false;
    if (panel && parking && panel.parentElement !== parking) {
      panel.classList.remove('active', 'ebi-pane-visible');
      panel.style.display = '';
      parking.appendChild(panel);
      parked = true;
    }
    ui.deskMountedSlot = null;
    syncDeskVisualState();
    return parked;
  }

  function ensureNativePanelVisibleInSlot(tabId, slot) {
    if (!tabId || tabId === TAB_ID) return;
    const body = document.getElementById(slot === 'right' ? 'ebiPaneBodyRight' : 'ebiPaneBodyLeft');
    const targetPanel = document.getElementById(tabId);
    const parking = document.getElementById('ebiPaneParking');
    if (!body || !targetPanel || !parking) return;

    Array.from(body.children).forEach(ch => {
      if (ch.id !== tabId) {
        ch.classList.remove('active', 'ebi-pane-visible');
        ch.style.display = '';
        parking.appendChild(ch);
      }
    });
    if (targetPanel.parentElement !== body) {
      body.appendChild(targetPanel);
    }
    targetPanel.classList.add('active', 'ebi-pane-visible');
    targetPanel.style.display = '';
  }

  function syncDeskVisualState() {
    const dock = document.getElementById('ebiCenterDock');
    if (!dock) return;
    const st = getDeskStateSafe();
    const isSplit = st.layout === 'split';
    const sermonSlot = ui.deskMountedSlot; // 'left' | 'right' | null

    const sermonTile = dock.querySelector('.ebi-dock-tile[data-esm-dock="1"]');
    const allTiles = Array.from(dock.querySelectorAll('.ebi-dock-tile'));

    if (sermonSlot) {
      allTiles.forEach(tile => {
        const isSermon = tile.dataset.esmDock === '1';
        const leftArr = tile.querySelector('.ebi-dock-arr.left');
        const rightArr = tile.querySelector('.ebi-dock-arr.right');

        if (isSermon) {
          tile.classList.toggle('in-left', sermonSlot === 'left');
          tile.classList.toggle('in-right', isSplit && sermonSlot === 'right');
          tile.classList.toggle('is-active-tile', st.activeSlot === sermonSlot || !isSplit);
          if (leftArr) leftArr.classList.toggle('on', sermonSlot === 'left');
          if (rightArr) rightArr.classList.toggle('on', isSplit && sermonSlot === 'right');
        } else {
          if (sermonSlot === 'left') {
            tile.classList.remove('in-left');
            if (leftArr) leftArr.classList.remove('on');
            if (st.activeSlot === 'left' || !isSplit) tile.classList.remove('is-active-tile');
          }
          if (sermonSlot === 'right') {
            tile.classList.remove('in-right');
            if (rightArr) rightArr.classList.remove('on');
            if (st.activeSlot === 'right') tile.classList.remove('is-active-tile');
          }
        }
      });

      // Actualizar encabezado del panel ocupado por Sermón
      const titleEl = document.getElementById(sermonSlot === 'right' ? 'ebiPaneTitleRight' : 'ebiPaneTitleLeft');
      if (titleEl) titleEl.textContent = '7. Sermón y Púlpito';
    } else if (sermonTile) {
      sermonTile.classList.remove('in-left', 'in-right', 'is-active-tile');
      const la = sermonTile.querySelector('.ebi-dock-arr.left');
      const ra = sermonTile.querySelector('.ebi-dock-arr.right');
      if (la) la.classList.remove('on');
      if (ra) ra.classList.remove('on');
    }

    // Sincronizar pestañas horizontales y sidebar
    document.querySelectorAll('.mesa-tab-btn').forEach(btn => {
      const onclk = String(btn.getAttribute('onclick') || '');
      if (sermonSlot) {
        btn.classList.toggle('active', onclk.includes(TAB_ID));
      } else if (onclk.includes(TAB_ID)) {
        btn.classList.remove('active');
      }
    });
    document.querySelectorAll('.sidebar-sub-btn[data-subtab="mesa-sermon"]').forEach(btn => {
      btn.classList.toggle('active-sub', Boolean(sermonSlot));
    });
  }

  function openInDeskOrTabs(preferredSlot) {
    if (global.EBIAccessControl && typeof global.EBIAccessControl.canAccessModule === 'function' && !global.EBIAccessControl.canAccessModule(TAB_ID)) {
      toast('🔒 El módulo 7. Sermón y Púlpito está reservado al Administrador.');
      return;
    }
    // 1. Asegurar que estamos en la vista Mesa de Trabajo (no en Cursos)
    if (global.EBIBiblearcDesk && typeof global.EBIBiblearcDesk.openMesaView === 'function') {
      try { global.EBIBiblearcDesk.openMesaView(); } catch (e) {}
    } else {
      const mesaSection = document.getElementById('mesaInteractiva');
      if (mesaSection && mesaSection.style.display === 'none') {
        if (typeof global.selectMainSection === 'function') global.selectMainSection('mesaInteractiva');
        else mesaSection.style.display = 'block';
      }
    }

    const deskStage = document.getElementById('ebiDeskStage');
    const panel = document.getElementById(TAB_ID);
    const parking = document.getElementById('ebiPaneParking');

    if (deskStage && panel && parking && global.getComputedStyle(deskStage).display !== 'none') {
      // Si el usuario pidió abrir en panel derecho (flecha →) y estamos en single, dividir pantalla
      if (preferredSlot === 'right' && deskStage.classList.contains('layout-single')) {
        if (global.EBIBiblearcDesk && typeof global.EBIBiblearcDesk.setLayoutMode === 'function') {
          try { global.EBIBiblearcDesk.setLayoutMode('split'); } catch (e) {}
        }
      }

      const isSplit = !deskStage.classList.contains('layout-single');
      let slot = 'left';
      if (preferredSlot === 'left') slot = 'left';
      else if (preferredSlot === 'right' && isSplit) slot = 'right';
      else slot = (deskStage.dataset.activeSlot === 'right' && isSplit) ? 'right' : 'left';

      // Fijar foco visual en el panel destino
      deskStage.dataset.activeSlot = slot;
      const paneLeft = document.getElementById('ebiPaneLeft');
      const paneRight = document.getElementById('ebiPaneRight');
      if (paneLeft) paneLeft.classList.toggle('is-focused', slot === 'left');
      if (paneRight) paneRight.classList.toggle('is-focused', slot === 'right');

      const bodyId = slot === 'right' ? 'ebiPaneBodyRight' : 'ebiPaneBodyLeft';
      const paneBody = document.getElementById(bodyId);

      if (paneBody) {
        // Estacionar el módulo anterior del panel destino sin destruir su estado ni DOM
        Array.from(paneBody.children).forEach(child => {
          if (child.id !== TAB_ID) {
            child.classList.remove('active', 'ebi-pane-visible');
            child.style.display = '';
            parking.appendChild(child);
          }
        });
        paneBody.appendChild(panel);
        panel.classList.add('active', 'ebi-pane-visible');
        panel.style.display = 'block';
        ui.deskMountedSlot = slot;
      }

      ensureCenterDockButton();
      syncDeskVisualState();
    } else if (panel) {
      document.querySelectorAll('.mesa-tab-content').forEach(el => {
        el.classList.remove('active', 'ebi-pane-visible');
      });
      panel.classList.add('active', 'ebi-pane-visible');
      panel.style.display = 'block';
    }

    collectWorkbenchInputs();
    render();
    refreshEnvAndIndexes(true);
  }

  function findDockTileByIdOrShort(listContainer, tabId, shortRegex) {
    const tiles = Array.from(listContainer.querySelectorAll('.ebi-dock-tile'));
    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i];
      if (tabId === TAB_ID && t.dataset.esmDock === '1') return t;
      const dt = t.dataset.tab || t.dataset.mod || t.getAttribute('data-tab-id') || '';
      if (dt === tabId) return t;
      const core = t.querySelector('.ebi-dock-short');
      const shortTxt = core ? String(core.textContent || '').trim() : String(t.textContent || '').trim();
      if (shortRegex && shortRegex.test(shortTxt)) return t;
    }
    return null;
  }

  function ensureCenterDockButton() {
    const dock = document.getElementById('ebiCenterDock');
    if (!dock) return;
    const listContainer = dock.querySelector('.ebi-dock-list') || dock;
    let sermonTile = dock.querySelector('.ebi-dock-tile[data-esm-dock="1"]');
    let changed = false;

    _dockMutating = true;
    try {
      if (!sermonTile) {
        sermonTile = document.createElement('div');
        sermonTile.className = 'ebi-dock-tile';
        sermonTile.dataset.esmDock = '1';
        sermonTile.dataset.tab = TAB_ID;
        sermonTile.style.setProperty('--tile-bg', '#ffe4e6');
        sermonTile.style.setProperty('--tile-bd', '#e11d48');
        sermonTile.style.setProperty('--tile-bg-dk', '#4c0519');
        sermonTile.style.setProperty('--tile-bd-dk', '#fb7185');
        sermonTile.innerHTML = `
          <button type="button" class="ebi-dock-arr left" data-esm-slot="left" title="Abrir 7. Sermón en panel izquierdo">←</button>
          <button type="button" class="ebi-dock-core" data-esm-slot="active" title="7. Sermón y Púlpito (Constructor por Bloques)">
            <span class="ebi-dock-num">7</span>
            <span class="ebi-dock-short">Sermón</span>
          </button>
          <button type="button" class="ebi-dock-arr right" data-esm-slot="right" title="Abrir 7. Sermón en panel derecho (pantalla dividida)">→</button>
        `;

        sermonTile.addEventListener('click', (ev) => {
          const btn = ev.target.closest('button[data-esm-slot]');
          if (!btn) return;
          ev.preventDefault();
          ev.stopPropagation();
          const mode = btn.dataset.esmSlot;
          openInDeskOrTabs(mode === 'active' ? undefined : mode);
        });

        listContainer.appendChild(sermonTile);
        changed = true;
      }

      // Orden exacto solicitado al final del Dock: 6. Comp -> 7. Sermón -> P. Pizarra -> IA (último)
      const pizarraTile = findDockTileByIdOrShort(listContainer, 'mesa-pizarra', /^pizarra$/i);
      const aiTile = findDockTileByIdOrShort(listContainer, 'mesa-ai', /^ia$/i);

      // Evitar número duplicado «7» en el tile de IA (cambiando solo su insignia numérica a ✨)
      if (aiTile) {
        const aiNum = aiTile.querySelector('.ebi-dock-num');
        if (aiNum && String(aiNum.textContent || '').trim() === '7') {
          aiNum.textContent = '✨';
        }
      }

      const desiredTail = [sermonTile, pizarraTile, aiTile].filter(Boolean);
      const currentTiles = Array.from(listContainer.children).filter(el => el.classList && el.classList.contains('ebi-dock-tile'));
      const currentTail = currentTiles.slice(-desiredTail.length);
      const alreadyOrdered =
        sermonTile.parentElement === listContainer &&
        currentTail.length === desiredTail.length &&
        desiredTail.every((el, idx) => currentTail[idx] === el);

      if (!alreadyOrdered) {
        desiredTail.forEach(el => listContainer.appendChild(el));
        changed = true;
      }
    } finally {
      _dockMutating = false;
    }

    if (changed) {
      syncDeskVisualState();
      if (global.EBIAccessControl && typeof global.EBIAccessControl.applyPolicy === 'function') global.EBIAccessControl.applyPolicy();
    }
  }

  function ensureCompendiumBridgeButton() {
    const compMount = document.getElementById('compendiumStudioMount');
    if (!compMount || !compMount.firstElementChild) return;
    if (compMount.querySelector('.esm-comp-bridge')) return;

    const bar = document.createElement('div');
    bar.className = 'esm-comp-bridge';
    bar.innerHTML = `
      <div style="font-size:0.82rem;line-height:1.4;">
        <strong>🎤 ¿Listo para llevar esta síntesis exegética al púlpito?</strong>
        <span style="opacity:0.82;display:block;">Pasa tu Idea Central, Bosquejo y Notas del Compendio al Constructor de Sermón en un clic (sin duplicados).</span>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button type="button" class="esm-comp-bridge-btn" data-comp-to-sermon="import">🎤 Llevar Compendio a Sermón →</button>
      </div>
    `;
    bar.addEventListener('click', (ev) => {
      if (!ev.target.closest('[data-comp-to-sermon]')) return;
      openInDeskOrTabs();
      setTimeout(() => importCompendiumToSermon(), 60);
    });
    compMount.insertBefore(bar, compMount.firstChild);
    if (global.EBIAccessControl && typeof global.EBIAccessControl.applyPolicy === 'function') global.EBIAccessControl.applyPolicy();
  }

  function installDeskIntegration() {
    // 1. Inyectar ficha nativa .ebi-dock-tile dentro de .ebi-dock-list y vigilar re-renders del dock
    ensureCenterDockButton();
    const dock = document.getElementById('ebiCenterDock');
    if (dock && typeof MutationObserver !== 'undefined' && !_dockObserver) {
      _dockObserver = new MutationObserver(() => {
        if (_dockMutating) return;
        ensureCenterDockButton();
        syncDeskVisualState();
      });
      _dockObserver.observe(dock, { childList: true, subtree: true });
    }

    // 2. Interceptar clics en CUALQUIER OTRO tile nativo del dock (fase captura)
    //    para restaurar limpiamente el módulo incluso si EBIBiblearcDesk creía que ya estaba abierto (ej. Pizarra -> Sermón -> Pizarra)
    if (dock && dock.dataset.esmCaptureBound !== '1') {
      dock.dataset.esmCaptureBound = '1';
      dock.addEventListener('click', (ev) => {
        if (!ui.deskMountedSlot) return;
        const otherTile = ev.target.closest('.ebi-dock-tile:not([data-esm-dock="1"])');
        if (!otherTile) return;

        const clickedLeft = Boolean(ev.target.closest('.ebi-dock-arr.left'));
        const clickedRight = Boolean(ev.target.closest('.ebi-dock-arr.right'));
        const st = getDeskStateSafe();
        const targetSlot = clickedLeft ? 'left' : (clickedRight ? 'right' : (st.layout === 'split' && st.activeSlot === 'right' ? 'right' : 'left'));
        const targetTabId = otherTile.dataset.tab || otherTile.dataset.mod || otherTile.getAttribute('data-tab-id') || '';

        if (ui.deskMountedSlot === targetSlot) {
          parkSermonTabIfNeeded(targetSlot);
          // Tras ejecutarse el handler nativo de EBIBiblearcDesk, garantizar que el panel destino quedó montado y visible
          setTimeout(() => {
            const mountedNow = getMountedPanelIdInSlot(targetSlot);
            const fallbackId = targetTabId || (targetSlot === 'right' ? st.rightTab : st.leftTab);
            if (!mountedNow && fallbackId && fallbackId !== TAB_ID) {
              ensureNativePanelVisibleInSlot(fallbackId, targetSlot);
            }
            syncDeskVisualState();
          }, 25);
        } else {
          // El usuario abrió otro módulo en el panel opuesto -> conservar Sermón en su panel y sincronizar visuales
          setTimeout(() => syncDeskVisualState(), 30);
        }
      }, true);
    }

    // 3. Envolver métodos de EBIBiblearcDesk
    if (global.EBIBiblearcDesk && !global.EBIBiblearcDesk._esmWrapped) {
      if (typeof global.EBIBiblearcDesk.openModule === 'function') {
        const origOpen = global.EBIBiblearcDesk.openModule.bind(global.EBIBiblearcDesk);
        global.EBIBiblearcDesk.openModule = function (tabId, slot) {
          if (tabId === TAB_ID) {
            openInDeskOrTabs(slot);
            return;
          }
          const st = getDeskStateSafe();
          const effectiveSlot = slot || (st.layout === 'split' && st.activeSlot === 'right' ? 'right' : 'left');
          if (ui.deskMountedSlot === effectiveSlot) {
            parkSermonTabIfNeeded(effectiveSlot);
          }
          const res = origOpen(tabId, slot);
          setTimeout(() => {
            if (!getMountedPanelIdInSlot(effectiveSlot) && tabId && tabId !== TAB_ID) {
              ensureNativePanelVisibleInSlot(tabId, effectiveSlot);
            }
            syncDeskVisualState();
          }, 20);
          return res;
        };
      }

      if (typeof global.EBIBiblearcDesk.swapPanes === 'function') {
        const origSwap = global.EBIBiblearcDesk.swapPanes.bind(global.EBIBiblearcDesk);
        global.EBIBiblearcDesk.swapPanes = function () {
          const prevSlot = ui.deskMountedSlot;
          if (prevSlot) parkSermonTabIfNeeded(prevSlot);
          const res = origSwap();
          if (prevSlot) {
            const nextSlot = prevSlot === 'left' ? 'right' : 'left';
            setTimeout(() => openInDeskOrTabs(nextSlot), 25);
          }
          return res;
        };
      }

      if (typeof global.EBIBiblearcDesk.setLayoutMode === 'function') {
        const origLayout = global.EBIBiblearcDesk.setLayoutMode.bind(global.EBIBiblearcDesk);
        global.EBIBiblearcDesk.setLayoutMode = function (mode) {
          const prevSlot = ui.deskMountedSlot;
          if (mode === 'single' && prevSlot === 'right') {
            parkSermonTabIfNeeded('right');
          }
          const res = origLayout(mode);
          setTimeout(() => syncDeskVisualState(), 30);
          return res;
        };
      }

      global.EBIBiblearcDesk._esmWrapped = true;
    }

    // 4. Envolver openSubTab para que cualquier botón hacia mesa-sermon use el puente limpio
    if (typeof global.openSubTab === 'function' && !global.openSubTab._esmWrapped) {
      const origSubTab = global.openSubTab;
      const wrappedSubTab = function (evt, tabName, groupPrefix) {
        if (tabName === TAB_ID) {
          openInDeskOrTabs();
          return;
        }
        if (groupPrefix === 'mesa-tab') parkSermonTabIfNeeded();
        return origSubTab.apply(this, arguments);
      };
      wrappedSubTab._esmWrapped = true;
      global.openSubTab = wrappedSubTab;
    }

    // 5. Envolver goToShortcut para accesos directos (barra lateral, cabecera, accesos rápidos)
    if (typeof global.goToShortcut === 'function' && !global.goToShortcut._esmWrapped) {
      const origShortcut = global.goToShortcut;
      const wrappedShortcut = function (sectionId, subTabId) {
        if (sectionId === 'mesaInteractiva' && subTabId === TAB_ID) {
          const res = origShortcut.call(this, sectionId, '');
          setTimeout(() => openInDeskOrTabs(), 35);
          return res;
        }
        return origShortcut.apply(this, arguments);
      };
      wrappedShortcut._esmWrapped = true;
      global.goToShortcut = wrappedShortcut;
    }

    // 6. Envolver EBIWorkspaceBridge.sendCurrentPassageTo si el usuario elige "Enviar a -> 8. Sermón"
    if (global.EBIWorkspaceBridge && typeof global.EBIWorkspaceBridge.sendCurrentPassageTo === 'function' && !global.EBIWorkspaceBridge._esmWrapped) {
      const origSend = global.EBIWorkspaceBridge.sendCurrentPassageTo.bind(global.EBIWorkspaceBridge);
      global.EBIWorkspaceBridge.sendCurrentPassageTo = function (targetTab) {
        if (targetTab === TAB_ID) {
          openInDeskOrTabs();
          captureActivePassageBlock();
          return;
        }
        return origSend(targetTab);
      };
      global.EBIWorkspaceBridge._esmWrapped = true;
    }

    // 7. Inyectar botón puente en 6. Compendio (#compendiumStudioMount) sin modificar compendium-studio.js
    ensureCompendiumBridgeButton();
    const compMount = document.getElementById('compendiumStudioMount');
    if (compMount && typeof MutationObserver !== 'undefined' && !_compObserver) {
      _compObserver = new MutationObserver(() => ensureCompendiumBridgeButton());
      _compObserver.observe(compMount, { childList: true });
    }
  }

  // ============================================================================
  // INICIALIZACIÓN
  // ============================================================================
  function init() {
    if (ui.initialized) return;
    ui.initialized = true;
    ensureActiveSermon();
    collectWorkbenchInputs();
    bindEvents();
    render();
    installDeskIntegration();
    refreshEnvAndIndexes(false);
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => setTimeout(init, 60));
    } else {
      setTimeout(init, 60);
    }
  }

  // ============================================================================
  // API PÚBLICA
  // ============================================================================
  global.SermonStudio = Object.freeze({
    VERSION,
    init,
    render,
    open: openInDeskOrTabs,
    park: parkSermonTabIfNeeded,
    refreshWorkbenchInputs: () => { collectWorkbenchInputs(); render(); },
    addBlock,
    importAllWorkbenchFindings,
    importCompendiumToSermon,
    captureActivePassageBlock,
    save: handleSaveSermon,
    openLibrary: openLibraryModal,
    openTemplates: openTemplatesModal,
    openDrafts: openDraftsModal,
    insertVaultNote: (noteObj) => {
      if (!noteObj) return;
      const typeMap = { ilustracion: 'illustration', cita: 'quote', exegesis: 'exegesis', aplicacion: 'application', bosquejo: 'heading', doctrina: 'proposition' };
      const bType = typeMap[noteObj.category] || 'exegesis';
      const bodyTxt = String(noteObj.body || '') + (noteObj.authorOrSource ? `\n— ${noteObj.authorOrSource}` : '');
      addBlock(bType, undefined, {
        title: noteObj.title || 'Nota de Bóveda',
        content: bodyTxt,
        vaultNoteId: noteObj.id || undefined,
        source: { module: 'boveda', ref: (noteObj.refs && noteObj.refs[0]) || '', strong: (noteObj.strongs && noteObj.strongs[0]) || '' }
      });
      toast(`🏛️ Insertado desde Bóveda: ${noteObj.title || 'Nota'}`);
    },
    openSermonByPath: async (pathStr) => {
      openInDeskOrTabs();
      await loadSermonFromGithub(pathStr);
    },
    newSermonInSeries: (seriesName) => {
      const st = store();
      if (!st) return;
      if (ui.dirty && !global.confirm('Tienes cambios sin guardar. ¿Crear un nuevo sermón en esta serie?')) return;
      ui.sermon = st.createSermonFromTemplate('tpl_expositivo_clasico', {
        title: seriesName ? `Nuevo sermón — ${seriesName}` : 'Nuevo sermón',
        series: seriesName || ''
      });
      ui.sermonPath = '';
      ui.sermonSha = '';
      ui.dirty = true;
      ui.activeView = 'editor';
      st.setCurrentSermon(ui.sermon, { path: '', sha: '', dirty: true });
      openInDeskOrTabs();
      toast(seriesName ? `📚 Nuevo sermón creado en la serie «${seriesName}».` : '✨ Nuevo sermón creado.');
    },
    applyExternalSermonUpdate: (updatedSermon, opts) => {
      if (!updatedSermon) return;
      ui.sermon = store() ? store().normalizeSermon(updatedSermon) : updatedSermon;
      if (opts && opts.markDirty) ui.dirty = true;
      render();
    },
    getState: () => ({
      sermon: ui.sermon ? JSON.parse(JSON.stringify(ui.sermon)) : null,
      path: ui.sermonPath,
      sha: ui.sermonSha,
      dirty: ui.dirty,
      activeView: ui.activeView,
      workbenchCount: ui.workbenchItems.length
    })
  });
})(typeof window !== 'undefined' ? window : globalThis);
