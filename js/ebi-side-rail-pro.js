// ============================================================================
// EBI ATELIER DE REFERENCIA — FASE B
// Carril vertical derecho (Biblia · Notas · Léxico) + Panel redimensionable +
// Tarjeta Flotante de Estudio Rápido (Versiones · Interlineal · Multiléxico · Morf.)
//
// Identidad propia "Atelier EBI": papel marfil editorial, acentos índigo/ámbar/esmeralda,
// 100% offline con ExegesisBibleStore, EBIConcordance (iNA27+, iBY+, RV1960+, Multiléxico, CAMR_AF).
// ============================================================================
window.EBISideRailPro = (function () {
  'use strict';

  const STORAGE_KEY = 'ebi_side_rail_pro_v1';
  const CMP_VER_KEY = 'ebi_ref_cmp_versions_v1';

  const BOOK_ABBREV = {
    'Génesis':'Gén','Éxodo':'Éx','Levítico':'Lv','Números':'Nm','Deuteronomio':'Dt',
    'Josué':'Jos','Jueces':'Jue','Rut':'Rt','1 Samuel':'1S','2 Samuel':'2S',
    '1 Reyes':'1R','2 Reyes':'2R','1 Crónicas':'1Cr','2 Crónicas':'2Cr','Esdras':'Esd',
    'Nehemías':'Neh','Ester':'Est','Job':'Job','Salmos':'Sal','Proverbios':'Pr',
    'Eclesiastés':'Ec','Cantares':'Cnt','Isaías':'Is','Jeremías':'Jer','Lamentaciones':'Lm',
    'Ezequiel':'Ez','Daniel':'Dn','Oseas':'Os','Joel':'Jl','Amós':'Am','Abdías':'Abd',
    'Jonás':'Jon','Miqueas':'Mi','Nahúm':'Nah','Habacuc':'Hab','Sofonías':'Sof',
    'Hageo':'Hag','Zacarías':'Zac','Malaquías':'Mal','Mateo':'Mt','Marcos':'Mr',
    'Lucas':'Lc','Juan':'Jn','Hechos':'Hch','Romanos':'Ro','1 Corintios':'1Co',
    '2 Corintios':'2Co','Gálatas':'Gá','Efesios':'Ef','Filipenses':'Fil',
    'Colosenses':'Col','1 Tesalonicenses':'1Ts','2 Tesalonicenses':'2Ts',
    '1 Timoteo':'1Ti','2 Timoteo':'2Ti','Tito':'Tit','Filemón':'Flm','Hebreos':'He',
    'Santiago':'Stg','1 Pedro':'1P','2 Pedro':'2P','1 Juan':'1Jn','2 Juan':'2Jn',
    '3 Juan':'3Jn','Judas':'Jud','Apocalipsis':'Ap'
  };

  const STUDIO_PORTAL_META = {
    'mesa-morfologia':   { mountId: 'morphologyGuidedStudioMount', studioId: 'morph',    api: () => window.MorphologyStudio,  label: '1. Morfología',  tabs: { inspector: 'summary',   lexico: 'lexicon', tutor: 'tutor' } },
    'mesa-markup':       { mountId: 'markupGuidedStudioMount',     studioId: 'markup',   api: () => window.MarkupStudio,      label: '2. Markup',      tabs: { inspector: 'diag',      lexico: 'lexicon', tutor: 'tutor' } },
    'mesa-herramientas': { mountId: 'phrasingGuidedStudioMount',   studioId: 'phrasing', api: () => window.PhrasingStudio,    label: '3. Fraseo DIALS', tabs: { inspector: 'learn',     lexico: 'grammar', tutor: 'tutor' } },
    'mesa-arcing':       { mountId: 'arcingGuidedStudioMount',     studioId: 'arcing',   api: () => window.ArcingStudio,      label: '4. Arcing',      tabs: { inspector: 'diag',      lexico: 'lexicon', tutor: 'tutor' } },
    'mesa-diagramming':  { mountId: 'diagrammingStudioMount',      studioId: 'diagram',  api: () => window.DiagrammingStudio, label: '5. Diagramming', tabs: { inspector: 'inspector', lexico: 'lexicon', tutor: 'tutor', ref: 'ref' } }
  };

  let st = {
    openTab: null,           // null | 'biblia' | 'notas' | 'lexico' | 'inspector' | 'tutor'
    panelWidth: 400,         // px (270..680)
    bibleTabs: [
      { id: 'bt_1', bookName: 'Colosenses', chapter: 1, version: 'LBLA' }
    ],
    activeBibleTabId: 'bt_1',
    readerFontSize: 15.5,
    notesFontSize: 15,
    highlightVerse: null,
    activeNoteTabId: '__live__',
    liveSubField: 'mainIdea',
    allNotesFilter: 'all',
    freeNotes: [
      { id: 'nt_1', title: 'Notas del Estudio', linkModule: 'general', body: '' }
    ],
    lexQuery: '',
    lexVer: 'LBLA',
    lexTaggedId: '',
    lexSubDict: 'ALL'
  };

  // Runtime caches
  let chapterCache = new Map(); // "ver|book|ch" -> [{ verse, text }]
  let chapterLoading = false;
  let lexLoading = false;
  let lexResult = null;
  let lexSelectedStrong = '';
  let lexSelectedMorph = '';
  let isResizingRef = false;
  let refResizeTimer = null;
  let portaledInfo = null; // { el, origParent, origNextSibling, tabId }
  let isSyncingPortal = false;
  let quickLexOverride = false;
  let prevOpenTabBeforeZen = null;
  const lastStudioRightTab = {};
  const lastStudioFeedback = {};

  // Floating Quick Study Popover state
  let popState = null;
  // { bookName, testament, chapter, verse, word, tab:'versions'|'interlinear'|'lexicon'|'morph',
  //   taggedId, strongCode, morphCode, subDict, loading, versionsRows, interData, anchorRect }

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function uid(p) {
    return (p || 'sr_') + Math.random().toString(36).slice(2, 8);
  }

  function cleanWord(w) {
    return String(w || '')
      .replace(/^[«»"“”‘’'¿¡(\[{•\-–—]+/, '')
      .replace(/[,.;:!?«»"“”‘’')\]}]+$/g, '')
      .trim();
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p === 'object') {
          if ([null, 'biblia', 'notas', 'lexico', 'inspector', 'tutor'].includes(p.openTab)) st.openTab = p.openTab;
          if (typeof p.panelWidth === 'number' && p.panelWidth >= 270 && p.panelWidth <= 680) st.panelWidth = p.panelWidth;
          if (Array.isArray(p.bibleTabs) && p.bibleTabs.length) st.bibleTabs = p.bibleTabs;
          if (p.activeBibleTabId && st.bibleTabs.some(t => t.id === p.activeBibleTabId)) {
            st.activeBibleTabId = p.activeBibleTabId;
          } else {
            st.activeBibleTabId = st.bibleTabs[0].id;
          }
          if (typeof p.readerFontSize === 'number' && p.readerFontSize >= 12 && p.readerFontSize <= 24) {
            st.readerFontSize = p.readerFontSize;
          }
          if (typeof p.notesFontSize === 'number' && p.notesFontSize >= 12 && p.notesFontSize <= 23) {
            st.notesFontSize = p.notesFontSize;
          }
          if (Array.isArray(p.freeNotes) && p.freeNotes.length) {
            st.freeNotes = p.freeNotes.map(n => Object.assign({ linkModule: 'general', body: '', title: 'Nota' }, n));
          }
          if (typeof p.activeNoteTabId === 'string') st.activeNoteTabId = p.activeNoteTabId;
          if (typeof p.lexVer === 'string' && p.lexVer) st.lexVer = p.lexVer;
          if (typeof p.lexTaggedId === 'string') st.lexTaggedId = p.lexTaggedId;
        }
      }
    } catch (e) {}
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        openTab: st.openTab,
        panelWidth: st.panelWidth,
        bibleTabs: st.bibleTabs,
        activeBibleTabId: st.activeBibleTabId,
        readerFontSize: st.readerFontSize,
        notesFontSize: st.notesFontSize,
        activeNoteTabId: st.activeNoteTabId,
        freeNotes: st.freeNotes,
        lexVer: st.lexVer,
        lexTaggedId: st.lexTaggedId
      }));
    } catch (e) {}
  }

  function getPlainVersions() {
    if (window.EBIConcordance && typeof window.EBIConcordance.getPlainVersionsList === 'function') {
      const l = window.EBIConcordance.getPlainVersionsList();
      if (l && l.length) return l;
    }
    if (window.ExegesisBibleStore && typeof window.ExegesisBibleStore.getAvailableVersions === 'function') {
      const l = window.ExegesisBibleStore.getAvailableVersions();
      if (l && l.length) return l;
    }
    return ['LBLA', 'NBLA', 'RVR1960', 'NVI', 'NTV', 'RVC', 'DHH94I', 'DHHS94', 'TLAI'];
  }

  function getTaggedCatalog() {
    if (window.EBIConcordance && typeof window.EBIConcordance.getTaggedBibleCatalog === 'function') {
      return window.EBIConcordance.getTaggedBibleCatalog() || [];
    }
    return [];
  }

  function findTaggedEdition(verId) {
    if (!verId) return null;
    const up = String(verId).trim().toUpperCase();
    return getTaggedCatalog().find(c => String(c.id || '').toUpperCase() === up) || null;
  }

  function isTaggedReaderVersion(verId) {
    return Boolean(findTaggedEdition(verId));
  }

  function isTaggedCompatibleWithBook(ed, bookName) {
    if (!ed) return false;
    const sc = String(ed.scope || 'FULL').toUpperCase();
    const nt = isBookNT(bookName);
    if (nt) return sc !== 'OT' && sc !== 'AT';
    return sc !== 'NT';
  }

  function getEligibleTaggedForBook(bookName) {
    const nt = isBookNT(bookName);
    const list = getTaggedCatalog().filter(c => isTaggedCompatibleWithBook(c, bookName));
    const order = nt
      ? ['TAGNT_SM', 'INA27', 'IBY', 'TGNT_SM', 'RV1960_SM', 'RV1909']
      : ['TAHOT_SM', 'WLC_SM', 'BHS_SM', 'RV1960_SM', 'RV1909'];
    list.sort((a, b) => {
      const ia = order.indexOf(String(a.id || '').toUpperCase());
      const ib = order.indexOf(String(b.id || '').toUpperCase());
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
    return list;
  }

  function getReaderVersionDisplay(verId) {
    const ed = findTaggedEdition(verId);
    if (!ed) return String(verId || 'LBLA');
    return String(ed.shortTitle || ed.id || verId).split(' ')[0];
  }

  function getBookList() {
    if (window.ExegesisBibleStore && Array.isArray(window.ExegesisBibleStore.BOOK_CATALOG) && window.ExegesisBibleStore.BOOK_CATALOG.length) {
      return window.ExegesisBibleStore.BOOK_CATALOG.map(b => ({
        name: b.display,
        testament: b.testament || 'NT',
        abbrev: BOOK_ABBREV[b.display] || b.display.slice(0, 3)
      }));
    }
    return Object.keys(BOOK_ABBREV).map((name, idx) => ({
      name,
      testament: idx < 39 ? 'AT' : 'NT',
      abbrev: BOOK_ABBREV[name]
    }));
  }

  function isBookNT(bookName) {
    const entry = window.ExegesisBibleStore && typeof window.ExegesisBibleStore.resolveBookEntry === 'function'
      ? window.ExegesisBibleStore.resolveBookEntry(bookName)
      : null;
    if (entry && entry.testament) return entry.testament === 'NT';
    const found = getBookList().find(b => b.name.toLowerCase() === String(bookName || '').toLowerCase());
    return found ? found.testament === 'NT' : true;
  }

  function getActiveBibleTab() {
    return st.bibleTabs.find(t => t.id === st.activeBibleTabId) || st.bibleTabs[0];
  }

  function getCompareVersions() {
    const all = getPlainVersions();
    try {
      const raw = localStorage.getItem(CMP_VER_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) {
          const valid = parsed.filter(v => all.includes(v));
          if (valid.length) return valid;
        }
      }
    } catch (e) {}
    const base = ['LBLA', 'RVR1960', 'NBLA', 'NVI', 'NTV'].filter(v => all.includes(v));
    return base.length ? base : all.slice(0, 5);
  }

  function saveCompareVersions(list) {
    try { localStorage.setItem(CMP_VER_KEY, JSON.stringify(list)); } catch (e) {}
  }

  function triggerWorkspaceRedraw() {
    clearTimeout(refResizeTimer);
    refResizeTimer = setTimeout(() => {
      try { window.dispatchEvent(new Event('resize')); } catch (e) {}
      try { if (window.MorphologyStudio && window.MorphologyStudio.drawMorphArrowsOverlay) window.MorphologyStudio.drawMorphArrowsOverlay(); } catch (e) {}
      try { if (window.MarkupStudio && window.MarkupStudio.drawMarkupArrowsOverlay) window.MarkupStudio.drawMarkupArrowsOverlay(); } catch (e) {}
    }, 55);
  }

  function toast(msg) {
    if (window.EBIWorkspaceBridge && typeof window.EBIWorkspaceBridge.showToast === 'function') {
      window.EBIWorkspaceBridge.showToast(msg);
    }
  }

  // ==========================================================================
  // 0. PUENTE PORTAL DOM — UNIFICA EL PANEL INTERNO DE LOS 5 TALLERES EN #ebiRefPanel
  // ==========================================================================
  function getFocusedWorkshopTabId() {
    if (window.EBIBiblearcDesk && typeof window.EBIBiblearcDesk.getState === 'function') {
      const d = window.EBIBiblearcDesk.getState();
      const active = (d.layout === 'split' && d.activeSlot === 'right') ? d.rightTab : d.leftTab;
      if (STUDIO_PORTAL_META[active]) return active;
      if (d.layout === 'split') {
        const other = active === d.leftTab ? d.rightTab : d.leftTab;
        if (STUDIO_PORTAL_META[other]) return other;
      }
      return null;
    }
    const activePane = document.querySelector('#mesaInteractiva .mesa-tab-content.active');
    return (activePane && STUDIO_PORTAL_META[activePane.id]) ? activePane.id : null;
  }

  function returnPortaledSideCol() {
    if (!portaledInfo) return;
    const { el, origParent, origNextSibling } = portaledInfo;
    portaledInfo = null;
    if (!el) return;
    el.classList.remove('ebi-portaled-side');
    try {
      if (origParent && document.contains(origParent)) {
        if (origNextSibling && origNextSibling.parentNode === origParent) {
          origParent.insertBefore(el, origNextSibling);
        } else {
          origParent.appendChild(el);
        }
      }
    } catch (e) {}
  }

  function ensureStudioRightTab(tabId, targetNativeTab) {
    const meta = STUDIO_PORTAL_META[tabId];
    if (!meta) return;
    const api = meta.api();
    if (!api || typeof api.getState !== 'function' || typeof api.setRightTab !== 'function') return;
    const curState = api.getState();
    const curRt = curState ? curState.rightTab : '';
    // En Diagramming, si estamos en Inspector permitimos tanto 'inspector' como 'ref' (BASDIAG)
    if (tabId === 'mesa-diagramming' && targetNativeTab === 'inspector' && (curRt === 'inspector' || curRt === 'ref')) {
      return;
    }
    if (curRt !== targetNativeTab) {
      isSyncingPortal = true;
      try {
        api.setRightTab(targetNativeTab);
        lastStudioRightTab[tabId] = targetNativeTab;
      } catch (e) {} finally {
        isSyncingPortal = false;
      }
    }
  }

  function mountPortalIntoHost(tabId, unifiedTab) {
    const host = document.getElementById('ebiRefPortalHost');
    const meta = STUDIO_PORTAL_META[tabId];
    if (!host || !meta) return false;

    const targetNative = meta.tabs[unifiedTab];
    if (targetNative) ensureStudioRightTab(tabId, targetNative);

    const mount = document.getElementById(meta.mountId);
    if (!mount) return false;

    // Buscar el .st-side-col (puede estar en su mount o ya portaleado)
    let sideCol = mount.querySelector('.st-workspace > .st-side-col') || mount.querySelector('.st-side-col');
    if (!sideCol && portaledInfo && portaledInfo.tabId === tabId && portaledInfo.el) {
      sideCol = portaledInfo.el;
    }
    if (!sideCol) return false;

    if (!portaledInfo || portaledInfo.el !== sideCol) {
      returnPortaledSideCol();
      portaledInfo = {
        el: sideCol,
        origParent: sideCol.parentNode,
        origNextSibling: sideCol.nextSibling,
        tabId
      };
    }

    sideCol.classList.add('ebi-portaled-side');
    host.innerHTML = '';
    host.appendChild(sideCol);

    if (unifiedTab === 'lexico' && window.EBIConcordance && typeof window.EBIConcordance.paintInlineStudioWidget === 'function') {
      try { window.EBIConcordance.paintInlineStudioWidget(meta.studioId); } catch (e) {}
    }
    return true;
  }

  function setDiagramSubTab(subTab) {
    const api = window.DiagrammingStudio;
    if (!api || typeof api.setRightTab !== 'function') return;
    isSyncingPortal = true;
    try {
      api.setRightTab(subTab);
      lastStudioRightTab['mesa-diagramming'] = subTab;
    } finally {
      isSyncingPortal = false;
    }
    renderPanelContent();
  }

  function collapseAllLexAccordions(openFlag) {
    const tabId = getFocusedWorkshopTabId();
    const meta = tabId ? STUDIO_PORTAL_META[tabId] : null;
    if (meta && window.EBIConcordance && typeof window.EBIConcordance.setAllAccordions === 'function') {
      window.EBIConcordance.setAllAccordions(meta.studioId, Boolean(openFlag));
    }
  }

  function toggleQuickLexMode() {
    quickLexOverride = !quickLexOverride;
    renderPanelContent();
  }

  // ==========================================================================
  // 1. CARRIL VERTICAL DERECHO (#ebiRightRail) — 5 PESTAÑAS UNIFICADAS
  // ==========================================================================
  function renderRail() {
    const rail = document.getElementById('ebiRightRail');
    if (!rail) return;

    const tabs = [
      { id: 'biblia',    icon: '📖', label: 'Biblia',    cls: 'rail-biblia',    tip: 'Lector Bíblico multipestaña + Interlineal flotante (Alt+B)' },
      { id: 'notas',     icon: '📝', label: 'Notas',     cls: 'rail-notas',     tip: 'Cuaderno sincronizado en vivo y notas libres (Alt+N)' },
      { id: 'lexico',    icon: '🔎', label: 'Léxico',    cls: 'rail-lexico',    tip: 'Léxico unificado: Gramática, Comparar Biblias, Strong y Morfología (Alt+L)' },
      { id: 'inspector', icon: '🎛️', label: 'Inspector', cls: 'rail-inspector', tip: 'Inspector contextual del taller activo: 9 Colores, Diagnóstico, Arcos o Piezas (Alt+I)' },
      { id: 'tutor',     icon: '🧑‍🏫', label: 'Tutor',     cls: 'rail-tutor',     tip: 'Revisor Offline, Pistas IA y Evaluación IA del taller activo (Alt+T)' }
    ];

    const bookmarksHtml = st.bibleTabs.map(bt => {
      const abbr = BOOK_ABBREV[bt.bookName] || bt.bookName.slice(0, 3);
      const isAct = st.openTab === 'biblia' && st.activeBibleTabId === bt.id;
      return `
        <button type="button" class="ebi-rail-bmk ${isAct ? 'active' : ''}"
                onclick="EBISideRailPro.openBibleBookmark('${esc(bt.id)}')"
                title="Abrir ${esc(bt.bookName)} ${bt.chapter} (${esc(bt.version)})">
          <span>${esc(abbr)} ${bt.chapter}</span>
        </button>
      `;
    }).join('');

    rail.innerHTML = `
      <div class="ebi-rail-group">
        ${tabs.map(t => `
          <button type="button" class="ebi-rail-tab ${t.cls} ${st.openTab === t.id ? 'active' : ''}"
                  onclick="EBISideRailPro.toggleTab('${t.id}')" title="${esc(t.tip)}">
            <span class="ebi-rail-ico">${t.icon}</span>
            <span class="ebi-rail-lbl">${t.label}</span>
          </button>
        `).join('')}
      </div>
      ${st.openTab !== 'biblia' ? `
        <div class="ebi-rail-sep"></div>
        <div class="ebi-rail-bookmarks" title="Acceso rápido a capítulos abiertos en Biblia">
          ${bookmarksHtml}
          <button type="button" class="ebi-rail-add" onclick="EBISideRailPro.addBibleTab()" title="Abrir nueva pestaña de lectura bíblica">+</button>
        </div>
      ` : ''}
    `;
  }

  function applyPanelLayout() {
    const panel = document.getElementById('ebiRefPanel');
    const splitter = document.getElementById('ebiRefSplitter');
    const stage = document.getElementById('ebiDeskStage');
    if (!panel || !splitter) return;

    const isOpen = Boolean(st.openTab);
    if (!isOpen) returnPortaledSideCol();

    panel.style.display = isOpen ? 'flex' : 'none';
    splitter.style.display = isOpen ? 'block' : 'none';
    if (isOpen) {
      panel.style.flex = `0 0 ${st.panelWidth}px`;
      panel.style.width = `${st.panelWidth}px`;
      panel.dataset.refTab = st.openTab;
    }
    if (stage) stage.classList.toggle('has-ref-panel', isOpen);

    renderRail();
    if (isOpen) renderPanelContent();
    saveState();
    triggerWorkspaceRedraw();
  }

  function openQuickLexCode(code) {
    const clean = String(code || '').trim();
    if (!clean) return;
    quickLexOverride = true;
    st.openTab = 'lexico';
    applyPanelLayout();
    runQuickLexSearch(clean);
  }

  function openTab(tabId) {
    if (!['biblia', 'notas', 'lexico', 'inspector', 'tutor'].includes(tabId)) return;
    if (tabId === 'lexico') quickLexOverride = false;
    st.openTab = tabId;
    if (tabId === 'biblia') {
      const bt = getActiveBibleTab();
      if (bt) ensureChapterLoaded(bt.version, bt.bookName, bt.chapter);
    }
    applyPanelLayout();
  }

  function toggleTab(tabId) {
    if (st.openTab === tabId) {
      st.openTab = null;
      closePopover();
      applyPanelLayout();
    } else {
      openTab(tabId);
    }
  }

  function closePanel() {
    st.openTab = null;
    closePopover();
    applyPanelLayout();
  }

  function setZenHidden(isZen) {
    if (isZen) {
      prevOpenTabBeforeZen = st.openTab;
      if (st.openTab) {
        st.openTab = null;
        closePopover();
        applyPanelLayout();
      }
    } else if (prevOpenTabBeforeZen) {
      const restore = prevOpenTabBeforeZen;
      prevOpenTabBeforeZen = null;
      openTab(restore);
    }
  }

  function onDeskStateChange() {
    if (!st.openTab) return;
    if (['notas', 'lexico', 'inspector', 'tutor'].includes(st.openTab)) {
      renderPanelContent();
    }
  }

  function openBibleBookmark(btId) {
    if (st.bibleTabs.some(t => t.id === btId)) {
      st.activeBibleTabId = btId;
    }
    st.openTab = 'biblia';
    const bt = getActiveBibleTab();
    if (bt) ensureChapterLoaded(bt.version, bt.bookName, bt.chapter);
    applyPanelLayout();
  }

  // ==========================================================================
  // 2. RENDER DEL PANEL UNIFICADO (#ebiRefPanel)
  // ==========================================================================
  function buildBibleHeaderTabsHtml() {
    const bt = getActiveBibleTab();
    return `
      <span class="ebi-ref-ctx-ico" title="Lector Bíblico">📖</span>
      <div class="ebi-ref-head-strip">
        ${st.bibleTabs.map(t => {
          const abbr = BOOK_ABBREV[t.bookName] || t.bookName.slice(0, 3);
          const isAct = bt && t.id === bt.id;
          const verDisp = getReaderVersionDisplay(t.version);
          const isTagT = isTaggedReaderVersion(t.version);
          return `
            <div class="ebi-br-tab ${isAct ? 'active' : ''} ${isTagT ? 'is-inter-tab' : ''}" onclick="EBISideRailPro.selectBibleTab('${esc(t.id)}')" title="${esc(t.bookName)} ${t.chapter} (${esc(verDisp)})">
              <span>${esc(abbr)} ${t.chapter}${isTagT ? ` <small class="ebi-br-tab-ver">${esc(verDisp)}</small>` : ''}</span>
              ${st.bibleTabs.length > 1 ? `<button type="button" class="ebi-br-tab-x" onclick="event.stopPropagation(); EBISideRailPro.closeBibleTab('${esc(t.id)}')" title="Cerrar pestaña">×</button>` : ''}
            </div>
          `;
        }).join('')}
        <button type="button" class="ebi-br-tab-add" onclick="EBISideRailPro.addBibleTab()" title="Nueva pestaña de lectura bíblica">+</button>
      </div>
    `;
  }

  function buildNotesHeaderTabsHtml() {
    const bridge = getActiveStudioNotebookBridge();
    const isLive = st.activeNoteTabId === '__live__' && Boolean(bridge);
    const isAll = st.activeNoteTabId === '__all__';
    const activeFree = st.freeNotes.find(n => n.id === st.activeNoteTabId) || st.freeNotes[0];
    const allCount = collectAllStudyNotesBlocks().length;
    return `
      <span class="ebi-ref-ctx-ico" title="Cuaderno y Notas del Estudio">📝</span>
      <div class="ebi-ref-head-strip notes-strip">
        ${bridge ? `
          <div class="ebi-br-tab live ${isLive ? 'active' : ''}" onclick="EBISideRailPro.selectNoteTab('__live__')" title="Cuaderno sincronizado en vivo del módulo enfocado">
            <span>⚡ Módulo</span>
          </div>
        ` : ''}
        <div class="ebi-br-tab all-tab ${isAll ? 'active' : ''}" onclick="EBISideRailPro.selectNoteTab('__all__')" title="Todas las notas tomadas en los 5 módulos y pasos, unificadas en vivo">
          <span>📚 Todo${allCount ? ` (${allCount})` : ''}</span>
        </div>
        ${st.freeNotes.map(n => `
          <div class="ebi-br-tab free-tab ${!isLive && !isAll && activeFree && activeFree.id === n.id ? 'active' : ''}" onclick="EBISideRailPro.selectNoteTab('${esc(n.id)}')" title="${esc(n.title)}">
            <span class="ebi-ntab-lbl">${esc(n.title)}</span>
            ${st.freeNotes.length > 1 ? `<button type="button" class="ebi-br-tab-x" onclick="event.stopPropagation(); EBISideRailPro.deleteFreeNote('${esc(n.id)}')" title="Eliminar hoja">×</button>` : ''}
          </div>
        `).join('')}
        <button type="button" class="ebi-br-tab-add" onclick="EBISideRailPro.addFreeNote()" title="Crear nueva hoja de notas">+</button>
      </div>
    `;
  }

  function renderPanelContent() {
    const panel = document.getElementById('ebiRefPanel');
    if (!panel || !st.openTab) return;

    // Preservar scroll actual del cuerpo y devolver el portal antes de re-pintar
    const prevBody = document.getElementById('ebiRefBody');
    const prevScroll = prevBody ? prevBody.scrollTop : 0;
    returnPortaledSideCol();

    const tabMeta = {
      biblia:    { accent: '#1e40af', ico: '📖', title: 'Biblia' },
      notas:     { accent: '#b45309', ico: '📝', title: 'Notas' },
      lexico:    { accent: '#0f766e', ico: '🔎', title: 'Léxico' },
      inspector: { accent: '#4f46e5', ico: '🎛️', title: 'Inspector' },
      tutor:     { accent: '#0284c7', ico: '🧑‍🏫', title: 'Tutor' }
    }[st.openTab] || { accent: '#1e40af', ico: '📖', title: 'Referencia' };

    const focusWorkshopId = getFocusedWorkshopTabId();
    const wsMeta = focusWorkshopId ? STUDIO_PORTAL_META[focusWorkshopId] : null;
    const usePortal = (st.openTab === 'inspector' || st.openTab === 'tutor') || (st.openTab === 'lexico' && Boolean(wsMeta) && !quickLexOverride);

    let headContentHtml = '';
    let innerHtml = '';

    if (st.openTab === 'biblia') {
      headContentHtml = buildBibleHeaderTabsHtml();
      innerHtml = renderBibleTabHtml();
    } else if (st.openTab === 'notas') {
      headContentHtml = buildNotesHeaderTabsHtml();
      innerHtml = renderNotesTabHtml();
    } else if (usePortal && wsMeta) {
      const diagCurRt = (focusWorkshopId === 'mesa-diagramming' && window.DiagrammingStudio && window.DiagrammingStudio.getState)
        ? window.DiagrammingStudio.getState().rightTab
        : '';
      headContentHtml = `
        <div class="ebi-ref-ctx-title-grp">
          <span class="ebi-ref-ctx-ico">${tabMeta.ico}</span>
          <strong class="ebi-ref-ctx-title">${esc(tabMeta.title)}</strong>
          <span class="ebi-portal-mod-badge">${esc(wsMeta.label)}</span>
        </div>
        <div class="ebi-portal-sub-actions">
          ${st.openTab === 'lexico' ? `
            <button type="button" class="ebi-br-mini" onclick="EBISideRailPro.collapseAllLexAccordions(false)" title="Contraer las 4 secciones de Léxico">⊟</button>
            <button type="button" class="ebi-br-mini" onclick="EBISideRailPro.collapseAllLexAccordions(true)" title="Expandir las 4 secciones de Léxico">⊞</button>
            <button type="button" class="ebi-br-mini" onclick="EBISideRailPro.toggleQuickLexMode()" title="Cambiar a buscador global rápido">⚡ Global</button>
          ` : ''}
          ${(st.openTab === 'inspector' && focusWorkshopId === 'mesa-diagramming') ? `
            <button type="button" class="ebi-inl-pill ${diagCurRt !== 'ref' ? 'active' : ''}" onclick="EBISideRailPro.setDiagramSubTab('inspector')">📐 Pieza</button>
            <button type="button" class="ebi-inl-pill ${diagCurRt === 'ref' ? 'active' : ''}" onclick="EBISideRailPro.setDiagramSubTab('ref')">📖 BASDIAG</button>
          ` : ''}
        </div>
      `;
      innerHtml = `<div id="ebiRefPortalHost" class="ebi-ref-portal-host"></div>`;
    } else if (st.openTab === 'lexico') {
      headContentHtml = `
        <div class="ebi-ref-ctx-title-grp">
          <span class="ebi-ref-ctx-ico">🔎</span>
          <strong class="ebi-ref-ctx-title">Léxico Global</strong>
        </div>
        <div class="ebi-portal-sub-actions">
          ${wsMeta ? `<button type="button" class="ebi-br-mini" onclick="EBISideRailPro.toggleQuickLexMode()" title="Volver al acordeón Léxico de ${esc(wsMeta.label)}">↩ ${esc(wsMeta.label)}</button>` : ''}
        </div>
      `;
      innerHtml = renderLexiconTabHtml();
    } else {
      headContentHtml = `
        <div class="ebi-ref-ctx-title-grp">
          <span class="ebi-ref-ctx-ico">${tabMeta.ico}</span>
          <strong class="ebi-ref-ctx-title">${esc(tabMeta.title)}</strong>
        </div>
      `;
      innerHtml = `
        <div class="ebi-ref-empty">
          <strong>${st.openTab === 'tutor' ? '🧑‍🏫 Tutor del Taller' : '🎛️ Inspector Contextual'}</strong><br>
          Esta vista muestra las herramientas de <em>Morfología (1)</em>, <em>Markup (2)</em>, <em>Fraseo (3)</em>, <em>Arcing (4)</em> o <em>Diagramming (5)</em>.<br><br>
          <div style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap;">
            <button type="button" class="st-btn secondary st-xs" onclick="EBIBiblearcDesk.openModule('mesa-morfologia')">1. Morfología</button>
            <button type="button" class="st-btn secondary st-xs" onclick="EBIBiblearcDesk.openModule('mesa-markup')">2. Markup</button>
            <button type="button" class="st-btn secondary st-xs" onclick="EBIBiblearcDesk.openModule('mesa-herramientas')">3. Fraseo</button>
          </div>
        </div>
      `;
    }

    panel.innerHTML = `
      <div class="ebi-ref-head" style="--ref-accent:${tabMeta.accent};">
        <div class="ebi-ref-head-ctx">${headContentHtml}</div>
        <button type="button" class="ebi-ref-close-btn" onclick="EBISideRailPro.closePanel()" title="Contraer panel unificado">✕</button>
      </div>
      <div class="ebi-ref-body" id="ebiRefBody">${innerHtml}</div>
    `;

    if (usePortal && wsMeta) {
      mountPortalIntoHost(focusWorkshopId, st.openTab);
      const newHost = document.getElementById('ebiRefPortalHost');
      if (newHost && prevScroll > 0) newHost.scrollTop = prevScroll;
    }

    if (st.openTab === 'biblia' && st.highlightVerse) {
      const targetV = panel.querySelector(`[data-br-verse="${st.highlightVerse}"]`);
      if (targetV) {
        setTimeout(() => targetV.scrollIntoView({ behavior: 'smooth', block: 'center' }), 40);
      }
    }
  }

  // ==========================================================================
  // 3. PESTAÑA 1: LECTOR BÍBLICO MULTIPESTAÑA OFFLINE
  // ==========================================================================
  async function ensureChapterLoaded(ver, bookName, chapter) {
    const key = `${ver}|${bookName}|${chapter}`;
    if (chapterCache.has(key)) return chapterCache.get(key);

    const isTagged = isTaggedReaderVersion(ver);
    if (isTagged) {
      if (!window.EBIConcordance || typeof window.EBIConcordance.getChapterInterlinearData !== 'function') {
        return [];
      }
      chapterLoading = true;
      if (st.openTab === 'biblia') renderPanelContent();
      try {
        const res = await window.EBIConcordance.getChapterInterlinearData(bookName, Number(chapter) || 1, ver);
        const list = (res && res.ok && Array.isArray(res.verses)) ? res.verses : [];
        if (list.length) chapterCache.set(key, list);
        return list;
      } catch (e) {
        return [];
      } finally {
        chapterLoading = false;
        if (st.openTab === 'biblia') renderPanelContent();
      }
    }

    if (!window.ExegesisBibleStore || typeof window.ExegesisBibleStore.getVersesForPassage !== 'function') {
      return [];
    }
    chapterLoading = true;
    if (st.openTab === 'biblia') renderPanelContent();
    try {
      const verses = await window.ExegesisBibleStore.getVersesForPassage(ver, bookName, Number(chapter) || 1, 1, 200);
      const list = Array.isArray(verses) ? verses : [];
      if (list.length) chapterCache.set(key, list);
      return list;
    } catch (e) {
      return [];
    } finally {
      chapterLoading = false;
      if (st.openTab === 'biblia') renderPanelContent();
    }
  }

  function renderBibleTabHtml() {
    const bt = getActiveBibleTab();
    const versions = getPlainVersions();
    const eligibleTagged = getEligibleTaggedForBook(bt.bookName);
    const activeTaggedEd = findTaggedEdition(bt.version);
    const isTaggedVer = Boolean(activeTaggedEd);
    const isTaggedMismatch = isTaggedVer && !isTaggedCompatibleWithBook(activeTaggedEd, bt.bookName);
    const verDisplay = getReaderVersionDisplay(bt.version);
    const books = getBookList();
    const key = `${bt.version}|${bt.bookName}|${bt.chapter}`;
    const verses = chapterCache.get(key) || null;

    if (verses === null && !chapterLoading && !isTaggedMismatch) {
      setTimeout(() => ensureChapterLoaded(bt.version, bt.bookName, bt.chapter), 10);
    }

    const taggedOptionsHtml = eligibleTagged.map(ed => {
      const shortTag = String(ed.shortTitle || ed.id).split(' ')[0];
      const sc = String(ed.scope || 'FULL').toUpperCase();
      const scLbl = sc === 'NT' ? 'NT' : ((sc === 'OT' || sc === 'AT') ? 'AT' : 'AT/NT');
      const isSel = String(bt.version || '').toUpperCase() === String(ed.id || '').toUpperCase();
      return `<option value="${esc(ed.id)}" ${isSel ? 'selected' : ''}>${esc(shortTag)} (${esc(scLbl)})</option>`;
    }).join('');

    const fallbackSelectedOpt = (isTaggedMismatch && activeTaggedEd)
      ? `<option value="${esc(activeTaggedEd.id)}" selected>${esc(verDisplay)} (otro test.)</option>`
      : '';

    const controlsHtml = `
      <div class="ebi-br-controls">
        <select class="ebi-br-sel ver" onchange="EBISideRailPro.updateBibleTab('version', this.value)" title="Versión bíblica o Interlineal (1 clic exacto)">
          <optgroup label="📖 Biblias en Español">
            ${versions.map(v => `<option value="${esc(v)}" ${bt.version === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}
          </optgroup>
          ${(eligibleTagged.length || fallbackSelectedOpt) ? `
            <optgroup label="🏛️ Interlineales / Originales (1 clic exacto)">
              ${fallbackSelectedOpt}
              ${taggedOptionsHtml}
            </optgroup>
          ` : ''}
        </select>
        <select class="ebi-br-sel book" onchange="EBISideRailPro.updateBibleTab('bookName', this.value)" title="Libro bíblico">
          ${books.map(b => `<option value="${esc(b.name)}" ${bt.bookName === b.name ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}
        </select>
        <div class="ebi-br-chap-nav">
          <button type="button" class="ebi-br-mini" onclick="EBISideRailPro.stepChapter(-1)" title="Capítulo anterior">‹</button>
          <input type="number" class="ebi-br-chap-inp" min="1" max="150" value="${bt.chapter}" onchange="EBISideRailPro.updateBibleTab('chapter', this.value)" aria-label="Capítulo" />
          <button type="button" class="ebi-br-mini" onclick="EBISideRailPro.stepChapter(1)" title="Capítulo siguiente">›</button>
        </div>
      </div>
      <div class="ebi-br-subbar">
        <button type="button" class="ebi-br-chip" onclick="EBISideRailPro.syncReaderWithActivePassage()" title="Ir al pasaje activo de la Mesa">🎯 Pasaje activo</button>
        <button type="button" class="ebi-br-chip" onclick="EBISideRailPro.sendReaderChapterToMesa()" title="Cargar este capítulo en el panel enfocado de la Mesa">↗ A Mesa</button>
        <div class="ebi-br-font-btns">
          <button type="button" class="ebi-br-mini" onclick="EBISideRailPro.stepFont(-1)" title="Reducir texto">A−</button>
          <button type="button" class="ebi-br-mini" onclick="EBISideRailPro.stepFont(1)" title="Aumentar texto">A+</button>
        </div>
      </div>
    `;

    let readerBody = '';
    if (isTaggedMismatch) {
      const recId = pickDefaultTaggedForBook(bt.bookName, 'LBLA');
      const recDisp = getReaderVersionDisplay(recId);
      readerBody = `
        <div class="ebi-ref-empty">
          <strong>${esc(verDisplay)}</strong> no cubre <strong>${esc(bt.bookName)}</strong>.<br><br>
          <button type="button" class="st-btn primary st-xs" onclick="EBISideRailPro.updateBibleTab('version', '${esc(recId)}')">🏛️ Cambiar a ${esc(recDisp)}</button>
        </div>
      `;
    } else if (chapterLoading && !verses) {
      readerBody = `<div class="ebi-ref-empty">⏳ Cargando ${esc(bt.bookName)} ${bt.chapter} (${esc(verDisplay)})…</div>`;
    } else if (!verses || !verses.length) {
      readerBody = `<div class="ebi-ref-empty">No se encontraron versículos para <strong>${esc(bt.bookName)} ${bt.chapter}</strong> en ${esc(verDisplay)}.</div>`;
    } else if (isTaggedVer) {
      const isRtlEd = Boolean(activeTaggedEd.r2l || String(activeTaggedEd.dir || '').toLowerCase() === 'rtl' || (verses[0] && verses[0].isRtl));
      const isSpanishTagged = !isRtlEd && !activeTaggedEd.isInterlinear && String(activeTaggedEd.lang || '').toLowerCase() !== 'el';

      const versesMarkup = verses.map(v => {
        const isHl = Number(st.highlightVerse) === Number(v.verse);
        const tokens = (v.vObj && Array.isArray(v.vObj.tokens)) ? v.vObj.tokens : [];
        const hebGlosses = Array.isArray(v.hebrewGlosses) ? v.hebrewGlosses : [];
        const heRefHtml = v.heRef
          ? `<span class="ebi-heref-badge" dir="ltr" title="Versificación hebrea (Texto Masorético)">Heb. ${esc(v.heRef)}</span>`
          : '';

        if (isSpanishTagged) {
          const segsHtml = tokens.map((tok, tIdx) => {
            const segTxt = String(tok.text || tok.orig || '').trim();
            if (!segTxt) return '';
            const isActTok = Boolean(
              popState &&
              String(popState.taggedId || '').toUpperCase() === String(bt.version || '').toUpperCase() &&
              Number(popState.verse) === Number(v.verse) &&
              popState.selectedTokenIdx === tIdx &&
              popState.bookName === bt.bookName &&
              Number(popState.chapter) === Number(bt.chapter)
            );
            const sCode = pickPrimaryStrongForToken(tok);
            const tip = sCode ? `${sCode}${tok.morphs && tok.morphs[0] ? ' · ' + tok.morphs[0] : ''} · Clic para abrir Léxico exacto` : 'Clic para abrir Interlineal';
            return `<span class="ebi-br-word is-tagged-es ${isActTok ? 'is-active-word' : ''}" data-br-v="${v.verse}" data-br-tokidx="${tIdx}" title="${esc(tip)}" onclick="EBISideRailPro.openTaggedTokenPopover(event, ${v.verse}, ${tIdx})">${esc(segTxt)}</span>`;
          }).filter(Boolean).join(' ');
          return `
            <span class="ebi-br-verse ${isHl ? 'is-hl' : ''}" data-br-verse="${v.verse}">
              <button type="button" class="ebi-br-vnum" onclick="EBISideRailPro.openWordPopover(event, ${v.verse}, '')" title="Clic: comparar versiones e interlineal de v.${v.verse}">${v.verse}</button>${segsHtml}
            </span>
          `;
        }

        // Edición original / interlineal (TAGNT+, iNA27+, iBY+, TGNT+, TAHOT+, WLC+, BHS+)
        const toksHtml = tokens.map((tok, tIdx) => {
          const isActTok = Boolean(
            popState &&
            String(popState.taggedId || '').toUpperCase() === String(bt.version || '').toUpperCase() &&
            Number(popState.verse) === Number(v.verse) &&
            popState.selectedTokenIdx === tIdx &&
            popState.bookName === bt.bookName &&
            Number(popState.chapter) === Number(bt.chapter)
          );
          const sCode = pickPrimaryStrongForToken(tok);
          const mCode = (tok.morphs && tok.morphs[0]) ? tok.morphs[0] : '';
          const origStr = isRtlEd ? String(tok.text || tok.orig || '').trim() : String(tok.orig || tok.text || '').trim();
          const esStr = isRtlEd
            ? String(hebGlosses[tIdx] || '').trim()
            : (tok.orig && tok.text ? String(tok.text).trim() : '');
          if (!origStr && !esStr) return '';
          const tip = [origStr, esStr ? `«${esStr}»` : '', sCode, mCode].filter(Boolean).join(' · ') + ' · Clic: selección exacta';
          return `
            <span class="ebi-br-tok ${isRtlEd ? 'is-heb' : 'is-grk'} ${isActTok ? 'is-active-word' : ''}"
                  data-br-v="${v.verse}" data-br-tokidx="${tIdx}"
                  title="${esc(tip)}"
                  onclick="EBISideRailPro.openTaggedTokenPopover(event, ${v.verse}, ${tIdx})">
              <span class="ebi-br-tok-orig" ${isRtlEd ? 'dir="rtl" lang="he"' : 'lang="el"'}>${esc(origStr || '—')}</span>
              ${esStr ? `<span class="ebi-br-tok-es" dir="ltr">${esc(esStr)}</span>` : ''}
            </span>
          `;
        }).filter(Boolean).join('');

        return `
          <div class="ebi-br-inter-verse ${isRtlEd ? 'is-rtl' : ''} ${isHl ? 'is-hl' : ''}" data-br-verse="${v.verse}" ${isRtlEd ? 'dir="rtl"' : ''}>
            <span class="ebi-br-inter-vhead" dir="ltr">
              <button type="button" class="ebi-br-vnum" onclick="EBISideRailPro.openWordPopover(event, ${v.verse}, '')" title="Clic: comparar versiones de v.${v.verse}">${v.verse}</button>${heRefHtml}
            </span>
            <div class="ebi-br-inter-toks">${toksHtml}</div>
          </div>
        `;
      }).join(isSpanishTagged ? ' ' : '');

      readerBody = `
        <div class="ebi-br-paper ${isSpanishTagged ? '' : 'is-inter-paper'}" style="font-size:${st.readerFontSize}px;">
          <div class="ebi-br-heading">
            <span class="ebi-br-book-h">${esc(bt.bookName)} ${bt.chapter}</span>
            <span class="ebi-br-ver-tag is-inter-tag" title="Selección directa 1-clic sobre el texto original">🏛️ ${esc(verDisplay)} · 1 clic exacto</span>
          </div>
          <div class="ebi-br-hint">🎯 <strong>Modo Interlineal Directo:</strong> haz clic en cualquier palabra para abrir al instante su <strong>Strong</strong>, <strong>Multiléxico</strong> y <strong>Morfología</strong> exactos (0 % adivinación).</div>
          <div class="${isSpanishTagged ? 'ebi-br-text' : 'ebi-br-inter-list'}">${versesMarkup}</div>
        </div>
      `;
    } else {
      const versesMarkup = verses.map(v => {
        const isHl = Number(st.highlightVerse) === Number(v.verse);
        const words = String(v.text || '').trim().split(/\s+/).filter(Boolean);
        const wordsHtml = words.map((rawW, wIdx) => {
          const cw = cleanWord(rawW);
          const isActW = Boolean(popState && Number(popState.verse) === Number(v.verse) && popState.originWordIdx === wIdx && popState.bookName === bt.bookName && Number(popState.chapter) === Number(bt.chapter));
          return `<span class="ebi-br-word ${isActW ? 'is-active-word' : ''}" data-br-v="${v.verse}" data-br-widx="${wIdx}" onclick="EBISideRailPro.openWordPopover(event, ${v.verse}, '${esc(cw)}', ${wIdx}, ${words.length})">${esc(rawW)}</span>`;
        }).join(' ');
        return `
          <span class="ebi-br-verse ${isHl ? 'is-hl' : ''}" data-br-verse="${v.verse}">
            <button type="button" class="ebi-br-vnum" onclick="EBISideRailPro.openWordPopover(event, ${v.verse}, '')" title="Clic: comparar versiones e interlineal de v.${v.verse}">${v.verse}</button>${wordsHtml}
          </span>
        `;
      }).join(' ');

      readerBody = `
        <div class="ebi-br-paper" style="font-size:${st.readerFontSize}px;">
          <div class="ebi-br-heading">
            <span class="ebi-br-book-h">${esc(bt.bookName)} ${bt.chapter}</span>
            <span class="ebi-br-ver-tag">${esc(bt.version)}</span>
          </div>
          <div class="ebi-br-hint">Clic en cualquier <strong>versículo</strong> o <strong>palabra</strong> para abrir Versiones, Interlineal, Multiléxico y Morfología. Para <strong>selección directa en 1 clic</strong>, elige <strong>TAGNT+ / TAHOT+ / RV1960+</strong> en el selector de arriba.</div>
          <div class="ebi-br-text">${versesMarkup}</div>
        </div>
      `;
    }

    return `${controlsHtml}<div class="ebi-br-scroll">${readerBody}</div>`;
  }

  function selectBibleTab(id) {
    if (!st.bibleTabs.some(t => t.id === id)) return;
    st.activeBibleTabId = id;
    st.highlightVerse = null;
    const bt = getActiveBibleTab();
    if (bt) ensureChapterLoaded(bt.version, bt.bookName, bt.chapter);
    saveState();
    renderRail();
    renderPanelContent();
  }

  function addBibleTab() {
    const cur = getActiveBibleTab();
    const newTab = {
      id: uid('bt_'),
      bookName: cur ? cur.bookName : 'Salmos',
      chapter: cur ? cur.chapter : 19,
      version: cur ? cur.version : 'LBLA'
    };
    st.bibleTabs.push(newTab);
    st.activeBibleTabId = newTab.id;
    st.openTab = 'biblia';
    st.highlightVerse = null;
    ensureChapterLoaded(newTab.version, newTab.bookName, newTab.chapter);
    applyPanelLayout();
  }

  function closeBibleTab(id) {
    if (st.bibleTabs.length <= 1) return;
    st.bibleTabs = st.bibleTabs.filter(t => t.id !== id);
    if (st.activeBibleTabId === id) st.activeBibleTabId = st.bibleTabs[0].id;
    saveState();
    renderRail();
    renderPanelContent();
  }

  function ensureCompatibleVersionForBook(bt, notify) {
    if (!bt) return;
    const ed = findTaggedEdition(bt.version);
    if (ed && !isTaggedCompatibleWithBook(ed, bt.bookName)) {
      const nextId = pickDefaultTaggedForBook(bt.bookName, 'LBLA');
      if (nextId && nextId !== bt.version) {
        bt.version = nextId;
        if (notify) {
          toast(`🏛️ Cambiado automáticamente a ${getReaderVersionDisplay(nextId)} para ${isBookNT(bt.bookName) ? 'Nuevo Testamento' : 'Antiguo Testamento'}`);
        }
      }
    }
  }

  function updateBibleTab(field, value) {
    const bt = getActiveBibleTab();
    if (!bt) return;
    if (field === 'chapter') {
      bt.chapter = Math.max(1, Math.min(150, parseInt(value, 10) || 1));
    } else if (field === 'bookName') {
      bt.bookName = String(value || 'Colosenses');
      bt.chapter = 1;
      ensureCompatibleVersionForBook(bt, true);
    } else if (field === 'version') {
      bt.version = String(value || 'LBLA');
    }
    st.highlightVerse = null;
    saveState();
    renderRail();
    ensureChapterLoaded(bt.version, bt.bookName, bt.chapter);
    renderPanelContent();
  }

  function stepChapter(delta) {
    const bt = getActiveBibleTab();
    if (!bt) return;
    bt.chapter = Math.max(1, Math.min(150, (Number(bt.chapter) || 1) + delta));
    st.highlightVerse = null;
    saveState();
    renderRail();
    ensureChapterLoaded(bt.version, bt.bookName, bt.chapter);
    renderPanelContent();
  }

  function stepFont(delta) {
    st.readerFontSize = Math.max(12, Math.min(23, Number(st.readerFontSize) + delta));
    saveState();
    renderPanelContent();
  }

  function syncReaderWithActivePassage() {
    const bt = getActiveBibleTab();
    if (!bt) return;
    const bookSel = document.getElementById('bibleBook');
    const verSel = document.getElementById('phrasingBibleVersion');
    const chInp = document.getElementById('bibleChapter');
    const vsInp = document.getElementById('bibleVerseStart');
    if (bookSel && bookSel.value) bt.bookName = bookSel.value.split('|')[0];
    if (isTaggedReaderVersion(bt.version)) {
      ensureCompatibleVersionForBook(bt, false);
    } else if (verSel && verSel.value) {
      bt.version = verSel.value;
    }
    if (chInp && chInp.value) bt.chapter = Math.max(1, parseInt(chInp.value, 10) || 1);
    st.highlightVerse = vsInp ? (parseInt(vsInp.value, 10) || null) : null;
    saveState();
    renderRail();
    ensureChapterLoaded(bt.version, bt.bookName, bt.chapter);
    renderPanelContent();
  }

  function jumpToVerseInReader(bookName, chapter, verse, versionOverride) {
    const bt = getActiveBibleTab();
    if (!bt) return;
    bt.bookName = bookName;
    bt.chapter = Number(chapter) || 1;
    if (versionOverride) bt.version = versionOverride;
    ensureCompatibleVersionForBook(bt, false);
    st.highlightVerse = Number(verse) || null;
    st.openTab = 'biblia';
    ensureChapterLoaded(bt.version, bt.bookName, bt.chapter);
    applyPanelLayout();
  }

  function syncVerseIfBibleOpen(bookName, chapter, verse, versionOverride) {
    if (st.openTab !== 'biblia') return false;
    const bt = getActiveBibleTab();
    if (!bt || !bookName) return false;

    const targetChap = Number(chapter) || 1;
    const targetVerse = Number(verse) || null;
    const normB = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const sameChap = normB(bt.bookName) === normB(bookName) && Number(bt.chapter) === targetChap && (!versionOverride || bt.version === versionOverride);

    bt.bookName = bookName;
    bt.chapter = targetChap;
    if (versionOverride) bt.version = versionOverride;
    ensureCompatibleVersionForBook(bt, false);
    st.highlightVerse = targetVerse;
    saveState();

    const panel = document.getElementById('ebiRefPanel');
    if (sameChap && panel && targetVerse) {
      const targetEl = panel.querySelector(`[data-br-verse="${targetVerse}"]`);
      if (targetEl) {
        panel.querySelectorAll('.ebi-br-verse.is-hl').forEach(el => el.classList.remove('is-hl'));
        targetEl.classList.add('is-hl');
        setTimeout(() => targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' }), 25);
        return true;
      }
    }

    renderRail();
    ensureChapterLoaded(bt.version, bt.bookName, bt.chapter);
    renderPanelContent();
    return true;
  }

  function sendReaderChapterToMesa() {
    const bt = getActiveBibleTab();
    if (!bt) return;
    if (window.EBIUIPro && typeof window.EBIUIPro.executeQuickCommand === 'function') {
      const abbr = BOOK_ABBREV[bt.bookName] || bt.bookName;
      const key = `${bt.version}|${bt.bookName}|${bt.chapter}`;
      const vs = chapterCache.get(key) || [];
      const maxV = vs.length ? Math.min(vs.length, 15) : 12;
      const verSel = document.getElementById('phrasingBibleVersion');
      const targetPlainVer = isTaggedReaderVersion(bt.version)
        ? ((verSel && verSel.value) || getPlainVersions()[0] || 'LBLA')
        : bt.version;
      window.EBIUIPro.executeQuickCommand(`${abbr} ${bt.chapter}:1-${maxV} ${targetPlainVer}`);
      toast(`📖 Enviado ${bt.bookName} ${bt.chapter}:1–${maxV} (${targetPlainVer}) al panel activo`);
    }
  }

  // ==========================================================================
  // 4. TARJETA FLOTANTE DE ESTUDIO RÁPIDO EBI (VERSIONES / INTERLINEAL / LÉXICO / MORF.)
  // ==========================================================================
  function pickDefaultTaggedForBook(bookName, readingVersion) {
    if (window.EBIConcordance && typeof window.EBIConcordance.getRecommendedTaggedBibleId === 'function') {
      const rec = window.EBIConcordance.getRecommendedTaggedBibleId(bookName, readingVersion, { requireMorph: false });
      if (rec) return rec;
    }
    const catalog = getTaggedCatalog();
    const findId = (id) => catalog.find(c => String(c.id).toUpperCase() === id);
    const nt = isBookNT(bookName);
    const ver = String(readingVersion || 'LBLA').toUpperCase();
    if (nt) {
      const isByz = ver === 'RVR1960' || ver === 'RVC' || ver === 'RV1960' || ver === 'RV1909';
      const order = isByz ? ['TAGNT_SM', 'IBY', 'INA27', 'TGNT_SM', 'RV1960_SM'] : ['TAGNT_SM', 'INA27', 'IBY', 'TGNT_SM', 'RV1960_SM'];
      for (let i = 0; i < order.length; i++) {
        const hit = findId(order[i]);
        if (hit) return hit.id;
      }
    } else {
      const order = ['TAHOT_SM', 'WLC_SM', 'BHS_SM', 'RV1960_SM', 'RV1909'];
      for (let i = 0; i < order.length; i++) {
        const hit = findId(order[i]);
        if (hit) return hit.id;
      }
    }
    return catalog[0] ? catalog[0].id : 'RV1960_SM';
  }

  async function openWordPopover(ev, verseNum, wordStr, wordIdx, totalWords) {
    if (ev) ev.stopPropagation();
    const bt = getActiveBibleTab();
    if (!bt) return;

    const anchorRect = ev && ev.currentTarget ? ev.currentTarget.getBoundingClientRect() : null;
    const nt = isBookNT(bt.bookName);
    const defaultTagged = isTaggedReaderVersion(bt.version) ? bt.version : pickDefaultTaggedForBook(bt.bookName, bt.version);
    const startTab = wordStr ? 'interlinear' : 'versions';
    const cw = cleanWord(wordStr);
    const relPos = (typeof wordIdx === 'number' && typeof totalWords === 'number' && totalWords > 1)
      ? Math.max(0, Math.min(1, wordIdx / (totalWords - 1)))
      : null;
    const chapKey = `${bt.version}|${bt.bookName}|${bt.chapter}`;
    const chapVerses = chapterCache.get(chapKey) || [];
    const curVerseObj = chapVerses.find(v => Number(v.verse) === Number(verseNum));
    const verseWords = curVerseObj ? String(curVerseObj.text || '').trim().split(/\s+/).filter(Boolean) : null;

    popState = {
      bookName: bt.bookName,
      testament: nt ? 'NT' : 'AT',
      readingVersion: bt.version || 'LBLA',
      chapter: bt.chapter,
      verse: Number(verseNum) || 1,
      word: cw,
      originWord: cw,
      originWordIdx: typeof wordIdx === 'number' ? wordIdx : -1,
      directTokenIdx: -1,
      verseWords,
      matchKind: 'manual',
      selectedTokenWord: '',
      selectedTokenGloss: '',
      hebrewGlosses: [],
      relPos,
      tab: startTab,
      taggedId: defaultTagged,
      selectedTokenIdx: -1,
      matchedTokenIndices: [],
      strongCode: '',
      dStrongCode: '',
      morphCode: '',
      subDict: 'ALL',
      loading: true,
      versionsRows: [],
      interData: null,
      anchorRect,
      dragPos: null
    };

    syncActiveBibleWordHighlight();
    renderPopover();
    await loadPopoverData();
  }

  // Selección directa 1-clic 100 % exacta desde una Biblia Interlineal / Etiquetada en el Lector (v23.15)
  async function openTaggedTokenPopover(ev, verseNum, tokIdx) {
    if (ev) ev.stopPropagation();
    const bt = getActiveBibleTab();
    if (!bt) return;

    const anchorRect = ev && ev.currentTarget ? ev.currentTarget.getBoundingClientRect() : null;
    const nt = isBookNT(bt.bookName);
    const chapKey = `${bt.version}|${bt.bookName}|${bt.chapter}`;
    const chapVerses = chapterCache.get(chapKey) || [];
    const curVerseObj = chapVerses.find(v => Number(v.verse) === Number(verseNum)) || null;
    const vObj = curVerseObj && curVerseObj.vObj ? curVerseObj.vObj : null;
    const tokens = (vObj && Array.isArray(vObj.tokens)) ? vObj.tokens : [];
    const idx = Number(tokIdx);
    const tok = (!Number.isNaN(idx) && idx >= 0 && tokens[idx]) ? tokens[idx] : null;
    const hebrewGlosses = (curVerseObj && Array.isArray(curVerseObj.hebrewGlosses)) ? curVerseObj.hebrewGlosses.slice() : [];
    const isRtl = Boolean((vObj && vObj.isRtl) || (curVerseObj && curVerseObj.isRtl));

    const cleanTokText = tok ? cleanWord(tok.text || tok.orig || '') : '';
    const heGloss = (idx >= 0 && hebrewGlosses[idx]) ? String(hebrewGlosses[idx]).trim() : '';
    const primaryStrong = tok ? pickPrimaryStrongForToken(tok) : '';
    const normBase = (c) => String(c || '').replace(/^([HAG])0*(\d+)[A-Za-z]?$/i, (_, pfx, num) => pfx.toUpperCase() + String(parseInt(num, 10)));
    const matchedDs = (tok && primaryStrong && Array.isArray(tok.dStrongs) && tok.dStrongs.length)
      ? (tok.dStrongs.find(d => normBase(d) === normBase(primaryStrong)) || tok.dStrongs[0])
      : ((tok && tok.dStrongs && tok.dStrongs[0]) ? tok.dStrongs[0] : '');
    const morphCode = (tok && tok.morphs && tok.morphs[0]) ? tok.morphs[0] : '';
    const displayWord = isRtl ? (heGloss || cleanTokText) : (cleanTokText || (tok && tok.orig ? cleanWord(tok.orig) : ''));

    const preloadedInter = vObj ? {
      ok: true,
      foundVerse: true,
      vObj,
      hebrewGlosses,
      matchedCodes: primaryStrong ? [primaryStrong] : [],
      matchedMorphs: morphCode ? [morphCode] : [],
      matchedTokenIndices: idx >= 0 ? [idx] : [],
      primaryTokenIndex: idx,
      matchKind: 'direct_token',
      suggestedCodes: primaryStrong ? [primaryStrong] : [],
      bibleStore: curVerseObj.bibleStore || null,
      lexStore: curVerseObj.lexStore || null
    } : null;

    popState = {
      bookName: bt.bookName,
      testament: nt ? 'NT' : 'AT',
      readingVersion: getReaderVersionDisplay(bt.version),
      chapter: bt.chapter,
      verse: Number(verseNum) || 1,
      word: displayWord,
      originWord: isRtl ? heGloss : displayWord,
      originWordIdx: -1,
      directTokenIdx: tok ? idx : -1,
      verseWords: null,
      matchKind: tok ? 'direct_token' : 'manual',
      selectedTokenWord: cleanTokText,
      selectedTokenGloss: heGloss,
      hebrewGlosses,
      relPos: null,
      tab: 'interlinear',
      taggedId: bt.version,
      selectedTokenIdx: tok ? idx : -1,
      matchedTokenIndices: tok ? [idx] : [],
      strongCode: primaryStrong || matchedDs || '',
      dStrongCode: matchedDs || '',
      morphCode,
      subDict: 'ALL',
      loading: !preloadedInter,
      versionsRows: [],
      interData: preloadedInter,
      anchorRect,
      dragPos: null
    };

    syncActiveBibleWordHighlight();
    renderPopover();
    await loadPopoverData();
  }

  async function openVerseQuickStudy(ev, bookName, chapter, verseNum, startTab, readingVersion) {
    if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
    const bName = String(bookName || '').trim();
    if (!bName) return;
    const ch = Number(chapter) || 1;
    const vNum = Number(verseNum) || 1;
    const bt = getActiveBibleTab();
    const ver = String(readingVersion || (bt && bt.version) || 'LBLA').trim();
    const nt = isBookNT(bName);
    const defaultTagged = pickDefaultTaggedForBook(bName, ver);
    const tab = ['versions', 'interlinear', 'lexicon', 'morph'].includes(startTab) ? startTab : 'versions';
    const anchorRect = (ev && typeof ev.clientY === 'number')
      ? { left: ev.clientX || 0, top: ev.clientY || 80, width: 1, height: 1 }
      : (ev && ev.currentTarget ? ev.currentTarget.getBoundingClientRect() : null);

    popState = {
      bookName: bName,
      testament: nt ? 'NT' : 'AT',
      readingVersion: ver,
      chapter: ch,
      verse: vNum,
      word: '',
      originWord: '',
      originWordIdx: -1,
      selectedTokenWord: '',
      selectedTokenGloss: '',
      hebrewGlosses: [],
      relPos: null,
      tab,
      taggedId: defaultTagged,
      selectedTokenIdx: -1,
      matchedTokenIndices: [],
      strongCode: '',
      dStrongCode: '',
      morphCode: '',
      subDict: 'ALL',
      loading: true,
      versionsRows: [],
      interData: null,
      anchorRect,
      dragPos: null
    };

    renderPopover();
    await loadPopoverData();
  }

  async function loadPopoverData() {
    if (!popState) return;
    const p = popState;
    const isDirectPreloaded = typeof p.directTokenIdx === 'number' && p.directTokenIdx >= 0 && Boolean(p.interData && p.interData.vObj);
    if (!isDirectPreloaded) {
      p.loading = true;
      renderPopover();
    }

    const cmpVers = getCompareVersions();
    const tasks = [];
    // 1. Cargar versiones paralelas
    tasks.push(Promise.all(cmpVers.map(async ver => {
      try {
        if (!window.ExegesisBibleStore) return { ver, text: '' };
        const arr = await window.ExegesisBibleStore.getVersesForPassage(ver, p.bookName, p.chapter, p.verse, p.verse);
        return { ver, text: (arr && arr[0] && arr[0].text) ? arr[0].text : '' };
      } catch (e) {
        return { ver, text: '' };
      }
    })).then(rows => {
      if (popState === p) p.versionsRows = rows.filter(r => r.text);
    }));

    // 2. Interlineal del versículo:
    //    - Si vino de 1 clic directo sobre una edición interlineal/etiquetada, preservar el token exacto (0 % adivinación).
    //    - Si vino de una Biblia plana (LBLA, RVR1960, etc.), cargar limpio en Modo Manual Exacto (0 % falsos positivos).
    if (isDirectPreloaded) {
      if (window.EBIConcordance && typeof window.EBIConcordance.ensureResources === 'function') {
        tasks.push(window.EBIConcordance.ensureResources(p.taggedId).catch(() => {}));
      }
    } else if (window.EBIConcordance && typeof window.EBIConcordance.getVerseInterlinearData === 'function') {
      tasks.push(
        window.EBIConcordance.getVerseInterlinearData(p.bookName, p.chapter, p.verse, '', p.taggedId, null, {})
          .then(res => {
            if (popState !== p) return;
            p.interData = res;
            p.hebrewGlosses = Array.isArray(res && res.hebrewGlosses) ? res.hebrewGlosses.slice() : [];
            if (typeof p.directTokenIdx === 'number' && p.directTokenIdx >= 0 && res && res.vObj && res.vObj.tokens && res.vObj.tokens[p.directTokenIdx]) {
              p.matchKind = 'direct_token';
              applyTokenSelectionToPopState(p.directTokenIdx);
            } else {
              p.matchKind = 'manual';
              p.matchedTokenIndices = [];
              p.selectedTokenIdx = -1;
              p.selectedTokenWord = '';
              p.selectedTokenGloss = '';
            }
          })
          .catch(() => {})
      );
    }

    await Promise.all(tasks);
    if (popState === p) {
      p.loading = false;
      renderPopover();
    }
  }

  function syncActiveBibleWordHighlight() {
    const panel = document.getElementById('ebiRefPanel');
    if (!panel) return;
    panel.querySelectorAll('.ebi-br-word.is-active-word, .ebi-br-tok.is-active-word').forEach(el => el.classList.remove('is-active-word'));
    if (!popState) return;
    let target = null;
    if (typeof popState.directTokenIdx === 'number' && popState.directTokenIdx >= 0) {
      target = panel.querySelector(`[data-br-v="${popState.verse}"][data-br-tokidx="${popState.directTokenIdx}"]`);
    } else if (popState.originWordIdx >= 0) {
      target = panel.querySelector(`.ebi-br-word[data-br-v="${popState.verse}"][data-br-widx="${popState.originWordIdx}"]`);
    }
    if (target) target.classList.add('is-active-word');
  }

  function closePopover() {
    popState = null;
    syncActiveBibleWordHighlight();
    const el = document.getElementById('ebiQuickStudyPopover');
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

  function setPopoverTab(tab) {
    if (!popState) return;
    popState.tab = tab;
    renderPopover();
  }

  function setPopoverTagged(newTaggedId) {
    if (!popState) return;
    popState.taggedId = newTaggedId;
    popState.directTokenIdx = -1;
    popState.interData = null;
    popState.selectedTokenIdx = -1;
    popState.matchedTokenIndices = [];
    popState.strongCode = '';
    popState.dStrongCode = '';
    popState.morphCode = '';
    loadPopoverData();
  }

  function pickPrimaryStrongForToken(tok) {
    if (!tok || typeof tok !== 'object') return '';
    if (window.EBIConcordance && typeof window.EBIConcordance.selectPrimaryStrongForToken === 'function') {
      const picked = window.EBIConcordance.selectPrimaryStrongForToken(tok);
      if (picked) return picked;
    }
    const list = Array.isArray(tok.strongs) ? tok.strongs.filter(Boolean) : [];
    if (!list.length) return (tok.dStrongs && tok.dStrongs[0]) ? tok.dStrongs[0] : '';
    const isPrefix = (c) => /^H0*(?:853|90\d\d)$/i.test(String(c || '').trim());
    return list.find(c => !isPrefix(c)) || list[0];
  }

  function applyTokenSelectionToPopState(tokIdx) {
    if (!popState) return;
    const vObj = popState.interData && popState.interData.vObj;
    const tokens = (vObj && Array.isArray(vObj.tokens)) ? vObj.tokens : [];
    const idx = Number(tokIdx);
    if (Number.isNaN(idx) || idx < 0 || !tokens[idx]) return;
    const tok = tokens[idx];
    const isRtl = Boolean((vObj && vObj.isRtl) || (popState.interData && popState.interData.bibleStore && popState.interData.bibleStore.r2l));
    popState.selectedTokenIdx = idx;
    popState.matchedTokenIndices = [idx];
    const cleanTokText = cleanWord(tok.text || tok.orig || '');
    const heGloss = (popState.hebrewGlosses && popState.hebrewGlosses[idx]) ? String(popState.hebrewGlosses[idx]).trim() : '';
    popState.selectedTokenWord = cleanTokText;
    popState.selectedTokenGloss = heGloss;
    if (isRtl) {
      popState.word = heGloss || popState.originWord || cleanTokText;
    } else if (cleanTokText) {
      popState.word = cleanTokText;
    }
    const primaryStrong = pickPrimaryStrongForToken(tok);
    const normBase = (c) => String(c || '').replace(/^([HAG])0*(\d+)[A-Za-z]?$/i, (_, pfx, num) => pfx.toUpperCase() + String(parseInt(num, 10)));
    const matchedDs = (primaryStrong && Array.isArray(tok.dStrongs) && tok.dStrongs.length)
      ? (tok.dStrongs.find(d => normBase(d) === normBase(primaryStrong)) || tok.dStrongs[0])
      : ((tok.dStrongs && tok.dStrongs[0]) ? tok.dStrongs[0] : '');
    popState.dStrongCode = matchedDs;
    popState.strongCode = primaryStrong || popState.dStrongCode || '';
    popState.morphCode = (tok.morphs && tok.morphs[0]) ? tok.morphs[0] : '';
    popState.subDict = 'ALL';
  }

  function selectPopoverToken(tokIdx) {
    if (!popState) return;
    applyTokenSelectionToPopState(tokIdx);
    renderPopover();
  }

  function selectPopoverStrong(code, tokIdx) {
    if (!popState) return;
    if (tokIdx !== undefined && tokIdx !== null) applyTokenSelectionToPopState(tokIdx);
    popState.strongCode = String(code || '').trim();
    popState.subDict = 'ALL';
    popState.tab = 'lexicon';
    renderPopover();
  }

  function selectPopoverMorph(mCode, tokIdx) {
    if (!popState) return;
    if (tokIdx !== undefined && tokIdx !== null) applyTokenSelectionToPopState(tokIdx);
    popState.morphCode = String(mCode || '').trim();
    popState.tab = 'morph';
    renderPopover();
  }

  function pickWordFromPopoverVersion(wordStr, wordIdx, totalWords, verCode) {
    if (!popState) return;
    const cw = cleanWord(wordStr);
    if (!cw) return;
    popState.word = cw;
    popState.originWord = cw;
    popState.originWordIdx = typeof wordIdx === 'number' ? wordIdx : -1;
    popState.relPos = (typeof wordIdx === 'number' && typeof totalWords === 'number' && totalWords > 1)
      ? Math.max(0, Math.min(1, wordIdx / (totalWords - 1)))
      : null;
    const verRow = verCode && Array.isArray(popState.versionsRows) ? popState.versionsRows.find(r => r.ver === verCode) : null;
    popState.verseWords = verRow ? String(verRow.text || '').trim().split(/\s+/).filter(Boolean) : null;

    // v23.14 (Modo Manual Exacto): mostrar el interlineal limpio para elegir la tarjeta original exacta
    popState.matchKind = 'manual';
    popState.matchedTokenIndices = [];
    popState.selectedTokenIdx = -1;
    popState.selectedTokenWord = '';
    popState.selectedTokenGloss = '';
    popState.dStrongCode = '';
    popState.strongCode = '';
    popState.morphCode = '';
    popState.tab = 'interlinear';
    renderPopover();
  }

  function setPopoverSubDict(sd) {
    if (!popState) return;
    popState.subDict = sd || 'ALL';
    renderPopover();
  }

  function togglePopoverCompareVer(ver) {
    const cur = getCompareVersions();
    const idx = cur.indexOf(ver);
    if (idx >= 0) {
      if (cur.length > 1) cur.splice(idx, 1);
    } else {
      cur.push(ver);
    }
    saveCompareVersions(cur);
    loadPopoverData();
  }

  function buildPopoverMeaningSnippet(forWordNote) {
    if (!popState) return '';
    const p = popState;
    const ref = `${p.bookName} ${p.chapter}:${p.verse}`;

    if ((p.tab === 'lexicon' || (p.tab === 'interlinear' && p.strongCode)) && p.strongCode) {
      if (window.EBIConcordance && typeof window.EBIConcordance.formatStrongMeaningSnippet === 'function') {
        const s = window.EBIConcordance.formatStrongMeaningSnippet(p.strongCode, '', p.subDict);
        return forWordNote ? s : `• [${ref}] ${s}`;
      }
      const prev = window.EBIConcordance && window.EBIConcordance.getHoverPreview
        ? window.EBIConcordance.getHoverPreview('strong', p.strongCode) : null;
      const core = `${p.strongCode}${prev && prev.lemma ? ' ' + prev.lemma : ''}: ${prev ? prev.snippet : ''}`;
      return forWordNote ? core : `• [${ref}] ${core}`;
    }

    if (p.tab === 'morph' && p.morphCode) {
      if (window.EBIConcordance && typeof window.EBIConcordance.formatMorphMeaningSnippet === 'function') {
        const m = window.EBIConcordance.formatMorphMeaningSnippet(p.morphCode);
        return forWordNote ? m : `• [${ref}] ${m}`;
      }
      const prev = window.EBIConcordance && window.EBIConcordance.getHoverPreview
        ? window.EBIConcordance.getHoverPreview('morph', p.morphCode) : null;
      const core = `${p.morphCode}: ${prev ? prev.summary : ''}`;
      return forWordNote ? core : `• [${ref}] ${core}`;
    }

    if (p.tab === 'interlinear' && p.interData && p.interData.vObj && p.interData.vObj.tokens) {
      const tokens = p.interData.vObj.tokens;
      const hitTok = (typeof p.selectedTokenIdx === 'number' && p.selectedTokenIdx >= 0 && tokens[p.selectedTokenIdx])
        ? tokens[p.selectedTokenIdx] : null;
      if (hitTok) {
        const parts = [];
        if (hitTok.orig) parts.push(hitTok.orig);
        if (hitTok.text) parts.push(`«${hitTok.text}»`);
        if (hitTok.strongs && hitTok.strongs.length) parts.push(hitTok.strongs.join(', '));
        if (hitTok.morphs && hitTok.morphs.length) parts.push(hitTok.morphs.join(', '));
        const core = parts.join(' · ');
        return forWordNote ? core : `• [${ref}] ${core}`;
      }
    }

    const firstRow = p.versionsRows && p.versionsRows[0];
    if (forWordNote) {
      return firstRow ? `${ref} (${firstRow.ver}): «${firstRow.text}»` : `${ref}${p.word ? ` («${p.word}»)` : ''}`;
    }
    return firstRow
      ? `• ${ref} (${firstRow.ver}): «${firstRow.text}»`
      : `• ${ref}${p.word ? ` («${p.word}»)` : ''}`;
  }

  function sendPopoverToNotes() {
    if (!popState) return;
    const snippet = buildPopoverMeaningSnippet(false);
    if (!snippet) return;
    appendLineToActiveNotes(snippet);
    toast('↳ Enviado a tu Cuaderno / Notas sin duplicar');
  }

  function sendPopoverToWordNote() {
    if (!popState) return;
    const snippet = buildPopoverMeaningSnippet(true);
    if (!snippet) return;
    if (window.EBIConcordance && typeof window.EBIConcordance.sendMeaningToWordNote === 'function') {
      const altWords = [];
      if (popState.originWord && popState.originWord !== popState.word) altWords.push(popState.originWord);
      window.EBIConcordance.sendMeaningToWordNote(snippet, popState.word || '', String(popState.verse || ''), {
        preferHintFirst: true,
        altWords
      });
    } else {
      appendLineToActiveNotes(`• ${snippet}`);
      toast('📝 Agregado a tus Notas');
    }
  }

  function clampPopoverToViewport(pop) {
    if (!pop || !popState) return;
    const pad = 10;
    const w = pop.offsetWidth || Math.min(480, window.innerWidth - pad * 2);
    const h = pop.offsetHeight || 340;
    let left, top;

    if (popState.dragPos) {
      left = popState.dragPos.left;
      top = popState.dragPos.top;
    } else {
      const refPanel = document.getElementById('ebiRefPanel');
      left = window.innerWidth - w - 20;
      if (refPanel && refPanel.style.display !== 'none') {
        const rr = refPanel.getBoundingClientRect();
        if (rr.left > w + 24) left = rr.left - w - 12;
        else left = Math.max(pad, window.innerWidth - w - 16);
      }
      top = popState.anchorRect ? (popState.anchorRect.top - 24) : 68;
    }

    const maxL = Math.max(pad, window.innerWidth - w - pad);
    const maxT = Math.max(pad, window.innerHeight - h - pad);
    left = Math.max(pad, Math.min(maxL, left));
    top = Math.max(pad, Math.min(maxT, top));

    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
  }

  function bindPopoverDrag(pop) {
    const head = pop.querySelector('.ebi-qs-head');
    if (!head) return;

    head.addEventListener('dblclick', (ev) => {
      if (ev.target.closest('button')) return;
      if (!popState) return;
      popState.dragPos = null;
      clampPopoverToViewport(pop);
    });

    head.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 || ev.target.closest('button')) return;
      ev.preventDefault();
      const rect = pop.getBoundingClientRect();
      const offX = ev.clientX - rect.left;
      const offY = ev.clientY - rect.top;
      pop.classList.add('is-dragging');

      const onMove = (mEv) => {
        if (!popState) return;
        const pad = 8;
        const w = pop.offsetWidth || rect.width;
        const h = pop.offsetHeight || rect.height;
        const nextL = Math.max(pad, Math.min(window.innerWidth - w - pad, mEv.clientX - offX));
        const nextT = Math.max(pad, Math.min(window.innerHeight - h - pad, mEv.clientY - offY));
        popState.dragPos = { left: nextL, top: nextT };
        pop.style.left = `${Math.round(nextL)}px`;
        pop.style.top = `${Math.round(nextT)}px`;
      };

      const onUp = () => {
        pop.classList.remove('is-dragging');
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    });
  }

  function renderPopover() {
    let pop = document.getElementById('ebiQuickStudyPopover');
    if (!popState) {
      if (pop && pop.parentNode) pop.parentNode.removeChild(pop);
      return;
    }
    if (!pop) {
      pop = document.createElement('div');
      pop.id = 'ebiQuickStudyPopover';
      pop.className = 'ebi-qstudy-pop';
      pop.addEventListener('click', ev => ev.stopPropagation());
      document.body.appendChild(pop);
    }

    const p = popState;
    const taggedCatalog = getTaggedCatalog();
    const eligibleTagged = taggedCatalog.filter(c => {
      const sc = String(c.scope || 'FULL').toUpperCase();
      if (p.testament === 'NT') return sc !== 'OT' && sc !== 'AT';
      return sc !== 'NT';
    });
    const isByzVer = ['RVR1960', 'RVC', 'RV1960', 'RV1909'].includes(String(p.readingVersion || '').toUpperCase());
    const preferredOrder = p.testament === 'NT'
      ? (isByzVer ? ['TAGNT_SM', 'IBY', 'INA27', 'TGNT_SM', 'RV1960_SM', 'RV1909'] : ['TAGNT_SM', 'INA27', 'IBY', 'TGNT_SM', 'RV1960_SM', 'RV1909'])
      : ['TAHOT_SM', 'WLC_SM', 'BHS_SM', 'RV1960_SM', 'RV1909'];
    eligibleTagged.sort((a, b) => {
      const ia = preferredOrder.indexOf(String(a.id).toUpperCase());
      const ib = preferredOrder.indexOf(String(b.id).toUpperCase());
      const ra = ia === -1 ? 99 : ia;
      const rb = ib === -1 ? 99 : ib;
      return ra - rb;
    });
    const allPlain = getPlainVersions();
    const selPlain = getCompareVersions();

    const popRefStr = `${p.bookName} ${p.chapter}:${p.verse}`;
    const altW = (p.originWord && p.originWord !== p.word) ? p.originWord : '';

    let bodyHtml = '';
    if (p.loading) {
      bodyHtml = `<div class="ebi-qs-loading">⏳ Consultando versiones, interlineal y léxico local…</div>`;
    } else if (p.tab === 'versions') {
      bodyHtml = `
        <div class="ebi-qs-chips">
          ${allPlain.map(v => `<button type="button" class="ebi-inl-pill ${selPlain.includes(v) ? 'active' : ''}" onclick="EBISideRailPro.togglePopoverCompareVer('${esc(v)}')">${esc(v)}</button>`).join('')}
        </div>
        <div class="ebi-qs-vlist">
          ${p.versionsRows.length ? p.versionsRows.map(r => {
            const ws = String(r.text || '').trim().split(/\s+/).filter(Boolean);
            const wsHtml = ws.map((rw, wi) => {
              const cw = cleanWord(rw);
              return `<span class="ebi-qs-vword" onclick="EBISideRailPro.pickWordFromPopoverVersion('${esc(cw)}', ${wi}, ${ws.length}, '${esc(r.ver)}')" title="Clic para investigar «${esc(cw)}» en Interlineal">${esc(rw)}</span>`;
            }).join(' ');
            return `
              <div class="ebi-qs-vrow">
                <span class="ebi-qs-vtag">${esc(r.ver)}</span>
                <span class="ebi-qs-vtxt">${wsHtml}</span>
              </div>
            `;
          }).join('') : `<div class="ebi-ref-empty">No se encontró este versículo en las versiones elegidas.</div>`}
        </div>
      `;
    } else if (p.tab === 'interlinear') {
      const vObj = p.interData && p.interData.vObj;
      const hitSet = new Set(Array.isArray(p.matchedTokenIndices) ? p.matchedTokenIndices : []);
      const isRtlEdition = Boolean((vObj && vObj.isRtl) || (p.interData && p.interData.bibleStore && p.interData.bibleStore.r2l));
      bodyHtml = `
        <div class="ebi-qs-ed-bar">
          <span class="ebi-qs-ed-lbl">Edición:</span>
          ${eligibleTagged.map(ed => `
            <button type="button" class="ebi-inl-pill ${p.taggedId === ed.id ? 'active' : ''}"
                    title="${esc(ed.name || ed.shortTitle)}"
                    onclick="EBISideRailPro.setPopoverTagged('${esc(ed.id)}')">${esc(ed.shortTitle.split(' ')[0])}</button>
          `).join('')}
          <span class="ebi-qs-ed-tip">${isRtlEdition
            ? (p.taggedId === 'TAHOT_SM' ? 'Hebreo/Arameo ← · Morfología nativa TAHOT' : 'Lectura hebrea ← (der. a izq.)')
            : (p.taggedId === 'TAGNT_SM'
                ? 'Griego politónico · Variantes NA28/TR/Byz · TBESG'
                : (p.taggedId === 'TGNT_SM' ? 'Tischendorf 8.ª ed. (Sinaítico) · Strong + RMAC' : 'Clic en cualquier tarjeta para cambiar de palabra'))}</span>
        </div>
        ${(p.selectedTokenIdx < 0 && vObj && vObj.tokens && vObj.tokens.length) ? `
          <div class="ebi-qs-unmatched-bar" style="margin:6px 0 8px;padding:7px 10px;border-radius:8px;font-size:0.78rem;line-height:1.4;background:rgba(59,130,246,0.13);border:1px solid rgba(59,130,246,0.38);color:#93c5fd;">
            🎯 ${p.word ? `Referencia: <strong>«${esc(p.word)}»</strong> — ` : ''}<strong>Modo Interlineal Exacto:</strong> haz clic directamente en la tarjeta original para abrir su Strong, Multiléxico y Morfología.
          </div>
        ` : ''}
        ${vObj && vObj.tokens && vObj.tokens.length ? `
          <div class="ebi-qs-inter-grid ${isRtlEdition ? 'is-rtl' : ''}" ${isRtlEdition ? 'dir="rtl"' : ''}>
            ${vObj.tokens.map((tok, idx) => {
              const isSelected = p.selectedTokenIdx === idx;
              const isMatch = isSelected || hitSet.has(idx);
              const firstStrong = pickPrimaryStrongForToken(tok);
              const strongMeta = (firstStrong && window.EBIConcordance && typeof window.EBIConcordance.getStrongMeta === 'function')
                ? window.EBIConcordance.getStrongMeta(firstStrong)
                : null;
              const tokTranslit = (tok.tr || (strongMeta && strongMeta.translit) || '').trim();
              const heGloss = isRtlEdition && p.hebrewGlosses && p.hebrewGlosses[idx] ? String(p.hebrewGlosses[idx]).trim() : '';
              const hasKq = Boolean(tok.kq && tok.kq.k);
              const hasVar = Boolean(!isRtlEdition && (tok.ed || tok.mv || tok.vn));
              let varBadge = '', varCls = '', varTip = '';
              if (hasVar) {
                const ed = String(tok.ed || '');
                if (/^K(\([oO]\))?$/.test(ed) || ed === 'k' || ed === 'KO' || ed === 'ko') {
                  varBadge = 'TR'; varCls = 'is-k'; varTip = `Solo Texto Tradicional (${tok.src || ed})`;
                } else if (/^[Nn][Oo]?$/.test(ed) || /^N\([oO]\)$/.test(ed)) {
                  varBadge = 'NA'; varCls = 'is-n'; varTip = `Solo Texto Crítico (${tok.src || ed})`;
                } else if (/^[Oo]$/.test(ed)) {
                  varBadge = 'O'; varCls = 'is-o'; varTip = `Otras ediciones (${tok.src || ed})`;
                } else {
                  varBadge = 'Var'; varCls = 'is-v'; varTip = tok.mv ? `Variante: ${tok.mv}` : `Variante textual (${ed || tok.src || 'MSS'})`;
                }
                if (tok.vn) varTip += ` · ${tok.vn}`;
              }
              const kqTip = hasKq ? ` · Ketiv/Qere (escrito en L: ${tok.kq.k})` : '';
              const segTip = tok.seg ? ` · Morfemas: ${tok.seg}` : '';
              const cardTitle = isRtlEdition
                ? `Clic para seleccionar${heGloss ? ` «${heGloss}»` : ''}${tokTranslit ? ` (${tokTranslit})` : ''}${segTip}${kqTip}`
                : `Clic para seleccionar «${tok.text || tok.orig || ''}»${tokTranslit ? ` (${tokTranslit})` : ''}${varTip ? ` · ${varTip}` : ''}`;
              const strongBtns = (tok.strongs && tok.strongs.length)
                ? tok.strongs.map((c) => {
                    const normBase = String(c || '').replace(/^([HAG])0*(\d+)[A-Za-z]?$/i, (_, pfx, num) => pfx.toUpperCase() + String(parseInt(num, 10)));
                    const matchedDs = (tok.dStrongs && tok.dStrongs.length)
                      ? tok.dStrongs.find(d => String(d || '').replace(/^([HAG])0*(\d+)[A-Za-z]?$/i, (_, pfx, num) => pfx.toUpperCase() + String(parseInt(num, 10))) === normBase)
                      : '';
                    const dsLabel = matchedDs || c;
                    return `<button type="button" class="ebi-str-tag ${isSelected && p.strongCode === c ? 'active' : ''}" data-str-code="${esc(c)}" title="Strong ${esc(dsLabel)}" onclick="event.stopPropagation(); EBISideRailPro.selectPopoverStrong('${esc(c)}', ${idx})">${esc(c)}</button>`;
                  }).join('')
                : (tok.dStrongs && tok.dStrongs.length
                    ? `<button type="button" class="ebi-str-tag is-ext ${isSelected && p.strongCode === tok.dStrongs[0] ? 'active' : ''}" data-str-code="${esc(tok.dStrongs[0])}" title="Strong extendido ${String(tok.dStrongs[0]).startsWith('G') ? 'TBESG' : 'TBESH'} (${esc(tok.dStrongs.join(' + '))})" onclick="event.stopPropagation(); EBISideRailPro.selectPopoverStrong('${esc(tok.dStrongs[0])}', ${idx})">${esc(tok.dStrongs[0])}</button>`
                    : '');
              return `
                <div class="ebi-qs-word-card ${isRtlEdition ? 'is-hebrew' : ''} ${hasKq ? 'has-kq' : ''} ${hasVar ? 'has-var ' + varCls : ''} ${isMatch ? 'is-hit' : ''} ${isSelected ? 'is-selected' : ''}"
                     onclick="EBISideRailPro.selectPopoverToken(${idx})"
                     title="${esc(cardTitle)}">
                  ${hasKq ? `<span class="ebi-kq-corner ${tok.kq.t === 'K' ? 'is-major' : ''}" dir="ltr" title="Ketiv (escrito en L): ${esc(tok.kq.k)}">K/Q</span>` : ''}
                  ${hasVar ? `<span class="ebi-var-corner ${varCls}" title="${esc(varTip)}">${esc(varBadge)}</span>` : ''}
                  ${isRtlEdition
                    ? `<div class="ebi-qs-orig ebi-heb-word" dir="rtl" lang="he">${esc(tok.text || tok.orig || '—')}</div>
                       ${heGloss ? `<div class="ebi-qs-es-gloss" dir="ltr">${esc(heGloss)}</div>` : ''}
                       ${tokTranslit ? `<div class="ebi-qs-translit" dir="ltr">${esc(tokTranslit)}</div>` : ''}`
                    : `${tok.orig ? `<div class="ebi-qs-orig ${!tok.text ? 'ebi-grk-only' : ''}" lang="el">${esc(tok.orig)}</div>` : ''}
                       ${tok.text ? `<div class="ebi-qs-gloss">${esc(tok.text)}</div>` : ''}
                       ${tokTranslit ? `<div class="ebi-qs-translit">${esc(tokTranslit)}</div>` : ''}`
                  }
                  <div class="ebi-qs-codes" dir="ltr">
                    ${strongBtns}
                    ${(tok.morphs || []).map(m => `<button type="button" class="ebi-morph-tag ${isSelected && p.morphCode === m ? 'active' : ''}" data-morph-code="${esc(m)}" onclick="event.stopPropagation(); EBISideRailPro.selectPopoverMorph('${esc(m)}', ${idx})">${esc(m)}</button>`).join('')}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        ` : `<div class="ebi-ref-empty">Este versículo no tiene tokens en la edición seleccionada. Prueba otra edición arriba.</div>`}
      `;
    } else if (p.tab === 'lexicon') {
      const selTokLex = (p.interData && p.interData.vObj && Array.isArray(p.interData.vObj.tokens) && p.selectedTokenIdx >= 0)
        ? p.interData.vObj.tokens[p.selectedTokenIdx]
        : null;
      const activeDStrongs = (selTokLex && selTokLex.dStrongs && selTokLex.dStrongs.length)
        ? selTokLex.dStrongs
        : (p.dStrongCode ? [p.dStrongCode] : []);
      if (p.strongCode && window.EBIConcordance && typeof window.EBIConcordance.renderStrongCardHtml === 'function') {
        bodyHtml = window.EBIConcordance.renderStrongCardHtml(p.strongCode, {
          compact: true,
          subDict: p.subDict,
          bibleId: p.taggedId,
          dStrong: activeDStrongs,
          tokenObj: selTokLex,
          wordHint: p.word || '',
          verseHint: String(p.verse || ''),
          altWord: altW,
          preferHintFirst: true,
          refHint: popRefStr,
          onSubDictChange: (sd) => `EBISideRailPro.setPopoverSubDict('${esc(sd)}')`
        });
      } else {
        bodyHtml = `<div class="ebi-ref-empty">Haz clic en cualquier código <strong>Strong</strong> en la pestaña <em>Interlineal</em> para leer su Multiléxico completo.</div>`;
      }
    } else if (p.tab === 'morph') {
      const selTokMorph = (p.interData && p.interData.vObj && Array.isArray(p.interData.vObj.tokens) && p.selectedTokenIdx >= 0)
        ? p.interData.vObj.tokens[p.selectedTokenIdx]
        : null;
      if (p.morphCode && window.EBIConcordance && typeof window.EBIConcordance.renderMorphCardHtml === 'function') {
        bodyHtml = window.EBIConcordance.renderMorphCardHtml(p.morphCode, {
          tokenObj: selTokMorph,
          wordHint: p.word || '',
          verseHint: String(p.verse || ''),
          altWord: altW,
          preferHintFirst: true,
          refHint: popRefStr
        });
      } else {
        bodyHtml = `<div class="ebi-ref-empty">Haz clic en cualquier etiqueta morfológica en la pestaña <em>Interlineal</em> para decodificarla con CAMR_AF.</div>`;
      }
    }

    const resolvedTarget = (window.EBIConcordance && typeof window.EBIConcordance.resolveWordNoteTargetForHint === 'function')
      ? window.EBIConcordance.resolveWordNoteTargetForHint(p.word || '', String(p.verse || ''), {
          preferHintFirst: true,
          altWords: altW ? [altW] : []
        })
      : { target: null, matchedByHint: false };
    const wordTarget = resolvedTarget && resolvedTarget.target;
    let noteBtnLbl = '📝 A nota de palabra';
    let noteBtnTip = 'Agregar significado o glosa a la nota de esta palabra en la Mesa';
    if (wordTarget && wordTarget.word) {
      const vTag = wordTarget.verse ? ` (v.${esc(wordTarget.verse)})` : '';
      if (resolvedTarget.matchedByHint) {
        noteBtnLbl = `📝 A nota de «${esc(wordTarget.word)}»${vTag}`;
        noteBtnTip = `Agregar directamente a la nota de «${wordTarget.word}» en v.${wordTarget.verse} dentro de tu taller activo`;
      } else {
        noteBtnLbl = `📝 A nota selec. «${esc(wordTarget.word)}»${vTag}`;
        noteBtnTip = `El v.${p.verse} no está cargado en tu Mesa actual; se agregará a la palabra seleccionada «${wordTarget.word}» (v.${wordTarget.verse}) o usa «↳ Al Cuaderno»`;
      }
    }

    const popHeRef = (p.interData && p.interData.vObj && p.interData.vObj.heRef) ? p.interData.vObj.heRef : '';
    const isRtlPop = Boolean((p.interData && p.interData.vObj && p.interData.vObj.isRtl) || (p.interData && p.interData.bibleStore && p.interData.bibleStore.r2l));
    let headerWordHtml = '';
    if (isRtlPop) {
      const esOrigin = p.originWord || '';
      const heWord = p.selectedTokenWord || '';
      const heGloss = p.selectedTokenGloss || '';
      if (esOrigin) {
        headerWordHtml += `<span class="ebi-qs-wbadge ebi-qs-es-origin" title="Palabra en español seleccionada en la Biblia (${esc(p.readingVersion || '')})">«${esc(esOrigin)}»</span>`;
      }
      if (heWord) {
        const glossPart = (heGloss && heGloss.toLowerCase() !== esOrigin.toLowerCase()) ? ` <span class="ebi-qs-he-gloss-sep">·</span> <span dir="ltr">${esc(heGloss)}</span>` : '';
        headerWordHtml += `<span class="ebi-qs-wbadge ebi-qs-he-pair" title="Palabra hebrea seleccionada en el interlineal"><span dir="rtl" lang="he">${esc(heWord)}</span>${glossPart}</span>`;
      }
    } else if (p.word) {
      headerWordHtml = `<span class="ebi-qs-wbadge">«${esc(p.word)}»</span>`;
    }
    pop.innerHTML = `
      <div class="ebi-qs-head" title="Arrastra desde aquí para mover esta ventana · Doble clic para centrar">
        <div class="ebi-qs-title">
          <span class="ebi-qs-grip" aria-hidden="true">⋮⋮</span>
          <span class="ebi-qs-ref">${esc(p.bookName)} ${p.chapter}:${p.verse}</span>
          ${popHeRef ? `<span class="ebi-heref-badge on-dark" title="Versificación del Texto Masorético hebreo (difiere de la numeración española)">Heb. ${esc(popHeRef)}</span>` : ''}
          ${headerWordHtml}
        </div>
        <button type="button" class="ebi-qs-close" onclick="EBISideRailPro.closePopover()" aria-label="Cerrar">✕</button>
      </div>
      <div class="ebi-qs-tabs">
        <button type="button" class="ebi-qs-tab ${p.tab === 'versions' ? 'active' : ''}" onclick="EBISideRailPro.setPopoverTab('versions')">📚 Versiones</button>
        <button type="button" class="ebi-qs-tab ${p.tab === 'interlinear' ? 'active' : ''}" onclick="EBISideRailPro.setPopoverTab('interlinear')">🏛️ Interlineal</button>
        <button type="button" class="ebi-qs-tab ${p.tab === 'lexicon' ? 'active' : ''}" onclick="EBISideRailPro.setPopoverTab('lexicon')">📖 Léxico${p.strongCode ? ` · ${esc(p.strongCode)}` : ''}</button>
        <button type="button" class="ebi-qs-tab ${p.tab === 'morph' ? 'active' : ''}" onclick="EBISideRailPro.setPopoverTab('morph')">🏷️ Morf.${p.morphCode ? ` · ${esc(p.morphCode)}` : ''}</button>
      </div>
      <div class="ebi-qs-body">${bodyHtml}</div>
      <div class="ebi-qs-foot">
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <button type="button" class="ebi-qs-foot-btn" onclick="EBISideRailPro.sendPopoverToWordNote()" title="${esc(noteBtnTip)}">${noteBtnLbl}</button>
          <button type="button" class="ebi-qs-foot-btn primary" onclick="EBISideRailPro.sendPopoverToNotes()" title="Agregar al Cuaderno / Notas activas sin duplicar">↳ Al Cuaderno</button>
        </div>
        ${p.strongCode ? `<button type="button" class="ebi-qs-foot-btn" onclick="EBISideRailPro.closePopover(); EBIConcordance.openStrongCode('${esc(p.strongCode)}')">↗ Strong completo</button>` : ''}
      </div>
    `;

    const popW = Math.min(480, window.innerWidth - 20);
    pop.style.width = `${popW}px`;
    bindPopoverDrag(pop);
    clampPopoverToViewport(pop);
    requestAnimationFrame(() => {
      clampPopoverToViewport(pop);
      if (popState && popState.tab === 'interlinear' && popState.selectedTokenIdx >= 0) {
        const bodyEl = pop.querySelector('.ebi-qs-body');
        const selCard = bodyEl ? bodyEl.querySelector('.ebi-qs-word-card.is-selected') : null;
        if (bodyEl && selCard) {
          const bodyRect = bodyEl.getBoundingClientRect();
          const cardRect = selCard.getBoundingClientRect();
          const relTop = (cardRect.top - bodyRect.top) + bodyEl.scrollTop;
          const targetScroll = Math.max(0, relTop - (bodyEl.clientHeight / 2) + (cardRect.height / 2));
          bodyEl.scrollTop = targetScroll;
        }
      }
    });
  }

  // ==========================================================================
  // 5. PESTAÑA 2: NOTAS & CUADERNO SINCRONIZADO EN VIVO
  // ==========================================================================
  function getActiveStudioNotebookBridge() {
    const activeTabId = (window.EBIBiblearcDesk && typeof window.EBIBiblearcDesk.getActiveTabId === 'function')
      ? window.EBIBiblearcDesk.getActiveTabId()
      : 'mesa-morfologia';

    if (activeTabId === 'mesa-morfologia' && window.MorphologyStudio && window.MorphologyStudio.getState) {
      const ms = window.MorphologyStudio.getState();
      return {
        label: '1. Morfología · Síntesis Gramatical',
        ref: ms.passageRef || '',
        value: ms.summaryNote || '',
        subOptions: null,
        save: (v) => { window.MorphologyStudio.setSummaryNote(v); window.MorphologyStudio.render(); }
      };
    }
    if (activeTabId === 'mesa-markup' && window.MarkupStudio && window.MarkupStudio.getState) {
      const mk = window.MarkupStudio.getState();
      const lensNames = ['attention', 'questions', 'topics', 'commands', 'context', 'transitions', 'theology'];
      const lensLabels = {
        attention: '1. Atención', questions: '2. Preguntas', topics: '3. Temas',
        commands: '4. Mandatos+', context: '5. Contexto', transitions: '6. Transiciones', theology: '7. Teología'
      };
      const curIdx = (mk.currentStep >= 1 && mk.currentStep <= 7) ? mk.currentStep - 1 : 0;
      const lid = (st.liveSubField && lensLabels[st.liveSubField]) ? st.liveSubField : lensNames[curIdx];
      return {
        label: `2. Markup · Cuaderno ${lensLabels[lid]}`,
        ref: mk.passageRef || '',
        value: (mk.lensNotes && mk.lensNotes[lid]) || '',
        subOptions: lensNames.map(k => ({ id: k, label: lensLabels[k] })),
        activeSub: lid,
        save: (v) => { window.MarkupStudio.setLensNote(lid, v); window.MarkupStudio.render(); }
      };
    }
    if (activeTabId === 'mesa-herramientas' && window.PhrasingStudio && window.PhrasingStudio.getState) {
      const ph = window.PhrasingStudio.getState();
      const opts = [
        { id: 'mainIdea', label: '🎯 Idea Central' },
        { id: 'head',     label: '🧠 Cabeza' },
        { id: 'heart',    label: '❤️ Corazón' },
        { id: 'hands',    label: '🤲 Manos' }
      ];
      const sub = opts.some(o => o.id === st.liveSubField) ? st.liveSubField : 'mainIdea';
      return {
        label: '3. Fraseo DIALS · Saborear',
        ref: ph.passageRef || '',
        value: (ph.savor && ph.savor[sub]) || '',
        subOptions: opts,
        activeSub: sub,
        save: (v) => { window.PhrasingStudio.setSavorField(sub, v); window.PhrasingStudio.render(); }
      };
    }
    if (activeTabId === 'mesa-arcing' && window.ArcingStudio && window.ArcingStudio.getState) {
      const ar = window.ArcingStudio.getState();
      const opts = [
        { id: 'mainSummary', label: '🎯 Punto Principal' },
        { id: 'application', label: '🤲 Aplicación' }
      ];
      const sub = opts.some(o => o.id === st.liveSubField) ? st.liveSubField : 'mainSummary';
      return {
        label: '4. Arcing · Resumen',
        ref: ar.passageRef || '',
        value: ar[sub] || '',
        subOptions: opts,
        activeSub: sub,
        save: (v) => { window.ArcingStudio.setSummaryField(sub, v); window.ArcingStudio.render(); }
      };
    }
    if (activeTabId === 'mesa-diagramming' && window.DiagrammingStudio && window.DiagrammingStudio.getState) {
      const dg = window.DiagrammingStudio.getState();
      return {
        label: '5. Diagramming · Síntesis',
        ref: dg.passageRef || '',
        value: dg.summaryNote || '',
        subOptions: null,
        save: (v) => { window.DiagrammingStudio.setSummaryNote(v); window.DiagrammingStudio.render(); }
      };
    }
    return null;
  }

  function appendLineToActiveNotes(line) {
    if (!line) return;
    if (st.activeNoteTabId === '__live__' || st.activeNoteTabId === '__all__') {
      const bridge = getActiveStudioNotebookBridge();
      if (bridge) {
        const cur = String(bridge.value || '');
        if (!cur.includes(line)) {
          bridge.save(cur.trim() ? `${cur.trim()}\n${line}` : line);
        }
        if (st.openTab === 'notas') renderPanelContent();
        return;
      }
    }
    let note = st.freeNotes.find(n => n.id === st.activeNoteTabId) || st.freeNotes[0];
    if (!note) {
      note = { id: uid('nt_'), title: 'Notas del Estudio', body: '' };
      st.freeNotes.push(note);
    }
    const cur = String(note.body || '');
    if (!cur.includes(line)) {
      note.body = cur.trim() ? `${cur.trim()}\n${line}` : line;
      saveState();
    }
    if (st.openTab === 'notas') renderPanelContent();
  }

  const NOTE_LINK_MODULES = [
    { id: 'general',          label: '🔗 General' },
    { id: 'mesa-morfologia',  label: '1. Morfología' },
    { id: 'mesa-markup',      label: '2. Markup' },
    { id: 'mesa-herramientas',label: '3. Fraseo DIALS' },
    { id: 'mesa-arcing',      label: '4. Arcing' },
    { id: 'mesa-diagramming', label: '5. Diagramming' }
  ];

  // Recolector maestro en vivo de TODAS las notas tomadas en los 5 módulos y pasos
  function collectAllStudyNotesBlocks(filterModKey) {
    const blocks = [];
    const want = (k) => !filterModKey || filterModKey === 'all' || filterModKey === k;

    // 1. MORFOLOGÍA (9 Colores)
    if (want('morf') && window.MorphologyStudio && typeof window.MorphologyStudio.getState === 'function') {
      const ms = window.MorphologyStudio.getState() || {};
      const items = [];
      if (ms.summaryNote && ms.summaryNote.trim()) {
        items.push({ sub: 'Cuaderno de Síntesis Gramatical', text: ms.summaryNote.trim() });
      }
      const manLines = (ms.manualNotes || [])
        .filter(m => (m.word && m.word.trim()) || (m.note && m.note.trim()))
        .map(m => `• [v.${m.verse || '?'}]${m.word ? ` «${m.word.trim()}»` : ''}${m.note ? ': ' + m.note.trim() : ''}`);
      if (manLines.length) items.push({ sub: 'Apuntes Manuales', text: manLines.join('\n') });
      const arrLines = (ms.arrows || [])
        .filter(a => a.note && a.note.trim())
        .map(a => `• v.${a.fromVerse} «${a.fromWord}» ${a.bidir ? '⟷' : '⟶'} v.${a.toVerse} «${a.toWord}»: ${a.note.trim()}`);
      if (arrLines.length) items.push({ sub: 'Conexiones y Flechas', text: arrLines.join('\n') });
      const wnLines = Object.entries(ms.wordNotes || {})
        .filter(([, v]) => v && String(v).trim())
        .map(([k, v]) => {
          const [vi, wi] = k.split(':').map(Number);
          const vo = (ms.verses || [])[vi];
          const rw = vo ? (String(vo.text || '').trim().split(/\s+/)[wi] || '') : '';
          return `• [v.${vo ? vo.verse : '?'}] «${cleanWord(rw)}»: ${String(v).trim()}`;
        });
      if (wnLines.length) items.push({ sub: 'Notas por Palabra', text: wnLines.join('\n') });

      items.forEach((it, idx) => {
        blocks.push({
          id: `all_morf_${idx}`,
          modKey: 'morf',
          tabId: 'mesa-morfologia',
          subField: '',
          modLabel: '1. Morfología',
          accent: '#ec4899',
          title: it.sub,
          ref: ms.passageRef || '',
          body: it.text
        });
      });
    }

    // 2. MARKUP (7 Lentes)
    if (want('markup') && window.MarkupStudio && typeof window.MarkupStudio.getState === 'function') {
      const mk = window.MarkupStudio.getState() || {};
      const lensOrder = [
        { id: 'attention',   label: 'Lente 1 · Atención' },
        { id: 'questions',   label: 'Lente 2 · Preguntas' },
        { id: 'topics',      label: 'Lente 3 · Temas' },
        { id: 'commands',    label: 'Lente 4 · Mandatos+' },
        { id: 'context',     label: 'Lente 5 · Contexto' },
        { id: 'transitions', label: 'Lente 6 · Transiciones' },
        { id: 'theology',    label: 'Lente 7 · Teología' }
      ];
      if (mk.coreIssue && mk.coreIssue.trim()) {
        blocks.push({
          id: 'all_mk_core',
          modKey: 'markup',
          tabId: 'mesa-markup',
          subField: 'topics',
          modLabel: '2. Markup',
          accent: '#0284c7',
          title: 'Asunto Central (Core Issue)',
          ref: mk.passageRef || '',
          body: mk.coreIssue.trim()
        });
      }
      const ctxParts = [];
      if (mk.contextBefore && mk.contextBefore.trim()) ctxParts.push(`⬅ Precedente: ${mk.contextBefore.trim()}`);
      if (mk.contextAfter && mk.contextAfter.trim()) ctxParts.push(`➡ Posterior: ${mk.contextAfter.trim()}`);
      if (ctxParts.length) {
        blocks.push({
          id: 'all_mk_ctx',
          modKey: 'markup',
          tabId: 'mesa-markup',
          subField: 'context',
          modLabel: '2. Markup',
          accent: '#0284c7',
          title: 'Resúmenes de Contexto',
          ref: mk.passageRef || '',
          body: ctxParts.join('\n')
        });
      }
      lensOrder.forEach(l => {
        const txt = mk.lensNotes && mk.lensNotes[l.id] ? String(mk.lensNotes[l.id]).trim() : '';
        if (txt) {
          blocks.push({
            id: `all_mk_${l.id}`,
            modKey: 'markup',
            tabId: 'mesa-markup',
            subField: l.id,
            modLabel: '2. Markup',
            accent: '#0284c7',
            title: `Cuaderno · ${l.label}`,
            ref: mk.passageRef || '',
            body: txt
          });
        }
      });
      const fdNotes = (mk.findings || [])
        .filter(f => f.note && f.note.trim())
        .map(f => `• [v.${f.verse || '?'}] «${f.text || ''}»${f.pairText ? ` ↔ «${f.pairText}»` : ''}: ${f.note.trim()}`);
      if (fdNotes.length) {
        blocks.push({
          id: 'all_mk_findings',
          modKey: 'markup',
          tabId: 'mesa-markup',
          subField: 'attention',
          modLabel: '2. Markup',
          accent: '#0284c7',
          title: 'Notas en Hallazgos (Registro Vivo)',
          ref: mk.passageRef || '',
          body: fdNotes.join('\n')
        });
      }
      const qNotes = (mk.questions || [])
        .filter(q => q.text && q.text.trim())
        .map(q => `• [v.${q.verse || '?'}] ${q.text.trim()}${q.answer && q.answer.trim() ? ' → ' + q.answer.trim() : ''}`);
      if (qNotes.length) {
        blocks.push({
          id: 'all_mk_questions',
          modKey: 'markup',
          tabId: 'mesa-markup',
          subField: 'questions',
          modLabel: '2. Markup',
          accent: '#0284c7',
          title: 'Preguntas y Respuestas (Lente 2)',
          ref: mk.passageRef || '',
          body: qNotes.join('\n')
        });
      }
      const mkArrLines = (mk.arrows || [])
        .filter(a => a.note && a.note.trim())
        .map(a => `• v.${a.fromVerse} «${a.fromWord}» ${a.bidir ? '⟷' : '⟶'} v.${a.toVerse} «${a.toWord}»: ${a.note.trim()}`);
      if (mkArrLines.length) {
        blocks.push({
          id: 'all_mk_arrows',
          modKey: 'markup',
          tabId: 'mesa-markup',
          subField: 'attention',
          modLabel: '2. Markup',
          accent: '#0284c7',
          title: 'Conexiones y Flechas (Markup)',
          ref: mk.passageRef || '',
          body: mkArrLines.join('\n')
        });
      }
    }

    // 3. FRASEO DIALS
    if (want('fraseo') && window.PhrasingStudio && typeof window.PhrasingStudio.getState === 'function') {
      const ph = window.PhrasingStudio.getState() || {};
      const sav = ph.savor || {};
      const phFields = [
        { k: 'mainIdea', label: 'Idea Exegética Central' },
        { k: 'head',     label: 'Saborear · Cabeza (Mente)' },
        { k: 'heart',    label: 'Saborear · Corazón (Afectos)' },
        { k: 'hands',    label: 'Saborear · Manos (Voluntad)' }
      ];
      phFields.forEach(pf => {
        if (sav[pf.k] && String(sav[pf.k]).trim()) {
          blocks.push({
            id: `all_ph_${pf.k}`,
            modKey: 'fraseo',
            tabId: 'mesa-herramientas',
            subField: pf.k,
            modLabel: '3. Fraseo DIALS',
            accent: '#d97706',
            title: pf.label,
            ref: ph.passageRef || '',
            body: String(sav[pf.k]).trim()
          });
        }
      });
      const phWordNotes = [];
      (ph.lines || []).forEach(ln => {
        const words = String(ln.text || '').trim().split(/\s+/);
        Object.entries(ln.wordMarks || {}).forEach(([wi, meta]) => {
          if (meta && meta.note && String(meta.note).trim()) {
            phWordNotes.push(`• [v.${ln.verse || '?'}] «${cleanWord(words[Number(wi)] || '')}»: ${String(meta.note).trim()}`);
          }
        });
      });
      if (phWordNotes.length) {
        blocks.push({
          id: 'all_ph_wnotes',
          modKey: 'fraseo',
          tabId: 'mesa-herramientas',
          subField: 'head',
          modLabel: '3. Fraseo DIALS',
          accent: '#d97706',
          title: 'Notas por Palabra (DIALS)',
          ref: ph.passageRef || '',
          body: phWordNotes.join('\n')
        });
      }
    }

    // 4. ARQUEO / ARCING
    if (want('arcing') && window.ArcingStudio && typeof window.ArcingStudio.getState === 'function') {
      const ar = window.ArcingStudio.getState() || {};
      if (ar.mainSummary && ar.mainSummary.trim()) {
        blocks.push({
          id: 'all_ar_main',
          modKey: 'arcing',
          tabId: 'mesa-arcing',
          subField: 'mainSummary',
          modLabel: '4. Arcing',
          accent: '#16a34a',
          title: 'Punto Principal (Arcing)',
          ref: ar.passageRef || '',
          body: ar.mainSummary.trim()
        });
      }
      if (ar.application && ar.application.trim()) {
        blocks.push({
          id: 'all_ar_app',
          modKey: 'arcing',
          tabId: 'mesa-arcing',
          subField: 'application',
          modLabel: '4. Arcing',
          accent: '#16a34a',
          title: 'Aplicación (Arcing)',
          ref: ar.passageRef || '',
          body: ar.application.trim()
        });
      }
      const arcNotes = (ar.arcs || [])
        .filter(a => a.note && a.note.trim())
        .map(a => {
          const aL = (ar.propositions && ar.propositions[a.startIdx]?.label) || (a.startIdx + 1);
          const bL = (ar.propositions && ar.propositions[a.endIdx]?.label) || (a.endIdx + 1);
          return `• [${aL}–${bL} · ${a.relId || 'Arco'}]: ${a.note.trim()}`;
        });
      if (arcNotes.length) {
        blocks.push({
          id: 'all_ar_notes',
          modKey: 'arcing',
          tabId: 'mesa-arcing',
          subField: 'mainSummary',
          modLabel: '4. Arcing',
          accent: '#16a34a',
          title: 'Notas en Arcos Lógicos',
          ref: ar.passageRef || '',
          body: arcNotes.join('\n')
        });
      }
    }

    // 5. DIAGRAMMING
    if (want('diagram') && window.DiagrammingStudio && typeof window.DiagrammingStudio.getState === 'function') {
      const dg = window.DiagrammingStudio.getState() || {};
      if (dg.summaryNote && dg.summaryNote.trim()) {
        blocks.push({
          id: 'all_dg_sum',
          modKey: 'diagram',
          tabId: 'mesa-diagramming',
          subField: '',
          modLabel: '5. Diagramming',
          accent: '#7c3aed',
          title: 'Síntesis Sintáctica (Diagramming)',
          ref: dg.passageRef || '',
          body: dg.summaryNote.trim()
        });
      }
      const nNotes = (dg.nodes || [])
        .filter(n => n.note && n.note.trim())
        .map(n => {
          const ws = (n.slots || []).map(s => String(s || '').trim()).filter(Boolean).join(' / ');
          return `• [${n.type || 'Pieza'}${ws ? ` · «${ws}»` : ''}]: ${n.note.trim()}`;
        });
      if (nNotes.length) {
        blocks.push({
          id: 'all_dg_nodes',
          modKey: 'diagram',
          tabId: 'mesa-diagramming',
          subField: '',
          modLabel: '5. Diagramming',
          accent: '#7c3aed',
          title: 'Notas en Piezas del Diagrama',
          ref: dg.passageRef || '',
          body: nNotes.join('\n')
        });
      }
    }

    // 6. NOTAS POR VERSÍCULO (COMPARTIDAS EN TODA LA MESA)
    if (want('verses') && window.EBIVerseNotes && typeof window.EBIVerseNotes.getAllNotes === 'function') {
      const vNotes = window.EBIVerseNotes.getAllNotes();
      if (vNotes.length) {
        blocks.push({
          id: 'all_shared_verses',
          modKey: 'verses',
          tabId: 'mesa-markup',
          subField: '',
          modLabel: '📖 Versículos',
          accent: '#d97706',
          title: `Anotaciones por Versículo (${vNotes.length})`,
          ref: '',
          body: vNotes.map(vn => `• [${vn.ref}] ${vn.note}`).join('\n')
        });
      }
    }

    return blocks;
  }

  function formatBlocksAsMarkdown(blocks) {
    if (!blocks || !blocks.length) return '';
    return blocks.map(b => `## ${b.modLabel} — ${b.title}\n${b.body}`).join('\n\n');
  }

  function mergeTextWithoutDuplicates(existingText, newBlocks) {
    let cur = String(existingText || '').trim();
    let addedCount = 0;
    (newBlocks || []).forEach(b => {
      const header = `## ${b.modLabel} — ${b.title}`;
      const lines = String(b.body || '').split('\n').map(l => l.trim()).filter(Boolean);
      const freshLines = lines.filter(ln => !cur.includes(ln));
      if (!freshLines.length) return;
      const chunk = cur.includes(header) ? freshLines.join('\n') : `${header}\n${freshLines.join('\n')}`;
      cur = cur ? `${cur}\n\n${chunk}` : chunk;
      addedCount += freshLines.length;
    });
    return { text: cur, addedCount };
  }

  function renderAllNotesConsolidatedHtml() {
    const allBlocks = collectAllStudyNotesBlocks('all');
    const visBlocks = st.allNotesFilter === 'all'
      ? allBlocks
      : allBlocks.filter(b => b.modKey === st.allNotesFilter);

    const counts = { all: allBlocks.length, verses: 0, morf: 0, markup: 0, fraseo: 0, arcing: 0, diagram: 0 };
    allBlocks.forEach(b => { if (counts[b.modKey] !== undefined) counts[b.modKey]++; });

    const filters = [
      { id: 'all',     label: `Todos (${counts.all})` },
      { id: 'verses',  label: `📖 Versos (${counts.verses})` },
      { id: 'morf',    label: `1. Morf (${counts.morf})` },
      { id: 'markup',  label: `2. Mark (${counts.markup})` },
      { id: 'fraseo',  label: `3. DIALS (${counts.fraseo})` },
      { id: 'arcing',  label: `4. Arc (${counts.arcing})` },
      { id: 'diagram', label: `5. Diag (${counts.diagram})` }
    ];

    return `
      <div class="ebi-notes-box ebi-allnotes-box" style="--ebi-ref-notes-fs:${st.notesFontSize}px;">
        <div class="ebi-allnotes-top">
          <div class="ebi-notes-subpills">
            ${filters.map(f => `<button type="button" class="ebi-inl-pill ${st.allNotesFilter === f.id ? 'active' : ''}" onclick="EBISideRailPro.setAllNotesFilter('${f.id}')">${esc(f.label)}</button>`).join('')}
          </div>
          <div class="ebi-notes-fmt-bar" style="margin-bottom:0;">
            <button type="button" class="ebi-br-mini" onclick="EBISideRailPro.copyAllConsolidatedNotes()" title="Copiar todas las notas visibles">📋 Copiar</button>
            <button type="button" class="ebi-br-mini" onclick="EBISideRailPro.downloadAllConsolidatedNotes()" title="Descargar consolidado como Markdown (.md)">⬇ .md</button>
            <button type="button" class="ebi-br-mini" onclick="EBISideRailPro.createSheetFromAllNotes()" title="Crear una nueva hoja libre editable con todas estas notas">➕ A hoja nueva</button>
            <button type="button" class="ebi-br-mini" onclick="EBISideRailPro.sendAllConsolidatedToCompendium()" title="Enviar las notas consolidadas a 6. Compendio (Notas Generales)">↳ Compendio</button>
          </div>
        </div>
        <div class="ebi-allnotes-list">
          ${visBlocks.length ? visBlocks.map(b => `
            <article class="ebi-an-card" style="border-left-color:${b.accent};">
              <div class="ebi-an-card-head">
                <div class="ebi-an-titles">
                  <span class="ebi-an-mod" style="color:${b.accent};">${esc(b.modLabel)}</span>
                  <strong class="ebi-an-sub">${esc(b.title)}</strong>
                </div>
                <div class="ebi-an-acts">
                  <button type="button" class="ebi-br-mini" onclick="EBISideRailPro.copySingleBlockToFreeNote('${esc(b.id)}')" title="Insertar este bloque en tu hoja libre sin duplicar">↳ Hoja</button>
                  <button type="button" class="ebi-br-mini" onclick="EBISideRailPro.jumpToEditNoteBlock('${esc(b.tabId)}', '${esc(b.subField)}')" title="Ir a editar en ${esc(b.modLabel)}">✎</button>
                </div>
              </div>
              <div class="ebi-an-body">${esc(b.body).replace(/\n/g, '<br>')}</div>
            </article>
          `).join('') : `
            <div class="ebi-ref-empty">
              Aún no hay notas registradas${st.allNotesFilter !== 'all' ? ' en este módulo' : ' en los 5 módulos'}.<br>
              Conforme escribas en los cuadernos de <strong>Morfología, Markup, Fraseo, Arcing o Diagramming</strong> (o envíes flechas y hallazgos con <em>↳ Cuaderno</em>), aparecerán aquí automáticamente unificadas.
            </div>
          `}
        </div>
      </div>
    `;
  }

  function renderNotesTabHtml() {
    const bridge = getActiveStudioNotebookBridge();
    if (st.activeNoteTabId === '__all__') {
      return renderAllNotesConsolidatedHtml();
    }

    const isLive = st.activeNoteTabId === '__live__' && Boolean(bridge);
    const activeFree = st.freeNotes.find(n => n.id === st.activeNoteTabId) || st.freeNotes[0];
    const curText = isLive ? bridge.value : (activeFree ? activeFree.body : '');
    const wordCount = curText.trim() ? curText.trim().split(/\s+/).length : 0;

    return `
      <div class="ebi-notes-box" style="--ebi-ref-notes-fs:${st.notesFontSize}px;">
        ${isLive ? `
          <div class="ebi-notes-meta-bar">
            <strong class="ebi-notes-live-lbl">${esc(bridge.label)}</strong>
            ${bridge.ref ? `<span class="ebi-notes-ref">${esc(bridge.ref)}</span>` : ''}
          </div>
          ${bridge.subOptions ? `
            <div class="ebi-notes-subpills">
              ${bridge.subOptions.map(o => `<button type="button" class="ebi-inl-pill ${bridge.activeSub === o.id ? 'active' : ''}" onclick="EBISideRailPro.setLiveNoteSub('${esc(o.id)}')">${esc(o.label)}</button>`).join('')}
            </div>
          ` : ''}
        ` : `
          <div class="ebi-notes-title-row">
            <input type="text" class="ebi-notes-title-inp" value="${esc(activeFree ? activeFree.title : '')}"
                   placeholder="Título de esta hoja de notas…"
                   onchange="EBISideRailPro.renameFreeNote('${esc(activeFree ? activeFree.id : '')}', this.value)" />
            <select class="ebi-br-sel ebi-notes-link-sel" onchange="EBISideRailPro.setFreeNoteLink('${esc(activeFree ? activeFree.id : '')}', this.value)" title="Relacionar esta hoja con un módulo o tema">
              ${NOTE_LINK_MODULES.map(lm => `<option value="${lm.id}" ${(activeFree && (activeFree.linkModule || 'general') === lm.id) ? 'selected' : ''}>${esc(lm.label)}</option>`).join('')}
            </select>
          </div>
          <div class="ebi-notes-import-bar">
            <select class="ebi-br-sel ebi-notes-imp-sel" onchange="if(this.value){ EBISideRailPro.importStudyNotesIntoSheet('${esc(activeFree ? activeFree.id : '')}', this.value); this.value=''; }" title="Insertar en esta hoja las notas tomadas en tus módulos (sin duplicados)">
              <option value="">📥 Importar notas de módulos…</option>
              <option value="all">📚 Todas las notas (5 módulos)</option>
              <option value="morf">1. Solo Morfología (9 Colores)</option>
              <option value="markup">2. Solo Markup (7 Lentes)</option>
              <option value="fraseo">3. Solo Fraseo DIALS</option>
              <option value="arcing">4. Solo Arcing</option>
              <option value="diagram">5. Solo Diagramming</option>
            </select>
            <select class="ebi-br-sel ebi-notes-comp-sel" onchange="if(this.value){ EBISideRailPro.sendFreeNoteToCompendium('${esc(activeFree ? activeFree.id : '')}', this.value); this.value=''; }" title="Enviar el contenido de esta hoja a 6. Compendio y Bosquejo sin duplicar">
              <option value="">↳ A Compendio…</option>
              <option value="generalNotes">📝 Notas Generales (Compendio)</option>
              <option value="myBibleNotes">📖 Mi Biblia (Compendio)</option>
            </select>
          </div>
        `}
        <div class="ebi-notes-fmt-bar">
          <button type="button" class="ebi-br-mini" onclick="EBISideRailPro.copyActiveNote()" title="Copiar todas las notas al portapapeles">📋 Copiar</button>
          <button type="button" class="ebi-br-mini" onclick="EBISideRailPro.downloadActiveNote()" title="Descargar esta hoja como archivo Markdown (.md)">⬇ .md</button>
          <button type="button" class="ebi-br-mini" onclick="EBISideRailPro.stepNotesFont(-1)" title="Reducir tamaño de letra de notas">A−</button>
          <button type="button" class="ebi-br-mini" onclick="EBISideRailPro.stepNotesFont(1)" title="Aumentar tamaño de letra de notas">A+</button>
          <span class="ebi-notes-wc">${wordCount} pal.</span>
        </div>
        <textarea id="ebiRefNotesTextarea" class="ebi-notes-textarea"
                  placeholder="${isLive ? 'Escribe aquí tu síntesis (se guarda y sincroniza automáticamente con el módulo activo y el Compendio)…' : 'Redacta tus observaciones, bosquejos o importa arriba tus notas de los 5 módulos…'}"
                  oninput="EBISideRailPro.onNoteInput(this.value)">${esc(curText)}</textarea>
      </div>
    `;
  }

  function selectNoteTab(id) {
    st.activeNoteTabId = id;
    saveState();
    renderPanelContent();
  }

  function setLiveNoteSub(subId) {
    st.liveSubField = subId;
    renderPanelContent();
  }

  function setAllNotesFilter(modKey) {
    st.allNotesFilter = modKey || 'all';
    renderPanelContent();
  }

  function jumpToEditNoteBlock(tabId, subField) {
    if (window.EBIBiblearcDesk && typeof window.EBIBiblearcDesk.openModule === 'function') {
      window.EBIBiblearcDesk.openModule(tabId);
    }
    if (subField) st.liveSubField = subField;
    st.activeNoteTabId = '__live__';
    saveState();
    renderPanelContent();
  }

  function copySingleBlockToFreeNote(blockId) {
    const block = collectAllStudyNotesBlocks('all').find(b => b.id === blockId);
    if (!block) return;
    let target = st.freeNotes[0];
    if (!target) {
      target = { id: uid('nt_'), title: 'Notas del Estudio', linkModule: 'general', body: '' };
      st.freeNotes.push(target);
    }
    const res = mergeTextWithoutDuplicates(target.body, [block]);
    if (!res.addedCount) {
      toast(`ℹ️ Este bloque ya estaba incluido en «${target.title}»`);
      return;
    }
    target.body = res.text;
    saveState();
    toast(`📥 Insertado en «${target.title}» (${res.addedCount} línea(s) nuevas)`);
  }

  function copyAllConsolidatedNotes() {
    const blocks = collectAllStudyNotesBlocks(st.allNotesFilter);
    const md = formatBlocksAsMarkdown(blocks);
    if (!md) { toast('No hay notas para copiar.'); return; }
    navigator.clipboard.writeText(md).then(() => toast('📋 Todas las notas copiadas al portapapeles'));
  }

  function downloadAllConsolidatedNotes() {
    const blocks = collectAllStudyNotesBlocks(st.allNotesFilter);
    const md = formatBlocksAsMarkdown(blocks);
    if (!md) { toast('No hay notas para descargar.'); return; }
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'todas_las_notas_estudio_ebi.md';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 800);
  }

  function createSheetFromAllNotes() {
    const blocks = collectAllStudyNotesBlocks(st.allNotesFilter);
    if (!blocks.length) { toast('No hay notas en los módulos todavía.'); return; }
    const n = {
      id: uid('nt_'),
      title: `Consolidado ${st.freeNotes.length + 1}`,
      linkModule: 'general',
      body: formatBlocksAsMarkdown(blocks)
    };
    st.freeNotes.push(n);
    st.activeNoteTabId = n.id;
    saveState();
    renderPanelContent();
    toast(`📝 Hoja «${n.title}» creada con ${blocks.length} bloque(s)`);
  }

  function importStudyNotesIntoSheet(noteId, filterModKey) {
    const note = st.freeNotes.find(n => n.id === noteId) || st.freeNotes[0];
    if (!note) return;
    const blocks = collectAllStudyNotesBlocks(filterModKey);
    if (!blocks.length) {
      toast('No hay notas registradas en ese alcance todavía.');
      return;
    }
    const res = mergeTextWithoutDuplicates(note.body, blocks);
    if (!res.addedCount) {
      toast('Todas esas notas ya estaban incluidas en esta hoja (sin duplicados).');
      return;
    }
    note.body = res.text;
    saveState();
    renderPanelContent();
    toast(`📥 Se insertaron ${res.addedCount} línea(s) nuevas sin duplicados`);
  }

  function sendTextToCompendiumField(titlePrefix, text, targetField) {
    const clean = String(text || '').trim();
    if (!clean) { toast('Esta hoja está vacía.'); return; }
    if (!window.CompendiumStudio || typeof window.CompendiumStudio.getState !== 'function' || typeof window.CompendiumStudio.setField !== 'function') {
      toast('Abre primero 6. Compendio y Bosquejo para sincronizar.');
      return;
    }
    const cs = window.CompendiumStudio.getState() || {};
    const field = targetField === 'myBibleNotes' ? 'myBibleNotes' : 'generalNotes';
    const existing = String(cs[field] || '').trim();
    const lines = clean.split('\n').map(l => l.trim()).filter(Boolean);
    const fresh = lines.filter(ln => !existing.includes(ln));
    if (!fresh.length) {
      toast('ℹ️ Esas notas ya estaban incluidas en Compendio (sin duplicados).');
      return;
    }
    const header = titlePrefix ? `### ${titlePrefix}` : '';
    const payload = (header && !existing.includes(header)) ? `${header}\n${fresh.join('\n')}` : fresh.join('\n');
    const merged = existing ? `${existing}\n\n${payload}` : payload;
    window.CompendiumStudio.setField(field, merged);
    if (typeof window.CompendiumStudio.render === 'function') {
      try { window.CompendiumStudio.render(); } catch (e) {}
    }
    toast(`✅ Enviado a 6. Compendio (${field === 'myBibleNotes' ? 'Mi Biblia' : 'Notas Generales'}) sin duplicados`);
  }

  function sendFreeNoteToCompendium(noteId, targetField) {
    const note = st.freeNotes.find(n => n.id === noteId);
    if (!note) return;
    sendTextToCompendiumField(note.title, note.body, targetField);
  }

  function sendAllConsolidatedToCompendium() {
    const blocks = collectAllStudyNotesBlocks(st.allNotesFilter);
    const md = formatBlocksAsMarkdown(blocks);
    sendTextToCompendiumField('Consolidado de Notas', md, 'generalNotes');
  }

  function addFreeNote() {
    const n = { id: uid('nt_'), title: `Nota ${st.freeNotes.length + 1}`, linkModule: 'general', body: '' };
    st.freeNotes.push(n);
    st.activeNoteTabId = n.id;
    st.openTab = 'notas';
    applyPanelLayout();
  }

  function deleteFreeNote(id) {
    if (st.freeNotes.length <= 1) return;
    if (!confirm('¿Eliminar esta hoja de notas?')) return;
    st.freeNotes = st.freeNotes.filter(n => n.id !== id);
    if (st.activeNoteTabId === id) st.activeNoteTabId = st.freeNotes[0].id;
    saveState();
    renderPanelContent();
  }

  function renameFreeNote(id, title) {
    const n = st.freeNotes.find(x => x.id === id);
    if (!n) return;
    n.title = String(title || '').trim() || 'Nota';
    saveState();
    renderPanelContent();
  }

  function setFreeNoteLink(id, linkModule) {
    const n = st.freeNotes.find(x => x.id === id);
    if (!n) return;
    n.linkModule = linkModule || 'general';
    saveState();
  }

  function onNoteInput(val) {
    const bridge = getActiveStudioNotebookBridge();
    if (st.activeNoteTabId === '__live__' && bridge) {
      bridge.save(val);
    } else {
      const n = st.freeNotes.find(x => x.id === st.activeNoteTabId) || st.freeNotes[0];
      if (n) {
        n.body = val;
        saveState();
      }
    }
    const wcEl = document.querySelector('#ebiRefPanel .ebi-notes-wc');
    if (wcEl) {
      const cnt = String(val || '').trim() ? String(val || '').trim().split(/\s+/).length : 0;
      wcEl.textContent = `${cnt} pal.`;
    }
  }

  function insertNoteSnippet(prefix) {
    const ta = document.getElementById('ebiRefNotesTextarea');
    if (!ta) return;
    const start = ta.selectionStart || 0;
    const end = ta.selectionEnd || start;
    const before = ta.value.slice(0, start);
    const sel = ta.value.slice(start, end);
    const after = ta.value.slice(end);
    const needNl = before && !before.endsWith('\n') ? '\n' : '';
    ta.value = `${before}${needNl}${prefix}${sel}${after}`;
    onNoteInput(ta.value);
    ta.focus();
  }

  function stepNotesFont(delta) {
    st.notesFontSize = Math.max(12, Math.min(23, (Number(st.notesFontSize) || 15) + delta));
    saveState();
    const box = document.querySelector('#ebiRefPanel .ebi-notes-box');
    if (box) box.style.setProperty('--ebi-ref-notes-fs', `${st.notesFontSize}px`);
  }

  function copyActiveNote() {
    const ta = document.getElementById('ebiRefNotesTextarea');
    if (!ta) return;
    navigator.clipboard.writeText(ta.value || '').then(() => toast('📋 Notas copiadas al portapapeles'));
  }

  function downloadActiveNote() {
    const ta = document.getElementById('ebiRefNotesTextarea');
    if (!ta) return;
    const blob = new Blob([ta.value || ''], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'notas_estudio_ebi.md';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 800);
  }

  // ==========================================================================
  // 6. PESTAÑA 3: ESTUDIO LÉXICO RÁPIDO (STRONG · MULTILÉXICO · MORF · CONCORDANCIA)
  // ==========================================================================
  async function runQuickLexSearch(queryOverride) {
    if (queryOverride !== undefined) st.lexQuery = String(queryOverride || '').trim();
    const inp = document.getElementById('ebiRefLexInput');
    if (inp && queryOverride === undefined) st.lexQuery = inp.value.trim();
    if (!st.lexQuery) return;
    if (!window.EBIConcordance || typeof window.EBIConcordance.queryQuickLexicon !== 'function') return;

    lexLoading = true;
    lexSelectedStrong = '';
    lexSelectedMorph = '';
    st.lexSubDict = 'ALL';
    if (st.openTab === 'lexico') renderPanelContent();

    try {
      lexResult = await window.EBIConcordance.queryQuickLexicon(st.lexQuery, st.lexVer, st.lexTaggedId);
      if (lexResult && lexResult.kind === 'strong') lexSelectedStrong = lexResult.code;
      else if (lexResult && lexResult.kind === 'morph') lexSelectedMorph = lexResult.code;
      else if (lexResult && lexResult.kind === 'word' && lexResult.topCodes && lexResult.topCodes.length) {
        lexSelectedStrong = lexResult.topCodes[0][0];
      }
    } catch (e) {
      lexResult = { kind: 'error', error: e?.message || 'Error consultando el léxico.' };
    } finally {
      lexLoading = false;
      if (st.openTab === 'lexico') renderPanelContent();
    }
  }

  function setLexStrong(code) {
    lexSelectedStrong = String(code || '').trim();
    st.lexSubDict = 'ALL';
    renderPanelContent();
  }

  function setLexSubDict(sd) {
    st.lexSubDict = sd || 'ALL';
    renderPanelContent();
  }

  function setLexConfig(field, val) {
    st[field] = val;
    saveState();
    if (st.lexQuery) runQuickLexSearch(st.lexQuery);
    else renderPanelContent();
  }

  function renderLexiconTabHtml() {
    const versions = getPlainVersions();
    const tagged = getTaggedCatalog();
    if (!st.lexTaggedId && tagged.length) st.lexTaggedId = tagged[0].id;

    let resHtml = '';
    if (lexLoading) {
      resHtml = `<div class="ebi-ref-empty">⏳ Buscando «${esc(st.lexQuery)}» en tus módulos locales…</div>`;
    } else if (!lexResult || lexResult.kind === 'empty') {
      resHtml = `
        <div class="ebi-ref-empty">
          Escribe una <strong>palabra en español</strong> (ej. <em>gracia</em>, <em>pacto</em>), un código <strong>Strong</strong> (<code>G3056</code>, <code>H7225</code>) o un código <strong>Morfológico</strong> (<code>V-AAI-3S</code>, <code>NCcPMC</code>).
        </div>
      `;
    } else if (lexResult.kind === 'error') {
      resHtml = `<div class="ebi-ref-empty" style="color:#b45309;">⚠️ ${esc(lexResult.error)}</div>`;
    } else if (lexResult.kind === 'morph') {
      resHtml = window.EBIConcordance.renderMorphCardHtml(lexResult.code, {});
    } else if (lexResult.kind === 'strong') {
      const defHtml = window.EBIConcordance.renderStrongCardHtml(lexResult.code, {
        compact: true,
        subDict: st.lexSubDict,
        bibleId: lexResult.taggedBibleId,
        onSubDictChange: (sd) => `EBISideRailPro.setLexSubDict('${esc(sd)}')`
      });
      const occsHtml = (lexResult.occs || []).length ? `
        <div class="ebi-lex-occs-title">📜 ${lexResult.totalOccs} versículos con ${esc(lexResult.code)} (clic para abrir en Biblia)</div>
        <div class="ebi-lex-occs">
          ${lexResult.occs.slice(0, 25).map(vo => `
            <button type="button" class="ebi-lex-occ-btn" onclick="EBISideRailPro.jumpToVerseInReader('${esc(vo.bookDisplay)}', ${vo.chapter}, ${vo.verse})">
              <strong>${esc(vo.bookDisplay)} ${vo.chapter}:${vo.verse}</strong>
              <span>${esc((vo.cleanText || '').slice(0, 120))}</span>
            </button>
          `).join('')}
        </div>
      ` : '';
      resHtml = `${defHtml}${occsHtml}`;
    } else if (lexResult.kind === 'word') {
      const pillsHtml = (lexResult.topCodes || []).length ? `
        <div class="ebi-qs-chips" style="margin-bottom:6px;">
          ${lexResult.topCodes.map(([c, cnt]) => `<button type="button" class="ebi-inl-pill ${lexSelectedStrong === c ? 'active' : ''}" data-str-code="${esc(c)}" onclick="EBISideRailPro.setLexStrong('${esc(c)}')">${esc(c)} · ${cnt}×</button>`).join('')}
        </div>
      ` : '';
      const defHtml = lexSelectedStrong
        ? window.EBIConcordance.renderStrongCardHtml(lexSelectedStrong, {
            compact: true,
            subDict: st.lexSubDict,
            bibleId: lexResult.taggedBibleId,
            onSubDictChange: (sd) => `EBISideRailPro.setLexSubDict('${esc(sd)}')`
          })
        : '';
      const conc = lexResult.conc;
      const concHtml = (conc && conc.ok && conc.results && conc.results.length) ? `
        <div class="ebi-lex-occs-title">📑 Concordancia «${esc(conc.query)}» (${esc(lexResult.version)} · ${conc.totalOccurrences}×)</div>
        <div class="ebi-lex-occs">
          ${conc.results.slice(0, 25).map(it => `
            <button type="button" class="ebi-lex-occ-btn" onclick="EBISideRailPro.jumpToVerseInReader('${esc(it.entry.bookDisplay)}', ${it.entry.chapter}, ${it.entry.verse}, '${esc(lexResult.version)}')">
              <strong>${esc(it.entry.bookDisplay)} ${it.entry.chapter}:${it.entry.verse}</strong>
              <span>${esc((it.entry.text || '').slice(0, 120))}</span>
            </button>
          `).join('')}
        </div>
      ` : `<div class="ebi-ref-empty">Sin apariciones en ${esc(lexResult.version)} para «${esc(lexResult.query)}».</div>`;
      resHtml = `${pillsHtml}${defHtml}${concHtml}`;
    }

    return `
      <div class="ebi-lex-top">
        <div class="ebi-lex-search-row">
          <input type="text" id="ebiRefLexInput" class="ebi-br-sel" style="flex:1;"
                 value="${esc(st.lexQuery)}" placeholder="Palabra, Strong (G3056) o Morf. (V-AAI-3S)…"
                 onkeydown="if(event.key==='Enter'){ event.preventDefault(); EBISideRailPro.runQuickLexSearch(); }" />
          <button type="button" class="st-btn primary st-xs" onclick="EBISideRailPro.runQuickLexSearch()">Buscar</button>
        </div>
        <div class="ebi-lex-cfg-row">
          <select class="ebi-br-sel" onchange="EBISideRailPro.setLexConfig('lexVer', this.value)" title="Biblia para concordancia">
            ${versions.map(v => `<option value="${esc(v)}" ${st.lexVer === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}
          </select>
          <select class="ebi-br-sel" onchange="EBISideRailPro.setLexConfig('lexTaggedId', this.value)" title="Biblia etiquetada Strong / Interlineal">
            ${tagged.map(t => `<option value="${esc(t.id)}" ${st.lexTaggedId === t.id ? 'selected' : ''}>${esc(t.shortTitle)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="ebi-br-scroll">${resHtml}</div>
    `;
  }

  // ==========================================================================
  // 7. DIVISOR ARRASTRABLE (#ebiRefSplitter) + ATAJOS + INICIALIZACIÓN
  // ==========================================================================
  function initRefSplitter() {
    const splitter = document.getElementById('ebiRefSplitter');
    if (!splitter) return;

    splitter.addEventListener('dblclick', () => {
      st.panelWidth = 400;
      applyPanelLayout();
    });

    splitter.addEventListener('mousedown', (ev) => {
      if (!st.openTab) return;
      ev.preventDefault();
      isResizingRef = true;
      document.body.classList.add('ebi-desk-resizing');
      const startX = ev.clientX;
      const startW = st.panelWidth;

      const onMove = (moveEv) => {
        if (!isResizingRef) return;
        const delta = startX - moveEv.clientX;
        st.panelWidth = Math.max(270, Math.min(680, Math.round(startW + delta)));
        const panel = document.getElementById('ebiRefPanel');
        if (panel) {
          panel.style.flex = `0 0 ${st.panelWidth}px`;
          panel.style.width = `${st.panelWidth}px`;
        }
        triggerWorkspaceRedraw();
      };

      const onUp = () => {
        isResizingRef = false;
        document.body.classList.remove('ebi-desk-resizing');
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        saveState();
        triggerWorkspaceRedraw();
      };

      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });
  }

  function hookStudioObserversAndAutoOpen() {
    // 1. Interceptar EBIConcordance.lookupInStudio para abrir automáticamente 🔎 Léxico al dar clic derecho → Concordancia & Strong
    if (window.EBIConcordance && typeof window.EBIConcordance.lookupInStudio === 'function' && !window.EBIConcordance.lookupInStudio._ebiUnifiedWrapped) {
      const origLookup = window.EBIConcordance.lookupInStudio;
      const wrappedLookup = function (studioId, opts) {
        quickLexOverride = false;
        if (st.openTab !== 'lexico') {
          st.openTab = 'lexico';
          applyPanelLayout();
        } else {
          renderPanelContent();
        }
        return origLookup.apply(this, arguments);
      };
      wrappedLookup._ebiUnifiedWrapped = true;
      window.EBIConcordance.lookupInStudio = wrappedLookup;
    }

    // 2. Observar re-renderizados de los 5 talleres para re-portalar .st-side-col y auto-abrir Tutor al revisar/evaluar
    Object.entries(STUDIO_PORTAL_META).forEach(([tabId, meta]) => {
      const mount = document.getElementById(meta.mountId);
      if (!mount) return;
      const api0 = meta.api();
      if (api0 && typeof api0.getState === 'function') {
        const s0 = api0.getState();
        lastStudioRightTab[tabId] = s0 ? s0.rightTab : '';
        lastStudioFeedback[tabId] = s0 ? s0.feedback : null;
      }

      const mObs = new MutationObserver(() => {
        if (isSyncingPortal) return;
        const api = meta.api();
        const curState = (api && typeof api.getState === 'function') ? api.getState() : null;
        const curRt = curState ? curState.rightTab : '';
        const prevRt = lastStudioRightTab[tabId];
        const curFb = curState ? curState.feedback : null;
        const fbChanged = curFb && curFb !== lastStudioFeedback[tabId];
        lastStudioRightTab[tabId] = curRt;
        lastStudioFeedback[tabId] = curFb;

        const focused = getFocusedWorkshopTabId();
        if (focused !== tabId) return;

        // Auto-abrir Tutor cuando el usuario pulsa Revisar (Offline), Pista IA o Evaluar IA
        if ((curRt === 'tutor' && (prevRt !== 'tutor' || fbChanged)) && st.openTab !== 'tutor') {
          openTab('tutor');
          return;
        }
        // Si el panel unificado está abierto en un tab portaleado, re-montar el .st-side-col recién renderizado
        if (st.openTab && ['lexico', 'inspector', 'tutor'].includes(st.openTab) && !(st.openTab === 'lexico' && quickLexOverride)) {
          mountPortalIntoHost(tabId, st.openTab);
        }
      });
      mObs.observe(mount, { childList: true });
    });
  }

  function init() {
    document.body.classList.add('ebi-unified-side-active');
    loadState();
    initRefSplitter();
    applyPanelLayout();
    hookStudioObserversAndAutoOpen();

    // Cerrar popover flotante al hacer clic fuera o presionar Escape
    document.addEventListener('click', (ev) => {
      if (popState && !ev.target.closest('#ebiQuickStudyPopover') && !ev.target.closest('.ebi-br-word') && !ev.target.closest('.ebi-br-tok') && !ev.target.closest('.ebi-br-vnum') && !ev.target.closest('.evn-ctx-menu') && !ev.target.closest('.ebi-v-pill')) {
        closePopover();
      }
    });

    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && popState) {
        ev.stopPropagation();
        closePopover();
        return;
      }
      if (!ev.altKey || ev.ctrlKey || ev.metaKey) return;
      const mesa = document.getElementById('mesaInteractiva');
      if (!mesa || mesa.style.display === 'none') return;
      const k = ev.key.toLowerCase();
      if (k === 'b') { ev.preventDefault(); toggleTab('biblia'); }
      else if (k === 'n') { ev.preventDefault(); toggleTab('notas'); }
      else if (k === 'l') { ev.preventDefault(); toggleTab('lexico'); }
      else if (k === 'i') { ev.preventDefault(); toggleTab('inspector'); }
      else if (k === 't') { ev.preventDefault(); toggleTab('tutor'); }
    });

    // Actualizar Panel Unificado cuando cambie el módulo enfocado en Desk
    const stage = document.getElementById('ebiDeskStage');
    if (stage) {
      const obs = new MutationObserver(() => {
        onDeskStateChange();
      });
      obs.observe(stage, { attributes: true, attributeFilter: ['data-active-slot'] });
    }

    // Re-poblar cuando se carguen catálogos dinámicos (nuevas Biblias / iNA27+ / iBY+)
    window.addEventListener('resize', () => {
      const pop = document.getElementById('ebiQuickStudyPopover');
      if (pop && popState) clampPopoverToViewport(pop);
    });

    window.addEventListener('ebi:catalog-updated', () => {
      const bt = getActiveBibleTab();
      if (bt && isTaggedReaderVersion(bt.version)) {
        const key = `${bt.version}|${bt.bookName}|${bt.chapter}`;
        if (!chapterCache.has(key)) ensureChapterLoaded(bt.version, bt.bookName, bt.chapter);
      }
      if (st.openTab) renderPanelContent();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  return {
    openTab,
    toggleTab,
    closePanel,
    setZenHidden,
    onDeskStateChange,
    setDiagramSubTab,
    collapseAllLexAccordions,
    toggleQuickLexMode,
    openBibleBookmark,
    selectBibleTab,
    addBibleTab,
    closeBibleTab,
    updateBibleTab,
    stepChapter,
    stepFont,
    syncReaderWithActivePassage,
    jumpToVerseInReader,
    syncVerseIfBibleOpen,
    isBibleOpen: () => st.openTab === 'biblia',
    sendReaderChapterToMesa,
    openWordPopover,
    openTaggedTokenPopover,
    openVerseQuickStudy,
    closePopover,
    setPopoverTab,
    setPopoverTagged,
    selectPopoverToken,
    selectPopoverStrong,
    selectPopoverMorph,
    pickWordFromPopoverVersion,
    setPopoverSubDict,
    togglePopoverCompareVer,
    sendPopoverToNotes,
    sendPopoverToWordNote,
    appendLineToActiveNotes,
    selectNoteTab,
    setLiveNoteSub,
    setAllNotesFilter,
    jumpToEditNoteBlock,
    copySingleBlockToFreeNote,
    copyAllConsolidatedNotes,
    downloadAllConsolidatedNotes,
    createSheetFromAllNotes,
    importStudyNotesIntoSheet,
    sendFreeNoteToCompendium,
    sendAllConsolidatedToCompendium,
    addFreeNote,
    deleteFreeNote,
    renameFreeNote,
    setFreeNoteLink,
    onNoteInput,
    insertNoteSnippet,
    stepNotesFont,
    copyActiveNote,
    downloadActiveNote,
    openQuickLexCode,
    runQuickLexSearch,
    setLexStrong,
    setLexSubDict,
    setLexConfig
  };
})();
