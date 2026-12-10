// ============================================================================
// EBI BIBLEARC DESK — FASE A
// Arquitectura Ejecutiva Multipanel + Separación Mesa Principal vs Cursos
//
// Capacidades:
//  1. Ventana Principal = Mesa de Trabajo (abre directo al iniciar, 100% ancho)
//  2. Segunda Vista = Cursos y Método (oculta por defecto, 1 clic para ir/volver)
//  3. Dock Central Vertical de Cuadros (← abrir a izquierda | → abrir a derecha)
//  4. Vista de 1 Panel amplio (▢) o 2 Paneles en Paralelo (◫) con divisores
//     arrastrables redimensionables + doble clic 50/50
//  5. Recálculo automático (ResizeObserver) de flechas SVG (Morfología, Markup,
//     Fraseo DIALS) y arcos Bézier (Arcing) en tiempo real al redimensionar
//  6. 100% compatible con openSubTab, goToShortcut, EBIWorkspaceBridge y
//     EBIStudiesStore (cero funciones eliminadas)
// ============================================================================
window.EBIBiblearcDesk = (function () {
  'use strict';

  const STORAGE_KEY = 'ebi_biblearc_desk_v1';

  const MODULES = [
    { id: 'mesa-morfologia',   short: 'Morf',    num: '1', label: '1. Morfología (9 Colores)',  bg: '#fce7f3', border: '#ec4899', darkBg: '#3b152b', darkBorder: '#f472b6' },
    { id: 'mesa-markup',       short: 'Mark',    num: '2', label: '2. Estudio Markup (7 Lentes)', bg: '#e0f2fe', border: '#0284c7', darkBg: '#0c273c', darkBorder: '#38bdf8' },
    { id: 'mesa-herramientas', short: 'DIALS',   num: '3', label: '3. Fraseo DIALS',            bg: '#fef3c7', border: '#d97706', darkBg: '#33240d', darkBorder: '#fbbf24' },
    { id: 'mesa-arcing',       short: 'Arcing',  num: '4', label: '4. Arqueo / Arcing',         bg: '#dcfce7', border: '#16a34a', darkBg: '#0d2d1a', darkBorder: '#4ade80' },
    { id: 'mesa-diagramming',  short: 'Diag',    num: '5', label: '5. Diagramming',             bg: '#ede9fe', border: '#7c3aed', darkBg: '#23163d', darkBorder: '#a78bfa' },
    { id: 'mesa-compendio',    short: 'Comp',    num: '6', label: '6. Compendio y Bosquejo',    bg: '#ffedd5', border: '#ea580c', darkBg: '#351c0d', darkBorder: '#fb923c' },
    { id: 'mesa-ai',           short: 'IA',      num: '7', label: '7. Asistente Exegético IA',  bg: '#e0e7ff', border: '#4f46e5', darkBg: '#1b1d45', darkBorder: '#818cf8' },
    { id: 'mesa-pizarra',      short: 'Pizarra', num: 'P', label: 'Pizarra Libre (PDF)',        bg: '#f1f5f9', border: '#64748b', darkBg: '#1e293b', darkBorder: '#94a3b8' }
  ];

  const MOD_MAP = {};
  MODULES.forEach(m => { MOD_MAP[m.id] = m; });

  const DEFAULT_PANE_PREFS = () => ({
    editing: true,
    fontSize: 0,           // 0 = hereda tamaño global; 13..24 = override del panel
    hideVerseNums: false,
    hideArrows: false,
    hideMarks: false,
    hideBottomCards: false
  });

  let desk = {
    layout: 'single',         // 'single' | 'split'
    leftTab: 'mesa-morfologia',
    rightTab: 'mesa-markup',
    activeSlot: 'left',       // 'left' | 'right'
    splitRatio: 50,           // % for left pane (25..75)
    classicTabs: false,       // hide horizontal .sub-tabs-container by default
    lastCourseSection: 'paso1',
    panePrefs: {
      left: DEFAULT_PANE_PREFS(),
      right: DEFAULT_PANE_PREFS()
    }
  };

  let sidebarOverlayInMesa = false;
  let resizeTimer = null;
  let isDragging = false;
  let origOpenSubTab = null;
  let openSettingsSlot = null;

  function loadDesk() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p === 'object') {
          if (p.layout === 'single' || p.layout === 'split') desk.layout = p.layout;
          if (p.leftTab && MOD_MAP[p.leftTab]) desk.leftTab = p.leftTab;
          if (p.rightTab && MOD_MAP[p.rightTab]) desk.rightTab = p.rightTab;
          if (desk.leftTab === desk.rightTab) {
            desk.rightTab = desk.leftTab === 'mesa-markup' ? 'mesa-morfologia' : 'mesa-markup';
          }
          if (p.activeSlot === 'left' || p.activeSlot === 'right') desk.activeSlot = p.activeSlot;
          if (typeof p.splitRatio === 'number' && p.splitRatio >= 25 && p.splitRatio <= 75) desk.splitRatio = p.splitRatio;
          if (typeof p.classicTabs === 'boolean') desk.classicTabs = p.classicTabs;
          if (p.lastCourseSection && typeof p.lastCourseSection === 'string') desk.lastCourseSection = p.lastCourseSection;
          if (p.panePrefs && typeof p.panePrefs === 'object') {
            ['left', 'right'].forEach(sl => {
              if (p.panePrefs[sl] && typeof p.panePrefs[sl] === 'object') {
                desk.panePrefs[sl] = Object.assign(DEFAULT_PANE_PREFS(), p.panePrefs[sl]);
              }
            });
          }
        }
      }
    } catch (e) {}
  }

  function saveDesk() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(desk)); } catch (e) {}
  }

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function scheduleAllSvgRedraw() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      try { window.dispatchEvent(new Event('resize')); } catch (e) {}
      try {
        if (window.MorphologyStudio && typeof window.MorphologyStudio.drawMorphArrowsOverlay === 'function') {
          window.MorphologyStudio.drawMorphArrowsOverlay();
        }
      } catch (e) {}
      try {
        if (window.MarkupStudio && typeof window.MarkupStudio.drawMarkupArrowsOverlay === 'function') {
          window.MarkupStudio.drawMarkupArrowsOverlay();
        }
      } catch (e) {}
    }, 55);
  }

  // ==========================================================================
  // 1. RENDERIZADO DEL DOCK CENTRAL VERTICAL (ESTILO BIBLEARC)
  // ==========================================================================
  function renderDock() {
    const dock = document.getElementById('ebiCenterDock');
    if (!dock) return;

    const isSplit = desk.layout === 'split';

    const tilesHtml = MODULES.map(m => {
      const inLeft = desk.leftTab === m.id;
      const inRight = isSplit && desk.rightTab === m.id;
      const isFocusedLeft = inLeft && (!isSplit || desk.activeSlot === 'left');
      const isFocusedRight = inRight && desk.activeSlot === 'right';
      const tileCls = [
        'ebi-dock-tile',
        inLeft ? 'in-left' : '',
        inRight ? 'in-right' : '',
        (isFocusedLeft || isFocusedRight) ? 'is-active-tile' : ''
      ].filter(Boolean).join(' ');

      return `
        <div class="${tileCls}" data-mod="${esc(m.id)}"
             style="--tile-bg:${m.bg};--tile-bd:${m.border};--tile-bg-dk:${m.darkBg};--tile-bd-dk:${m.darkBorder};"
             title="${esc(m.label)} · Clic: abrir · ← Izquierda · → Derecha (paralelo)">
          <button type="button" class="ebi-dock-arr left ${inLeft ? 'on' : ''}"
                  onclick="event.stopPropagation(); EBIBiblearcDesk.openInSlot('${esc(m.id)}', 'left')"
                  title="Abrir ${esc(m.label)} en el panel izquierdo">←</button>
          <button type="button" class="ebi-dock-core"
                  onclick="EBIBiblearcDesk.openModule('${esc(m.id)}')">
            <span class="ebi-dock-num">${esc(m.num)}</span>
            <span class="ebi-dock-short">${esc(m.short)}</span>
          </button>
          <button type="button" class="ebi-dock-arr right ${inRight ? 'on' : ''}"
                  onclick="event.stopPropagation(); EBIBiblearcDesk.openInSlot('${esc(m.id)}', 'right')"
                  title="Abrir ${esc(m.label)} en el panel derecho (vista en paralelo)">→</button>
        </div>
      `;
    }).join('');

    dock.innerHTML = `
      <div class="ebi-dock-top-ctrls">
        <button type="button" class="ebi-dock-mode-btn ${!isSplit ? 'active' : ''}"
                onclick="EBIBiblearcDesk.setLayoutMode('single')"
                title="Vista de 1 panel amplio">▢</button>
        <button type="button" class="ebi-dock-mode-btn ${isSplit ? 'active' : ''}"
                onclick="EBIBiblearcDesk.setLayoutMode('split')"
                title="Vista de 2 paneles en paralelo (estilo Biblearc)">◫</button>
      </div>
      <div class="ebi-dock-list">${tilesHtml}</div>
      ${isSplit ? `
        <div class="ebi-dock-btm-ctrls">
          <button type="button" class="ebi-dock-mode-btn" onclick="EBIBiblearcDesk.swapPanes()" title="Intercambiar Izquierda ↔ Derecha">⇄</button>
          <button type="button" class="ebi-dock-mode-btn" onclick="EBIBiblearcDesk.resetSplitRatio()" title="Igualar ancho 50% / 50%">½</button>
        </div>
      ` : ''}
    `;
  }

  // ==========================================================================
  // 2. MONTAJE REAL DE PANELES (SIN ROMPER EVENTOS NI ESTADO DE NINGÚN MÓDULO)
  // ==========================================================================
  function getActiveTabId() {
    return (desk.layout === 'split' && desk.activeSlot === 'right') ? desk.rightTab : desk.leftTab;
  }

  function applyDeskLayout() {
    const stage = document.getElementById('ebiDeskStage');
    const paneLeft = document.getElementById('ebiPaneLeft');
    const paneRight = document.getElementById('ebiPaneRight');
    const bodyLeft = document.getElementById('ebiPaneBodyLeft');
    const bodyRight = document.getElementById('ebiPaneBodyRight');
    const titleLeft = document.getElementById('ebiPaneTitleLeft');
    const titleRight = document.getElementById('ebiPaneTitleRight');
    const parking = document.getElementById('ebiPaneParking');
    if (!stage || !paneLeft || !paneRight || !bodyLeft || !bodyRight || !parking) return;

    const isSplit = desk.layout === 'split';
    if (!isSplit) desk.activeSlot = 'left';

    stage.classList.toggle('layout-single', !isSplit);
    stage.classList.toggle('layout-split', isSplit);
    stage.dataset.activeSlot = desk.activeSlot;

    // Clases de foco visual en Panel A / Panel B
    paneLeft.classList.toggle('is-focused', !isSplit || desk.activeSlot === 'left');
    paneRight.classList.toggle('is-focused', isSplit && desk.activeSlot === 'right');

    // Aplicar proporción de ancho con flex-grow puro (se adapta al ancho del Panel Unificado)
    if (isSplit) {
      paneLeft.style.flex = `${desk.splitRatio} 1 0%`;
      paneRight.style.flex = `${100 - desk.splitRatio} 1 0%`;
    } else {
      paneLeft.style.flex = '1 1 0%';
      paneRight.style.flex = '';
    }

    // Mover módulos inactivos al parking y montar leftTab / rightTab en sus slots reales
    const leftEl = document.getElementById(desk.leftTab);
    const rightEl = isSplit ? document.getElementById(desk.rightTab) : null;

    MODULES.forEach(m => {
      const el = document.getElementById(m.id);
      if (!el) return;
      if (el !== leftEl && el !== rightEl) {
        if (el.parentElement !== parking) parking.appendChild(el);
        el.classList.remove('active', 'ebi-pane-visible');
      }
    });

    if (leftEl) {
      if (leftEl.parentElement !== bodyLeft) bodyLeft.appendChild(leftEl);
      leftEl.classList.add('ebi-pane-visible');
      leftEl.classList.toggle('active', !isSplit || desk.activeSlot === 'left');
    }
    if (rightEl) {
      if (rightEl.parentElement !== bodyRight) bodyRight.appendChild(rightEl);
      rightEl.classList.add('ebi-pane-visible');
      rightEl.classList.toggle('active', isSplit && desk.activeSlot === 'right');
    }

    // Títulos de cabecera de cada slot
    const leftMod = MOD_MAP[desk.leftTab];
    const rightMod = MOD_MAP[desk.rightTab];
    if (titleLeft && leftMod) titleLeft.textContent = leftMod.label;
    if (titleRight && rightMod) titleRight.textContent = rightMod.label;

    // Actualizar botón "◫ Dividir" en cabecera izquierda
    const divBtn = document.getElementById('ebiPaneSplitBtn') || paneLeft.querySelector('.ebi-pane-mini-btn');
    if (divBtn) {
      divBtn.textContent = isSplit ? '▢ 1 Panel' : '◫ Dividir';
      divBtn.title = isSplit ? 'Volver a 1 panel amplio' : 'Abrir segundo panel en paralelo';
    }
    applyAllPaneVisualPrefs();

    // Sincronizar pestañas clásicas horizontales (por si el usuario las muestra)
    const activeTabId = getActiveTabId();
    const mesaSec = document.getElementById('mesaInteractiva');
    if (mesaSec) {
      mesaSec.classList.toggle('ebi-hide-classic-tabs', !desk.classicTabs);
      mesaSec.querySelectorAll('.mesa-tab-btn').forEach(btn => {
        const oc = btn.getAttribute('onclick') || '';
        btn.classList.toggle('active', oc.includes(`'${activeTabId}'`));
      });
    }

    // Sincronizar barra universal de Pasaje y sidebar
    if (window.EBIWorkspaceBridge && typeof window.EBIWorkspaceBridge.syncUniversalBarForTab === 'function') {
      window.EBIWorkspaceBridge.syncUniversalBarForTab(activeTabId);
    }
    if (window.EBIUIPro && typeof window.EBIUIPro.refresh === 'function') {
      window.EBIUIPro.refresh();
    }
    if (window.EBISideRailPro && typeof window.EBISideRailPro.onDeskStateChange === 'function') {
      window.EBISideRailPro.onDeskStateChange(activeTabId, desk.layout);
    }

    renderDock();
    saveDesk();
    scheduleAllSvgRedraw();
  }

  function focusSlot(slot) {
    if (slot !== 'left' && slot !== 'right') return;
    if (desk.layout !== 'split') slot = 'left';
    if (desk.activeSlot === slot) return;
    desk.activeSlot = slot;
    applyDeskLayout();
  }

  function openInSlot(tabId, slot) {
    if (!MOD_MAP[tabId]) return;
    if (slot === 'right') {
      desk.layout = 'split';
      if (desk.leftTab === tabId) {
        // Intercambiar en lugar de duplicar el mismo módulo
        desk.leftTab = desk.rightTab;
      }
      desk.rightTab = tabId;
      desk.activeSlot = 'right';
    } else {
      if (desk.layout === 'split' && desk.rightTab === tabId) {
        desk.rightTab = desk.leftTab;
      }
      desk.leftTab = tabId;
      desk.activeSlot = 'left';
    }
    applyDeskLayout();
    // Si Compendio se acaba de abrir, actualizar sus datos en vivo
    if (tabId === 'mesa-compendio' && window.CompendiumStudio && typeof window.CompendiumStudio.render === 'function') {
      try { window.CompendiumStudio.render(); } catch (e) {}
    }
  }

  function openModule(tabId) {
    if (!MOD_MAP[tabId]) return;
    if (desk.layout === 'split') {
      if (desk.leftTab === tabId) {
        focusSlot('left');
        return;
      }
      if (desk.rightTab === tabId) {
        focusSlot('right');
        return;
      }
      openInSlot(tabId, desk.activeSlot);
    } else {
      openInSlot(tabId, 'left');
    }
  }

  function setLayoutMode(mode) {
    if (mode !== 'single' && mode !== 'split') return;
    desk.layout = mode;
    if (mode === 'split') {
      if (desk.leftTab === desk.rightTab || !MOD_MAP[desk.rightTab]) {
        desk.rightTab = desk.leftTab === 'mesa-markup' ? 'mesa-herramientas' : 'mesa-markup';
      }
    } else {
      // Al cerrar split, conservar el módulo que estaba enfocado en el panel único
      if (desk.activeSlot === 'right' && MOD_MAP[desk.rightTab]) {
        const tmp = desk.leftTab;
        desk.leftTab = desk.rightTab;
        desk.rightTab = tmp;
      }
      desk.activeSlot = 'left';
    }
    applyDeskLayout();
  }

  function toggleLayoutMode() {
    setLayoutMode(desk.layout === 'split' ? 'single' : 'split');
  }

  function swapPanes() {
    if (desk.layout !== 'split') return;
    const tmp = desk.leftTab;
    desk.leftTab = desk.rightTab;
    desk.rightTab = tmp;
    applyDeskLayout();
  }

  function resetSplitRatio() {
    desk.splitRatio = 50;
    applyDeskLayout();
  }

  function toggleClassicTabs() {
    desk.classicTabs = !desk.classicTabs;
    applyDeskLayout();
  }

  // ==========================================================================
  // 2B. FASE 3 — SWITCH EDICIÓN/LECTURA + POPOVER DE AJUSTES POR PANEL
  // ==========================================================================
  function getPanePrefs(slot) {
    if (!desk.panePrefs) desk.panePrefs = { left: DEFAULT_PANE_PREFS(), right: DEFAULT_PANE_PREFS() };
    if (!desk.panePrefs[slot]) desk.panePrefs[slot] = DEFAULT_PANE_PREFS();
    return desk.panePrefs[slot];
  }

  // Auto-inyecta el interruptor «✏️ Edición / 🔒 Lectura» y el botón «▾ Ajustes»
  // si index.html es de una versión anterior (garantiza visibilidad sin editar index.html)
  function ensurePaneHeaderControls() {
    ['left', 'right'].forEach(slot => {
      const cap = slot === 'right' ? 'Right' : 'Left';
      const head = document.getElementById(`ebiPaneHead${cap}`);
      if (!head) return;

      // 1) Asegurar botón desplegable de título (Ajustes del Panel ▾)
      const headLeft = head.querySelector('.ebi-pane-head-left');
      const titleBtnId = `ebiPaneTitleBtn${cap}`;
      if (headLeft && !document.getElementById(titleBtnId)) {
        const titleEl = document.getElementById(`ebiPaneTitle${cap}`);
        if (titleEl && titleEl.parentElement === headLeft) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'ebi-pane-title-btn';
          btn.id = titleBtnId;
          btn.title = 'Ajustes de visualización y acciones de este panel';
          btn.addEventListener('click', (ev) => togglePaneSettings(slot, ev));
          headLeft.insertBefore(btn, titleEl);
          btn.appendChild(titleEl);
          const caret = document.createElement('span');
          caret.className = 'ebi-pane-caret';
          caret.textContent = '▾';
          btn.appendChild(caret);
        }
      }

      // 2) Asegurar interruptor «✏️ Edición / 🔒 Lectura» junto a «◫ Dividir» / «⇄»
      const actions = head.querySelector('.ebi-pane-head-actions');
      const toggleId = `ebiPaneEditToggle${cap}`;
      if (actions && !document.getElementById(toggleId)) {
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.className = 'ebi-pane-edit-switch is-editing';
        sw.id = toggleId;
        sw.innerHTML = '<span class="ebi-sw-track"><span class="ebi-sw-knob"></span></span><span class="ebi-sw-lbl">✏️ Edición</span>';
        sw.addEventListener('click', (ev) => {
          ev.stopPropagation();
          togglePaneEditMode(slot, true);
        });
        actions.insertBefore(sw, actions.firstChild);
      }
    });
  }

  function applyPaneVisualPrefs(slot) {
    const paneEl = document.getElementById(slot === 'right' ? 'ebiPaneRight' : 'ebiPaneLeft');
    const toggleBtn = document.getElementById(slot === 'right' ? 'ebiPaneEditToggleRight' : 'ebiPaneEditToggleLeft');
    if (!paneEl) return;
    const pp = getPanePrefs(slot);

    paneEl.classList.toggle('ebi-pane-reading-mode', !pp.editing);
    paneEl.classList.toggle('ebi-pane-hide-vnums', Boolean(pp.hideVerseNums));
    paneEl.classList.toggle('ebi-pane-hide-arrows', Boolean(pp.hideArrows));
    paneEl.classList.toggle('ebi-pane-hide-marks', Boolean(pp.hideMarks));
    paneEl.classList.toggle('ebi-pane-hide-btm', Boolean(pp.hideBottomCards));

    if (pp.fontSize && pp.fontSize >= 13 && pp.fontSize <= 24) {
      paneEl.style.setProperty('--ebi-pane-font', `${pp.fontSize}px`);
      paneEl.classList.add('ebi-pane-custom-font');
    } else {
      paneEl.style.removeProperty('--ebi-pane-font');
      paneEl.classList.remove('ebi-pane-custom-font');
    }

    if (toggleBtn) {
      toggleBtn.classList.toggle('is-editing', Boolean(pp.editing));
      const lbl = toggleBtn.querySelector('.ebi-sw-lbl');
      if (lbl) lbl.textContent = pp.editing ? '✏️ Edición' : '🔒 Lectura';
      toggleBtn.title = pp.editing
        ? 'Modo Edición activo · Clic o Alt+E para bloquear en Lectura (protege contra clics accidentales)'
        : '🔒 Modo Lectura protegido (no altera marcas al hacer clic) · Clic o Alt+E para volver a editar';
    }
  }

  function applyAllPaneVisualPrefs() {
    ensurePaneHeaderControls();
    applyPaneVisualPrefs('left');
    applyPaneVisualPrefs('right');
  }

  function isPaneReadOnly(slot) {
    const s = slot === 'right' ? 'right' : 'left';
    return !getPanePrefs(s).editing;
  }

  function isTabReadOnly(tabId) {
    const paneEl = tabId ? document.getElementById(tabId)?.closest('.ebi-desk-pane') : null;
    if (paneEl) return paneEl.classList.contains('ebi-pane-reading-mode');
    if (desk.leftTab === tabId) return isPaneReadOnly('left');
    if (desk.layout === 'split' && desk.rightTab === tabId) return isPaneReadOnly('right');
    return false;
  }

  function isActivePaneReadOnly() {
    return isPaneReadOnly(desk.layout === 'split' ? desk.activeSlot : 'left');
  }

  function togglePaneEditMode(slot, showFeedback) {
    const targetSlot = slot || (desk.layout === 'split' ? desk.activeSlot : 'left');
    const pp = getPanePrefs(targetSlot);
    pp.editing = !pp.editing;
    saveDesk();
    ensurePaneHeaderControls();
    applyPaneVisualPrefs(targetSlot);
    if (openSettingsSlot === targetSlot) renderPaneSettingsPopover(targetSlot);
    scheduleAllSvgRedraw();
    if (showFeedback !== false && window.EBIWorkspaceBridge && typeof window.EBIWorkspaceBridge.showToast === 'function') {
      window.EBIWorkspaceBridge.showToast(
        pp.editing
          ? '✏️ Modo Edición activado en este panel'
          : '🔒 Modo Lectura activado — protegido contra clics accidentales (Alt+E para editar)'
      );
    }
  }

  function initReadOnlyGuardAndPhraseHover() {
    let lastLockToastAt = 0;
    const notifyLocked = () => {
      const now = Date.now();
      if (now - lastLockToastAt < 3200) return;
      lastLockToastAt = now;
      if (window.EBIWorkspaceBridge && typeof window.EBIWorkspaceBridge.showToast === 'function') {
        window.EBIWorkspaceBridge.showToast('🔒 Panel en Modo Lectura — pulsa «🔒 Lectura» o Alt+E para editar');
      }
    };

    // Bloqueo real en fase de captura para evitar ediciones accidentales en paneles bloqueados (🔒 Lectura)
    const EDIT_GUARD_SELECTORS = [
      '.st-canvas-box .mk-word',
      '.st-canvas-box .st-word',
      '.st-canvas-box .st-row-actions button',
      '.st-canvas-box .st-gutter-btn',
      '.st-canvas-box .st-split-btn',
      '.arc-canvas-wrap .arc-quick-btn',
      '.arc-canvas-wrap .arc-prop-actions button',
      '.arc-canvas-wrap .arc-label-hit',
      '#dg-canvas-shell .dg-node',
      '.dg-canvas-shell .dg-node'
    ].join(', ');

    document.addEventListener('click', (ev) => {
      const roPane = ev.target && ev.target.closest ? ev.target.closest('.ebi-desk-pane.ebi-pane-reading-mode') : null;
      if (!roPane) return;
      if (ev.target.closest('.ebi-pane-head, .st-ctx-menu, .st-modal, .ebi-btm-bar')) return;
      if (ev.target.closest(EDIT_GUARD_SELECTORS)) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        notifyLocked();
      }
    }, true);

    // Impedir arrastre accidental de piezas en Diagramming cuando el panel está en 🔒 Lectura
    document.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0) return;
      const roPane = ev.target && ev.target.closest ? ev.target.closest('.ebi-desk-pane.ebi-pane-reading-mode') : null;
      if (!roPane) return;
      if (ev.target.closest('#dg-canvas-shell .dg-node, .dg-canvas-shell .dg-node')) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        notifyLocked();
      }
    }, true);

    // Resaltado visual unificado al pasar el mouse sobre cualquier frase creada con Shift+Clic
    let activeHoverGrp = '';
    let activeHoverScope = null;
    const clearPhraseHover = () => {
      if (activeHoverScope) {
        activeHoverScope.querySelectorAll('.ebi-phrase-hover').forEach(el => el.classList.remove('ebi-phrase-hover'));
      }
      activeHoverGrp = '';
      activeHoverScope = null;
    };

    document.addEventListener('mouseover', (ev) => {
      const tok = ev.target && ev.target.closest ? ev.target.closest('.mk-word[data-ebi-pgrp]') : null;
      if (!tok) {
        if (activeHoverGrp) clearPhraseHover();
        return;
      }
      if (tok.closest('.ebi-pane-reading-mode')) {
        if (activeHoverGrp) clearPhraseHover();
        return;
      }
      const grp = tok.getAttribute('data-ebi-pgrp') || '';
      const scope = tok.closest('.st-canvas-box') || document;
      if (grp === activeHoverGrp && scope === activeHoverScope) return;
      clearPhraseHover();
      if (!grp) return;
      activeHoverGrp = grp;
      activeHoverScope = scope;
      scope.querySelectorAll(`.mk-word[data-ebi-pgrp="${CSS.escape ? CSS.escape(grp) : grp}"]`).forEach(el => {
        el.classList.add('ebi-phrase-hover');
      });
    }, true);

    document.addEventListener('mouseout', (ev) => {
      if (!activeHoverGrp) return;
      const toTok = ev.relatedTarget && ev.relatedTarget.closest ? ev.relatedTarget.closest('.mk-word[data-ebi-pgrp]') : null;
      if (!toTok || toTok.getAttribute('data-ebi-pgrp') !== activeHoverGrp) {
        clearPhraseHover();
      }
    }, true);
  }

  function setPanePref(slot, key, value) {
    const pp = getPanePrefs(slot);
    if (key === 'fontSize') {
      const n = parseInt(value, 10) || 0;
      pp.fontSize = (n >= 13 && n <= 24) ? n : 0;
    } else {
      pp[key] = Boolean(value);
    }
    saveDesk();
    applyPaneVisualPrefs(slot);
    if (openSettingsSlot === slot) renderPaneSettingsPopover(slot);
    scheduleAllSvgRedraw();
  }

  function resetPanePrefs(slot) {
    desk.panePrefs[slot] = DEFAULT_PANE_PREFS();
    saveDesk();
    applyPaneVisualPrefs(slot);
    if (openSettingsSlot === slot) renderPaneSettingsPopover(slot);
    scheduleAllSvgRedraw();
  }

  function getStudioApiForTab(tabId) {
    const map = {
      'mesa-morfologia': window.MorphologyStudio,
      'mesa-markup': window.MarkupStudio,
      'mesa-herramientas': window.PhrasingStudio,
      'mesa-arcing': window.ArcingStudio,
      'mesa-diagramming': window.DiagrammingStudio,
      'mesa-compendio': window.CompendiumStudio
    };
    return map[tabId] || null;
  }

  function runPaneAction(slot, action) {
    const tabId = slot === 'right' ? desk.rightTab : desk.leftTab;
    const api = getStudioApiForTab(tabId);
    focusSlot(slot);
    closePaneSettings();
    if (action === 'undo') {
      if (api && typeof api.undo === 'function') api.undo();
    } else if (action === 'export') {
      if (window.EBIStudiesStore && typeof window.EBIStudiesStore.triggerActiveModuleExport === 'function') {
        window.EBIStudiesStore.triggerActiveModuleExport();
      }
    } else if (action === 'zen') {
      if (window.EBIWorkspacePanels && typeof window.EBIWorkspacePanels.toggleZenMode === 'function') {
        window.EBIWorkspacePanels.toggleZenMode();
      }
    } else if (action === 'split') {
      toggleLayoutMode();
    } else if (action === 'swap') {
      swapPanes();
    }
  }

  function closePaneSettings() {
    openSettingsSlot = null;
    const pop = document.getElementById('ebiPaneSettingsPopover');
    if (pop && pop.parentNode) pop.parentNode.removeChild(pop);
    document.querySelectorAll('.ebi-pane-title-btn.is-open').forEach(b => b.classList.remove('is-open'));
  }

  function togglePaneSettings(slot, ev) {
    if (ev) ev.stopPropagation();
    const wasSame = openSettingsSlot === slot;
    closePaneSettings();
    if (wasSame) return;
    openSettingsSlot = slot;
    renderPaneSettingsPopover(slot);
  }

  function renderPaneSettingsPopover(slot) {
    const anchor = document.getElementById(slot === 'right' ? 'ebiPaneTitleBtnRight' : 'ebiPaneTitleBtnLeft');
    if (!anchor) return;
    anchor.classList.add('is-open');

    let pop = document.getElementById('ebiPaneSettingsPopover');
    if (!pop) {
      pop = document.createElement('div');
      pop.id = 'ebiPaneSettingsPopover';
      pop.className = 'ebi-pane-pop';
      pop.addEventListener('click', e => e.stopPropagation());
      document.body.appendChild(pop);
    }

    const tabId = slot === 'right' ? desk.rightTab : desk.leftTab;
    const mod = MOD_MAP[tabId] || MODULES[0];
    const pp = getPanePrefs(slot);
    const curFont = pp.fontSize || 17;
    const isSplit = desk.layout === 'split';
    const api = getStudioApiForTab(tabId);
    const hasUndo = Boolean(api && typeof api.undo === 'function');

    pop.innerHTML = `
      <div class="ebi-pp-head">
        <div>
          <div class="ebi-pp-kicker">Ajustes del Panel ${slot === 'right' ? 'Derecho' : 'Izquierdo'}</div>
          <div class="ebi-pp-title">${esc(mod.label)}</div>
        </div>
        <button type="button" class="ebi-pp-close" onclick="EBIBiblearcDesk.closePaneSettings()">✕</button>
      </div>
      <div class="ebi-pp-grid">
        <div class="ebi-pp-col">
          <div class="ebi-pp-sec-lbl">Visualización</div>
          <div class="ebi-pp-slider-row">
            <div class="ebi-pp-slider-head">
              <span>Tamaño de texto</span>
              <strong>${pp.fontSize ? `${pp.fontSize}px` : 'Global'}</strong>
            </div>
            <div style="display:flex;align-items:center;gap:6px;">
              <input type="range" min="13" max="24" step="1" value="${curFont}" class="ebi-pp-range"
                     oninput="EBIBiblearcDesk.setPanePref('${slot}', 'fontSize', this.value)" />
              ${pp.fontSize ? `<button type="button" class="ebi-br-mini" onclick="EBIBiblearcDesk.setPanePref('${slot}', 'fontSize', 0)" title="Volver al tamaño global">↺</button>` : ''}
            </div>
          </div>

          <label class="ebi-pp-chk">
            <input type="checkbox" ${pp.editing ? 'checked' : ''} onchange="EBIBiblearcDesk.setPanePref('${slot}', 'editing', this.checked)" />
            <span>Modo Edición (barra de pinceles)</span>
          </label>
          <label class="ebi-pp-chk">
            <input type="checkbox" ${!pp.hideVerseNums ? 'checked' : ''} onchange="EBIBiblearcDesk.setPanePref('${slot}', 'hideVerseNums', !this.checked)" />
            <span>Mostrar números de versículo</span>
          </label>
          <label class="ebi-pp-chk">
            <input type="checkbox" ${!pp.hideArrows ? 'checked' : ''} onchange="EBIBiblearcDesk.setPanePref('${slot}', 'hideArrows', !this.checked)" />
            <span>Mostrar flechas SVG</span>
          </label>
          <label class="ebi-pp-chk">
            <input type="checkbox" ${!pp.hideMarks ? 'checked' : ''} onchange="EBIBiblearcDesk.setPanePref('${slot}', 'hideMarks', !this.checked)" />
            <span>Mostrar colores y marcas</span>
          </label>
          <label class="ebi-pp-chk">
            <input type="checkbox" ${!pp.hideBottomCards ? 'checked' : ''} onchange="EBIBiblearcDesk.setPanePref('${slot}', 'hideBottomCards', !this.checked)" />
            <span>Mostrar Registro y Cuaderno</span>
          </label>
        </div>

        <div class="ebi-pp-col ebi-pp-actions-col">
          <div class="ebi-pp-sec-lbl">Acciones</div>
          ${hasUndo ? `<button type="button" class="ebi-pp-act-btn" onclick="EBIBiblearcDesk.runPaneAction('${slot}', 'undo')">↶ Deshacer cambio</button>` : ''}
          <button type="button" class="ebi-pp-act-btn" onclick="EBIBiblearcDesk.runPaneAction('${slot}', 'export')">⬇ Exportar módulo…</button>
          <button type="button" class="ebi-pp-act-btn" onclick="EBIBiblearcDesk.runPaneAction('${slot}', 'split')">${isSplit ? '▢ Volver a 1 Panel' : '◫ Dividir en 2 Paneles'}</button>
          ${isSplit ? `<button type="button" class="ebi-pp-act-btn" onclick="EBIBiblearcDesk.runPaneAction('${slot}', 'swap')">⇄ Intercambiar lados</button>` : ''}
          <button type="button" class="ebi-pp-act-btn" onclick="EBIBiblearcDesk.runPaneAction('${slot}', 'zen')">⛶ Modo Zen (Alt+Z)</button>
          <div class="ebi-pp-sep"></div>
          <button type="button" class="ebi-pp-act-btn subtle" onclick="EBIBiblearcDesk.resetPanePrefs('${slot}')">↺ Restablecer vista</button>
        </div>
      </div>
    `;

    const r = anchor.getBoundingClientRect();
    const popW = Math.min(430, window.innerWidth - 20);
    pop.style.width = `${popW}px`;
    const left = Math.max(10, Math.min(window.innerWidth - popW - 10, r.left));
    const top = Math.min(window.innerHeight - 310, r.bottom + 6);
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(Math.max(54, top))}px`;
  }

  // ==========================================================================
  // 2C. FASE 3 — FRANJA DE PROGRESO + ANCLAS EN COMPENDIO & AUTO-COMPACTO FLECHAS
  // ==========================================================================
  function enhanceCompendiumBar() {
    const mount = document.getElementById('compendiumStudioMount');
    if (!mount) return;
    const shell = mount.querySelector('.st-shell');
    if (!shell) return;

    const getCount = (fn) => { try { return Boolean(fn()); } catch (e) { return false; } };
    const statusList = [
      { id: 'mesa-morfologia',   label: '1. Morfología',  ok: getCount(() => { const s = window.MorphologyStudio?.getState?.(); return s && (Object.keys(s.wordColors || {}).length > 0 || (s.arrows && s.arrows.length > 0) || (s.summaryNote && s.summaryNote.trim())); }) },
      { id: 'mesa-markup',       label: '2. Markup',      ok: getCount(() => { const s = window.MarkupStudio?.getState?.(); return s && (Object.keys(s.marks || {}).length > 0 || (s.findings && s.findings.length > 0) || (s.questions && s.questions.length > 0)); }) },
      { id: 'mesa-herramientas', label: '3. Fraseo',      ok: getCount(() => { const s = window.PhrasingStudio?.getState?.(); return s && ((s.lines && s.lines.length > 1) || (s.savor && s.savor.mainIdea && s.savor.mainIdea.trim())); }) },
      { id: 'mesa-arcing',       label: '4. Arcing',      ok: getCount(() => { const s = window.ArcingStudio?.getState?.(); return s && ((s.arcs && s.arcs.length > 0) || (s.mainSummary && s.mainSummary.trim())); }) },
      { id: 'mesa-diagramming',  label: '5. Diagramming', ok: getCount(() => { const s = window.DiagrammingStudio?.getState?.(); return s && ((s.nodes && s.nodes.length > 0) || (s.summaryNote && s.summaryNote.trim())); }) }
    ];

    const doneCnt = statusList.filter(x => x.ok).length;
    let strip = shell.querySelector('#ebiCompExecStrip');
    if (!strip) {
      strip = document.createElement('div');
      strip.id = 'ebiCompExecStrip';
      strip.className = 'ebi-comp-exec-strip';
      const header = shell.querySelector('.st-header, .st-exec-header');
      if (header && header.parentElement === shell) {
        header.insertAdjacentElement('afterend', strip);
      } else {
        shell.insertBefore(strip, shell.firstChild);
      }
    }

    strip.innerHTML = `
      <div class="ebi-comp-status-row">
        <span class="ebi-comp-prog-lbl">Progreso de Exégesis (${doneCnt}/5):</span>
        <div class="ebi-comp-chips">
          ${statusList.map(m => `
            <button type="button" class="ebi-comp-chip ${m.ok ? 'done' : 'pending'}"
                    onclick="EBIBiblearcDesk.openModule('${m.id}')"
                    title="${m.ok ? 'Módulo con avances · Clic para abrir' : 'Pendiente · Clic para trabajar en este módulo'}">
              <span>${m.ok ? '✓' : '○'}</span> ${esc(m.label)}
            </button>
          `).join('')}
        </div>
      </div>
      <div class="ebi-comp-anchors">
        <span class="ebi-comp-anc-lbl">Ir a:</span>
        <button type="button" class="ebi-comp-anc-btn" onclick="EBIBiblearcDesk.scrollCompendiumTo('resumen')">📋 Resumen</button>
        <button type="button" class="ebi-comp-anc-btn" onclick="EBIBiblearcDesk.scrollCompendiumTo('hallazgos')">📌 Hallazgos</button>
        <button type="button" class="ebi-comp-anc-btn" onclick="EBIBiblearcDesk.scrollCompendiumTo('bosquejo')">🗂️ Bosquejo</button>
        <button type="button" class="ebi-comp-anc-btn" onclick="EBIBiblearcDesk.scrollCompendiumTo('notas')">📝 Mis Notas</button>
      </div>
    `;
  }

  function scrollCompendiumTo(section) {
    const mount = document.getElementById('compendiumStudioMount');
    if (!mount) return;
    const patterns = {
      resumen: /síntesis|coherencia|resumen|idea central/i,
      hallazgos: /morfología|markup|hallazgos|fraseo|arcing/i,
      bosquejo: /bosquejo|outline|estructura/i,
      notas: /mi biblia|my bible|notas|saborear|aplicación/i
    };
    const re = patterns[section];
    if (!re) return;
    const heads = Array.from(mount.querySelectorAll('h3, h4, h5, .st-lbl, .cp-coh-lbl'));
    const hit = heads.find(el => re.test(el.textContent || ''));
    if (hit) hit.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function syncEmptyArrowsCompact() {
    document.querySelectorAll('#mesaInteractiva .ebi-btm-card[data-ebi-zone="arrows"]').forEach(card => {
      const chip = card.querySelector('.st-meta-chip');
      const txt = chip ? chip.textContent.trim() : '';
      const isEmpty = txt === '0' || /^0\s*\//.test(txt);
      card.classList.toggle('is-empty-arrows', isEmpty);
    });
  }

  // ==========================================================================
  // 3. DIVISORES ARRASTRABLES (REDIMENSIONAR PANELES EN VIVO)
  // ==========================================================================
  function initSplitters() {
    const stage = document.getElementById('ebiDeskStage');
    const splitters = [
      document.getElementById('ebiSplitterLeft'),
      document.getElementById('ebiSplitterRight')
    ].filter(Boolean);

    if (!stage || !splitters.length) return;

    splitters.forEach(sp => {
      sp.addEventListener('dblclick', () => {
        resetSplitRatio();
      });

      sp.addEventListener('mousedown', (ev) => {
        if (desk.layout !== 'split') return;
        ev.preventDefault();
        isDragging = true;
        document.body.classList.add('ebi-desk-resizing');
        const pL0 = document.getElementById('ebiPaneLeft');
        const pR0 = document.getElementById('ebiPaneRight');
        const startLeftX = pL0 ? pL0.getBoundingClientRect().left : stage.getBoundingClientRect().left;
        const combinedW = (pL0 ? pL0.getBoundingClientRect().width : 0) + (pR0 ? pR0.getBoundingClientRect().width : 0);

        const onMove = (moveEv) => {
          if (!isDragging) return;
          const totalW = combinedW > 220 ? combinedW : stage.getBoundingClientRect().width;
          if (totalW < 200) return;
          const relX = moveEv.clientX - startLeftX;
          const pct = Math.max(25, Math.min(75, (relX / totalW) * 100));
          desk.splitRatio = Math.round(pct * 10) / 10;
          const pL = document.getElementById('ebiPaneLeft');
          const pR = document.getElementById('ebiPaneRight');
          if (pL) pL.style.flex = `${desk.splitRatio} 1 0%`;
          if (pR) pR.style.flex = `${100 - desk.splitRatio} 1 0%`;
          scheduleAllSvgRedraw();
        };

        const onUp = () => {
          isDragging = false;
          document.body.classList.remove('ebi-desk-resizing');
          window.removeEventListener('mousemove', onMove);
          window.removeEventListener('mouseup', onUp);
          saveDesk();
          scheduleAllSvgRedraw();
        };

        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
      });
    });
  }

  // ==========================================================================
  // 4. SEPARACIÓN VENTANA PRINCIPAL (MESA) VS SEGUNDA VISTA (CURSOS Y MÉTODO)
  // ==========================================================================
  function syncMainViewUI() {
    const sec = document.body.dataset.activeSection || '';
    const inMesa = sec === 'mesaInteractiva';
    const inCourses = sec && sec !== 'mesaInteractiva' && sec !== 'configGeneral';

    if (inCourses) {
      desk.lastCourseSection = sec;
      saveDesk();
    }

    document.body.classList.toggle('ebi-desk-mesa-mode', inMesa);
    if (!inMesa) {
      sidebarOverlayInMesa = false;
      document.body.classList.remove('ebi-mesa-sidebar-open');
    }

    const btnMesa = document.getElementById('ebiBtnViewMesa');
    const btnCursos = document.getElementById('ebiBtnViewCursos');
    if (btnMesa) {
      btnMesa.classList.toggle('active', inMesa);
      btnMesa.setAttribute('aria-selected', inMesa ? 'true' : 'false');
    }
    if (btnCursos) {
      btnCursos.classList.toggle('active', !inMesa);
      btnCursos.setAttribute('aria-selected', !inMesa ? 'true' : 'false');
    }

    ensureCourseBackBanner(!inMesa && sec !== '');
    if (inMesa) scheduleAllSvgRedraw();
  }

  function ensureCourseBackBanner(show) {
    let bar = document.getElementById('ebiCoursesReturnBar');
    if (!show) {
      if (bar) bar.style.display = 'none';
      return;
    }
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'ebiCoursesReturnBar';
      bar.className = 'ebi-courses-return-bar';
      bar.innerHTML = `
        <button type="button" class="st-btn primary st-sm" onclick="EBIBiblearcDesk.openMesaView()">← Volver a mi Mesa de Trabajo</button>
        <span class="ebi-courses-return-hint">Estás en <strong>Cursos, Guías y Referencia</strong> · Tu estudio en la Mesa sigue intacto.</span>
      `;
      const container = document.querySelector('.container');
      if (container) container.insertBefore(bar, container.firstChild);
    }
    bar.style.display = 'flex';
  }

  function openMesaView() {
    sidebarOverlayInMesa = false;
    document.body.classList.remove('ebi-mesa-sidebar-open');
    if (typeof window.selectMainSection === 'function') {
      const navBtn = document.querySelector('.sidebar-nav-btn[data-target="mesaInteractiva"]');
      window.selectMainSection('mesaInteractiva', navBtn || undefined);
    }
    syncMainViewUI();
  }

  function openCoursesView() {
    const target = desk.lastCourseSection || 'paso1';
    if (typeof window.selectMainSection === 'function') {
      const navBtn = document.querySelector(`.sidebar-nav-btn[data-target="${target}"]`);
      window.selectMainSection(target, navBtn || undefined);
    }
    syncMainViewUI();
  }

  function hookGlobalNavigation() {
    // 1. Interceptar openSubTab para redirigir pestañas de 'mesa-tab' al escritorio multipanel
    if (typeof window.openSubTab === 'function' && !window.openSubTab._ebiDeskWrapped) {
      origOpenSubTab = window.openSubTab;
      const wrapped = function (evt, tabName, groupName) {
        if (groupName === 'mesa-tab' && MOD_MAP[tabName]) {
          openModule(tabName);
          return;
        }
        return origOpenSubTab.apply(this, arguments);
      };
      wrapped._ebiDeskWrapped = true;
      window.openSubTab = wrapped;
    }

    // 2. Interceptar clic en ≡ (sidebarToggleBtn) mientras estamos en Mesa para abrir/cerrar sidebar flotante
    const sbBtn = document.getElementById('sidebarToggleBtn');
    if (sbBtn && !sbBtn.dataset.ebiDeskBound) {
      sbBtn.dataset.ebiDeskBound = '1';
      sbBtn.addEventListener('click', (ev) => {
        if (document.body.classList.contains('ebi-desk-mesa-mode')) {
          ev.stopImmediatePropagation();
          sidebarOverlayInMesa = !sidebarOverlayInMesa;
          document.body.classList.toggle('ebi-mesa-sidebar-open', sidebarOverlayInMesa);
        }
      }, true);
    }

    // Cerrar sidebar flotante en Mesa al hacer clic fuera
    document.addEventListener('click', (ev) => {
      if (!sidebarOverlayInMesa) return;
      if (ev.target.closest('#appSidebar') || ev.target.closest('#sidebarToggleBtn')) return;
      sidebarOverlayInMesa = false;
      document.body.classList.remove('ebi-mesa-sidebar-open');
    });

    // 3. Observar data-active-section en <body> para sincronizar Mesa vs Cursos automáticamente
    const bodyObs = new MutationObserver(() => {
      syncMainViewUI();
    });
    bodyObs.observe(document.body, { attributes: true, attributeFilter: ['data-active-section'] });
  }

  function initPaneFocusAndResizeObservers() {
    const pL = document.getElementById('ebiPaneLeft');
    const pR = document.getElementById('ebiPaneRight');
    if (pL) pL.addEventListener('mousedown', () => focusSlot('left'));
    if (pR) pR.addEventListener('mousedown', () => focusSlot('right'));

    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(() => {
        scheduleAllSvgRedraw();
      });
      if (pL) ro.observe(pL);
      if (pR) ro.observe(pR);
    }
  }

  function init() {
    loadDesk();
    hookGlobalNavigation();
    initSplitters();
    initPaneFocusAndResizeObservers();
    applyDeskLayout();

    // Cerrar popover de ajustes de panel al hacer clic fuera o pulsar Escape
    document.addEventListener('click', (ev) => {
      if (openSettingsSlot && !ev.target.closest('#ebiPaneSettingsPopover') && !ev.target.closest('.ebi-pane-title-btn')) {
        closePaneSettings();
      }
    });
    initReadOnlyGuardAndPhraseHover();
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && openSettingsSlot) closePaneSettings();
      if (ev.altKey && !ev.ctrlKey && !ev.metaKey && (ev.key === 'e' || ev.key === 'E')) {
        const mesa = document.getElementById('mesaInteractiva');
        if (mesa && mesa.style.display !== 'none') {
          ev.preventDefault();
          togglePaneEditMode(desk.layout === 'split' ? desk.activeSlot : 'left', true);
        }
      }
    });

    // Observar Compendio y tarjetas de flechas vacías
    const compMount = document.getElementById('compendiumStudioMount');
    if (compMount) {
      const cObs = new MutationObserver(() => enhanceCompendiumBar());
      cObs.observe(compMount, { childList: true });
      setTimeout(enhanceCompendiumBar, 120);
    }
    const mkMount = document.getElementById('markupGuidedStudioMount');
    if (mkMount) {
      const aObs = new MutationObserver(() => setTimeout(syncEmptyArrowsCompact, 40));
      aObs.observe(mkMount, { childList: true });
      setTimeout(syncEmptyArrowsCompact, 140);
    }

    // Arrancar siempre en la Ventana Principal: Mesa de Trabajo (Cursos ocultos por defecto)
    setTimeout(() => {
      const curSec = document.body.dataset.activeSection || '';
      if (!curSec || curSec === 'paso1') {
        openMesaView();
      } else {
        syncMainViewUI();
      }
      applyDeskLayout();
    }, 30);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  return {
    openMesaView,
    openCoursesView,
    openModule,
    openInSlot,
    focusSlot,
    setLayoutMode,
    toggleLayoutMode,
    swapPanes,
    resetSplitRatio,
    toggleClassicTabs,
    togglePaneEditMode,
    isPaneReadOnly,
    isTabReadOnly,
    isActivePaneReadOnly,
    togglePaneSettings,
    closePaneSettings,
    setPanePref,
    resetPanePrefs,
    runPaneAction,
    scrollCompendiumTo,
    getState: () => Object.assign({}, desk),
    getActiveTabId
  };
})();
