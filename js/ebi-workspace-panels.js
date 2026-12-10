// ============================================================================
// CONTROLADOR UNIVERSAL DE PANELES DE LA MESA DE TRABAJO EBI
// Aplica a los 5 talleres (.st-shell / .st-workspace):
//   1. Morfología (9 Colores) · 2. Markup (7 Lentes) · 3. Fraseo DIALS
//   4. Arqueo / Arcing        · 5. Diagramming
//
// Capacidades:
//  - Panel Derecho (.st-side-col): 📌 Fijo | 👁️ Auto (flotante al acercar cursor) | ✕ Oculto
//  - Paneles Inferiores (Registro Vivo, Cuadernos, Resúmenes): 📌 Fijo | 👁️ Auto | ▾ Contraído
//    + plegado individual por tarjeta conservando el contador en vivo
//  - ⛶ Lienzo Completo (Modo Zen, atajo Alt+Z): despeja lateral e inferiores en 1 clic
//  - Recálculo automático de flechas SVG (DIALS) y arcos Bézier (Arcing) al expandir ancho
// ============================================================================
window.EBIWorkspacePanels = (function () {
  const PREF_KEY = 'ebi_workspace_panels_pref_v1';
  const STUDIO_MOUNT_IDS = [
    'morphologyGuidedStudioMount',
    'markupGuidedStudioMount',
    'phrasingGuidedStudioMount',
    'arcingGuidedStudioMount',
    'diagrammingStudioMount',
    'compendiumStudioMount'
  ];

  let prefs = {
    sideMode: 'pinned',      // 'pinned' | 'auto' | 'hidden'
    bottomMode: 'pinned',    // valor global por defecto ('pinned' | 'auto' | 'collapsed')
    zenMode: false,
    prevBeforeZen: null,     // { sideMode, bottomMode }
    collapsedCards: {},      // { [cardKey]: boolean } (independiente por tarjeta)
    cardModes: {}            // { [cardKey]: 'pinned' | 'auto' } (modo independiente por tarjeta)
  };

  let drawerOpen = false;
  let drawerCloseTimer = null;
  let ignoreAutoHoverUntil = 0;
  let autoPeekCardKey = null;
  let bottomCloseTimer = null;
  let isApplying = false;
  let openMoreMenuMountId = null;
  let mountObserver = null;
  let attrObserver = null;

  function setTextIfChanged(el, txt) {
    if (el && el.textContent !== txt) el.textContent = txt;
  }

  function setClassIfChanged(el, cls) {
    if (el && el.className !== cls) el.className = cls;
  }

  function flushObserverRecords() {
    try { if (mountObserver) mountObserver.takeRecords(); } catch (e) {}
    try { if (attrObserver) attrObserver.takeRecords(); } catch (e) {}
  }

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(PREF_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (['pinned', 'auto', 'hidden'].includes(parsed.sideMode)) prefs.sideMode = parsed.sideMode;
        if (['pinned', 'auto', 'collapsed'].includes(parsed.bottomMode)) prefs.bottomMode = parsed.bottomMode;
        if (typeof parsed.zenMode === 'boolean') prefs.zenMode = parsed.zenMode;
        if (parsed.prevBeforeZen && typeof parsed.prevBeforeZen === 'object') prefs.prevBeforeZen = parsed.prevBeforeZen;
        if (parsed.collapsedCards && typeof parsed.collapsedCards === 'object') prefs.collapsedCards = parsed.collapsedCards;
        if (parsed.cardModes && typeof parsed.cardModes === 'object') prefs.cardModes = parsed.cardModes;
      }
    } catch (e) {}
  }

  function savePrefs() {
    try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch (e) {}
  }

  function effectiveSideMode() {
    return prefs.zenMode ? 'hidden' : prefs.sideMode;
  }

  function effectiveBottomMode() {
    return prefs.zenMode ? 'collapsed' : prefs.bottomMode;
  }

  function effectiveCardMode(cardKey) {
    if (prefs.zenMode) return 'collapsed';
    const perCard = prefs.cardModes && prefs.cardModes[cardKey];
    if (perCard === 'pinned' || perCard === 'auto') return perCard;
    return prefs.bottomMode || 'pinned';
  }

  function redrawStudioArrows() {
    try {
      if (window.MorphologyStudio && typeof window.MorphologyStudio.drawMorphArrowsOverlay === 'function') {
        window.MorphologyStudio.drawMorphArrowsOverlay();
      }
      if (window.MarkupStudio && typeof window.MarkupStudio.drawMarkupArrowsOverlay === 'function') {
        window.MarkupStudio.drawMarkupArrowsOverlay();
      }
    } catch (e) {}
  }

  function scheduleSvgRefresh() {
    requestAnimationFrame(() => {
      try { window.dispatchEvent(new Event('resize')); } catch (e) {}
      redrawStudioArrows();
      setTimeout(() => {
        try { window.dispatchEvent(new Event('resize')); } catch (e) {}
        redrawStudioArrows();
      }, 240);
    });
  }

  function getActiveMount() {
    const activeTab = document.querySelector('#mesaInteractiva .mesa-tab-content.active');
    if (!activeTab) return null;
    for (const id of STUDIO_MOUNT_IDS) {
      const el = document.getElementById(id);
      if (el && activeTab.contains(el)) return el;
    }
    return null;
  }

  function isMesaVisible() {
    const mesa = document.getElementById('mesaInteractiva');
    return Boolean(mesa && mesa.style.display !== 'none' && getActiveMount());
  }

  // Detecta las tarjetas inferiores (debajo del lienzo principal) dentro de .st-main-col
  // Garantiza una clave única e independiente para cada tarjeta y asigna su zona visual semántica
  function findBottomCards(mainCol) {
    if (!mainCol) return [];
    const cards = [];
    const seenKeys = {};
    const children = Array.from(mainCol.children);
    let afterCanvas = false;

    children.forEach((child, idx) => {
      if (child.classList.contains('st-canvas-box') || child.id === 'dg-canvas-shell' || child.classList.contains('dg-canvas-shell')) {
        afterCanvas = true;
        return;
      }
      if (child.classList.contains('st-footer-nav')) return;

      const isExplicitBottom =
        child.classList.contains('mk-registry-card') ||
        child.classList.contains('mk-notebook') ||
        child.classList.contains('mk-ctx-summary-box');

      const isCardAfterCanvas = afterCanvas && child.classList.contains('st-card');

      if (isExplicitBottom || isCardAfterCanvas) {
        const h4El = child.querySelector('h4');
        const h4Txt = h4El ? h4El.textContent.trim() : '';
        let baseKey = 'summary_' + idx;
        let zone = 'summary';

        if (/conexiones\s+y\s+flechas/i.test(h4Txt)) {
          baseKey = 'arrows';
          zone = 'arrows';
        } else if (child.classList.contains('mk-notebook') || /cuaderno|síntesis|sintesis|saborear|resumen del punto principal/i.test(h4Txt)) {
          baseKey = 'notebook';
          zone = 'notebook';
        } else if (child.classList.contains('mk-ctx-summary-box')) {
          baseKey = child.classList.contains('before') ? 'ctx_before' : 'ctx_after';
          zone = 'context';
        } else if (child.classList.contains('mk-registry-card') || /registro\s+vivo|preguntas/i.test(h4Txt)) {
          baseKey = 'registry';
          zone = 'registry';
        }

        seenKeys[baseKey] = (seenKeys[baseKey] || 0) + 1;
        const key = seenKeys[baseKey] > 1 ? `${baseKey}_${seenKeys[baseKey]}` : baseKey;
        cards.push({ el: child, key, zone });
      }
    });
    return cards;
  }

  function extractCardTitleInfo(cardEl, fallbackLabel) {
    const h4 = cardEl.querySelector('h4');
    if (h4) {
      return { html: h4.innerHTML, text: h4.textContent.trim() };
    }
    const lbl = cardEl.querySelector('.mk-ctx-sum-lbl, .st-lbl, strong');
    if (lbl) {
      return { html: lbl.innerHTML, text: lbl.textContent.trim() };
    }
    return { html: fallbackLabel, text: fallbackLabel };
  }

  function isCardCollapsed(cardKey) {
    const cMode = effectiveCardMode(cardKey);
    if (cMode === 'collapsed') {
      return autoPeekCardKey !== cardKey;
    }
    if (cMode === 'auto') {
      return autoPeekCardKey !== cardKey;
    }
    // cMode === 'pinned' (estado de plegado 100% independiente por tarjeta)
    return Boolean(prefs.collapsedCards[cardKey]);
  }

  function decorateBottomCard(cardEl, cardKey, zone) {
    cardEl.classList.add('ebi-btm-card');
    cardEl.dataset.ebiCardKey = cardKey;
    if (zone) cardEl.dataset.ebiZone = zone;

    if (!cardEl.querySelector(':scope > .ebi-btm-bar')) {
      const info = extractCardTitleInfo(cardEl, 'Panel inferior');
      // Envolver los hijos actuales en .ebi-btm-body conservando sus nodos e inputs intactos
      const bodyWrap = document.createElement('div');
      bodyWrap.className = 'ebi-btm-body';
      while (cardEl.firstChild) {
        bodyWrap.appendChild(cardEl.firstChild);
      }

      const bar = document.createElement('div');
      bar.className = 'ebi-btm-bar';
      bar.innerHTML = `
        <div class="ebi-btm-bar-title" title="Clic para desplegar o contraer solo esta sección">
          <span class="ebi-btm-chevron">▾</span>
          <span class="ebi-btm-title-html">${info.html}</span>
        </div>
        <div class="ebi-btm-bar-actions" onclick="event.stopPropagation()">
          <button type="button" class="ebi-pctrl-btn" data-btm-act="pinned" title="📌 Fijar solo esta tarjeta abierta">📌 Fijo</button>
          <button type="button" class="ebi-pctrl-btn" data-btm-act="auto" title="👁️ Modo Auto solo en esta tarjeta: se recoge y se despliega al acercar el cursor">👁️ Auto</button>
          <button type="button" class="ebi-pctrl-btn" data-btm-act="toggle" title="Contraer o desplegar solo esta sección">▾</button>
        </div>
      `;

      bar.addEventListener('click', () => {
        toggleSingleBottomCard(cardKey);
      });
      bar.querySelector('[data-btm-act="pinned"]').addEventListener('click', () => setSingleCardMode(cardKey, 'pinned'));
      bar.querySelector('[data-btm-act="auto"]').addEventListener('click', () => setSingleCardMode(cardKey, 'auto'));
      bar.querySelector('[data-btm-act="toggle"]').addEventListener('click', () => toggleSingleBottomCard(cardKey));

      // Comportamiento Auto-desplegable independiente por hover y foco
      cardEl.addEventListener('mouseenter', () => {
        if (effectiveCardMode(cardKey) !== 'auto') return;
        clearTimeout(bottomCloseTimer);
        if (autoPeekCardKey !== cardKey) {
          autoPeekCardKey = cardKey;
          syncAllVisibleShells(false);
        }
      });

      cardEl.addEventListener('mouseleave', () => {
        if (effectiveCardMode(cardKey) !== 'auto') return;
        clearTimeout(bottomCloseTimer);
        bottomCloseTimer = setTimeout(() => {
          if (cardEl.contains(document.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/i.test(document.activeElement.tagName)) {
            return;
          }
          if (autoPeekCardKey === cardKey) {
            autoPeekCardKey = null;
            syncAllVisibleShells(false);
          }
        }, 260);
      });

      cardEl.addEventListener('focusin', () => {
        if (effectiveCardMode(cardKey) === 'auto' && autoPeekCardKey !== cardKey) {
          clearTimeout(bottomCloseTimer);
          autoPeekCardKey = cardKey;
          syncAllVisibleShells(false);
        }
      });

      cardEl.appendChild(bar);
      cardEl.appendChild(bodyWrap);
    }

    syncBottomCardState(cardEl, cardKey);
  }

  function syncBottomCardState(cardEl, cardKey) {
    const collapsed = isCardCollapsed(cardKey);
    const cMode = effectiveCardMode(cardKey);
    cardEl.classList.toggle('is-collapsed', collapsed);
    cardEl.classList.toggle('is-auto-mode', cMode === 'auto');

    const bar = cardEl.querySelector(':scope > .ebi-btm-bar');
    if (!bar) return;
    const chev = bar.querySelector('.ebi-btm-chevron');
    setTextIfChanged(chev, collapsed ? '▸' : '▾');

    // Mantener actualizado el título/contador cuando está contraída
    const bodyWrap = cardEl.querySelector(':scope > .ebi-btm-body');
    const titleSlot = bar.querySelector('.ebi-btm-title-html');
    if (bodyWrap && titleSlot) {
      const freshInfo = extractCardTitleInfo(bodyWrap, '');
      if (freshInfo.html && titleSlot.innerHTML !== freshInfo.html) {
        titleSlot.innerHTML = freshInfo.html;
      }
    }

    const btnPinned = bar.querySelector('[data-btm-act="pinned"]');
    const btnAuto = bar.querySelector('[data-btm-act="auto"]');
    const btnToggle = bar.querySelector('[data-btm-act="toggle"]');
    if (btnPinned) btnPinned.classList.toggle('active', cMode === 'pinned' && !collapsed);
    if (btnAuto) btnAuto.classList.toggle('active', cMode === 'auto');
    if (btnToggle) {
      setTextIfChanged(btnToggle, collapsed ? '▴ Desplegar' : '▾ Ocultar');
      const nextTitle = collapsed ? 'Desplegar solo esta sección inferior' : 'Contraer solo esta sección para ganar altura';
      if (btnToggle.title !== nextTitle) btnToggle.title = nextTitle;
    }
  }

  function decorateRightSide(sideCol) {
    if (!sideCol) return;
    if (!sideCol.querySelector(':scope > .ebi-side-pinbar')) {
      const pinBar = document.createElement('div');
      pinBar.className = 'ebi-side-pinbar';
      pinBar.innerHTML = `
        <span class="ebi-side-pinbar-lbl">Panel</span>
        <div class="ebi-side-pinbar-btns">
          <button type="button" class="ebi-pctrl-btn ebi-pin-acc-btn" data-acc-act="collapse" title="Contraer todas las secciones del panel" style="display:none;">⊟</button>
          <button type="button" class="ebi-pctrl-btn ebi-pin-acc-btn" data-acc-act="expand" title="Expandir todas las secciones del panel" style="display:none;">⊞</button>
          <button type="button" class="ebi-pctrl-btn" data-side-act="pinned" title="📌 Mantener fijo al lado del lienzo">📌 Fijo</button>
          <button type="button" class="ebi-pctrl-btn" data-side-act="auto" title="👁️ Ocultar automáticamente y desplegar al acercar el cursor a la pestaña derecha (lienzo al 100%)">👁️ Auto</button>
          <button type="button" class="ebi-pctrl-btn" data-side-act="hidden" title="✕ Ocultar panel lateral para usar toda la pantalla">✕</button>
        </div>
      `;
      pinBar.querySelector('[data-acc-act="collapse"]').addEventListener('click', () => {
        const accRoot = sideCol.querySelector('.ebi-side-acc-root');
        const sid = accRoot ? accRoot.id.replace('ebi-side-acc-root-', '') : '';
        if (sid && window.EBIConcordance && typeof window.EBIConcordance.setAllAccordions === 'function') {
          window.EBIConcordance.setAllAccordions(sid, false);
        }
      });
      pinBar.querySelector('[data-acc-act="expand"]').addEventListener('click', () => {
        const accRoot = sideCol.querySelector('.ebi-side-acc-root');
        const sid = accRoot ? accRoot.id.replace('ebi-side-acc-root-', '') : '';
        if (sid && window.EBIConcordance && typeof window.EBIConcordance.setAllAccordions === 'function') {
          window.EBIConcordance.setAllAccordions(sid, true);
        }
      });
      pinBar.querySelector('[data-side-act="pinned"]').addEventListener('click', () => setSideMode('pinned'));
      pinBar.querySelector('[data-side-act="auto"]').addEventListener('click', () => {
        drawerOpen = false;
        ignoreAutoHoverUntil = Date.now() + 480;
        setSideMode('auto');
      });
      pinBar.querySelector('[data-side-act="hidden"]').addEventListener('click', () => {
        drawerOpen = false;
        ignoreAutoHoverUntil = Date.now() + 480;
        setSideMode('hidden');
      });

      sideCol.insertBefore(pinBar, sideCol.firstChild);

      sideCol.addEventListener('mouseenter', () => {
        clearTimeout(drawerCloseTimer);
      });

      sideCol.addEventListener('mouseleave', () => {
        if (effectiveSideMode() !== 'auto') return;
        clearTimeout(drawerCloseTimer);
        drawerCloseTimer = setTimeout(() => {
          const active = document.activeElement;
          if (active && sideCol.contains(active) && /^(INPUT|TEXTAREA|SELECT)$/i.test(active.tagName)) {
            return;
          }
          drawerOpen = false;
          syncAllVisibleShells(true);
        }, 280);
      });
    }

    const sMode = effectiveSideMode();
    const bPin = sideCol.querySelector('[data-side-act="pinned"]');
    const bAuto = sideCol.querySelector('[data-side-act="auto"]');
    const bHid = sideCol.querySelector('[data-side-act="hidden"]');
    if (bPin) bPin.classList.toggle('active', sMode === 'pinned');
    if (bAuto) bAuto.classList.toggle('active', sMode === 'auto');
    if (bHid) bHid.classList.toggle('active', sMode === 'hidden');
    const hasAccRoot = Boolean(sideCol.querySelector('.ebi-side-acc-root'));
    sideCol.querySelectorAll('.ebi-pin-acc-btn').forEach(btn => {
      btn.style.display = hasAccRoot ? 'inline-flex' : 'none';
    });
  }

  function decorateTopToolbar(shell, hasBottomCards) {
    const topControls = shell.querySelector('.st-top-controls');
    if (!topControls) return;

    shell.classList.add('ebi-compact-header');
    const hasSideCol = Boolean(shell.querySelector('.st-side-col'));
    const mountEl = shell.parentElement;
    const mountId = (mountEl && mountEl.id) || 'studio';

    // Mantener visibles en la barra SOLO lo mínimo esencial: ↶ Deshacer, ⛶ Zen (si hay paneles) y ⋯ Opciones ▾.
    // Agrupar Exportar, En navegador, Curso, IA, Paneles Lateral/Abajo y Borrar módulo en «⋯ Opciones ▾»
    // conservando intactos todos los botones originales y sus eventos onclick.
    let moreWrap = topControls.querySelector('.ebi-more-wrap');
    if (!moreWrap) {
      const existingChildren = Array.from(topControls.children);

      if (hasSideCol || hasBottomCards) {
        const zenBtn = document.createElement('button');
        zenBtn.type = 'button';
        zenBtn.className = 'st-btn secondary st-sm ebi-top-zen-btn';
        zenBtn.title = 'Modo Lienzo Completo (Alt+Z): oculta o restaura paneles laterales e inferiores en 1 clic';
        zenBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          toggleZenMode();
        });
        topControls.appendChild(zenBtn);
      }

      moreWrap = document.createElement('div');
      moreWrap.className = 'ebi-more-wrap';
      moreWrap.innerHTML = `
        <button type="button" class="st-btn secondary st-sm ebi-more-btn" aria-haspopup="true" aria-expanded="false" title="Exportar, Paneles, Curso, Guardados, IA y Borrar módulo">⋯ Opciones ▾</button>
        <div class="ebi-more-menu" role="menu">
          <div class="ebi-more-sec-lbl">Acciones del Módulo</div>
          <div class="ebi-more-slot-main"></div>
          <div class="ebi-more-sep ebi-more-layout-sep" style="${(hasSideCol || hasBottomCards) ? '' : 'display:none;'}"></div>
          <div class="ebi-more-sec-lbl ebi-more-layout-lbl" style="${(hasSideCol || hasBottomCards) ? '' : 'display:none;'}">Diseño de Paneles</div>
          <div class="ebi-more-slot-layout" style="${(hasSideCol || hasBottomCards) ? '' : 'display:none;'}">
            <button type="button" class="st-btn secondary st-sm ebi-top-side-btn" title="Cambiar modo del panel derecho (📌 Fijo → 👁️ Auto → ✕ Oculto)"></button>
            <button type="button" class="st-btn secondary st-sm ebi-top-btm-btn" title="Cambiar modo de paneles inferiores (📌 Fijo → 👁️ Auto → ▾ Oculto)"></button>
          </div>
          <div class="ebi-more-sep ebi-more-danger-sep" style="display:none;"></div>
          <div class="ebi-more-slot-danger"></div>
        </div>
      `;

      const mainSlot = moreWrap.querySelector('.ebi-more-slot-main');
      const dangerSlot = moreWrap.querySelector('.ebi-more-slot-danger');
      const dangerSep = moreWrap.querySelector('.ebi-more-danger-sep');

      existingChildren.forEach(node => {
        if (node.classList.contains('st-icon-btn')) {
          return; // ↶ Deshacer permanece siempre visible a mano
        }
        if (node.classList.contains('mesa-danger-btn')) {
          dangerSlot.appendChild(node);
          if (dangerSep) dangerSep.style.display = '';
        } else {
          mainSlot.appendChild(node);
        }
      });

      moreWrap.querySelector('.ebi-top-side-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        openMoreMenuMountId = mountId;
        cycleSideMode();
      });
      moreWrap.querySelector('.ebi-top-btm-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        openMoreMenuMountId = mountId;
        cycleBottomMode();
      });
      moreWrap.querySelector('.ebi-more-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        openMoreMenuMountId = (openMoreMenuMountId === mountId) ? null : mountId;
        syncMoreMenuState(topControls, mountId);
      });
      moreWrap.querySelector('.ebi-more-menu').addEventListener('click', (e) => {
        e.stopPropagation();
        // Cerrar el desplegable automáticamente al ejecutar una acción final (manteniéndolo abierto para Exportar ▾ y Paneles)
        if (e.target.closest('.ebi-more-slot-danger button, .ebi-more-slot-main > button, .ebi-more-menu .st-dropdown-menu button')) {
          setTimeout(closeAllMoreMenus, 0);
        }
      });

      topControls.appendChild(moreWrap);
    }

    // Si se abrió el submenú Exportar (incluyendo desde el botón Exportar superior),
    // mantener abierto «⋯ Opciones» para mostrar los formatos de exportación en línea.
    if (moreWrap.querySelector('.st-dropdown.open')) {
      openMoreMenuMountId = mountId;
    }

    const sMode = effectiveSideMode();
    const bMode = effectiveBottomMode();
    const sideBtn = moreWrap.querySelector('.ebi-top-side-btn');
    const btmBtn = moreWrap.querySelector('.ebi-top-btm-btn');
    const zenBtn = topControls.querySelector('.ebi-top-zen-btn');

    if (sideBtn) {
      const nextSideDisp = hasSideCol ? '' : 'none';
      if (sideBtn.style.display !== nextSideDisp) sideBtn.style.display = nextSideDisp;
      const sideMeta = {
        pinned: { txt: '📌 Panel Lateral: Fijo', cls: '' },
        auto:   { txt: '👁️ Panel Lateral: Auto', cls: 'is-auto' },
        hidden: { txt: '▢ Panel Lateral: Oculto', cls: 'is-compact' }
      }[sMode];
      setTextIfChanged(sideBtn, sideMeta.txt);
      setClassIfChanged(sideBtn, `st-btn secondary st-sm ebi-top-side-btn ${sideMeta.cls}`.trim());
    }

    if (btmBtn) {
      const nextDisp = hasBottomCards ? '' : 'none';
      if (btmBtn.style.display !== nextDisp) btmBtn.style.display = nextDisp;
      const btmMeta = {
        pinned:    { txt: '📌 Panel Inferior: Fijo', cls: '' },
        auto:      { txt: '👁️ Panel Inferior: Auto', cls: 'is-auto' },
        collapsed: { txt: '▭ Panel Inferior: Oculto', cls: 'is-compact' }
      }[bMode];
      setTextIfChanged(btmBtn, btmMeta.txt);
      setClassIfChanged(btmBtn, `st-btn secondary st-sm ebi-top-btm-btn ${btmMeta.cls}`.trim());
    }

    if (zenBtn) {
      setTextIfChanged(zenBtn, prefs.zenMode ? '⛶ Salir Zen' : '⛶ Lienzo');
      zenBtn.classList.toggle('is-zen-on', prefs.zenMode);
    }

    syncMoreMenuState(topControls, mountId);
  }

  function syncMoreMenuState(topControls, mountId) {
    const moreWrap = topControls.querySelector('.ebi-more-wrap');
    if (!moreWrap) return;
    const isOpen = openMoreMenuMountId === mountId;
    moreWrap.classList.toggle('open', isOpen);
    const btn = moreWrap.querySelector('.ebi-more-btn');
    if (btn) btn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  }

  function closeAllMoreMenus() {
    if (!openMoreMenuMountId) return;
    openMoreMenuMountId = null;
    document.querySelectorAll('.ebi-more-wrap.open').forEach(w => {
      w.classList.remove('open');
      const b = w.querySelector('.ebi-more-btn');
      if (b) b.setAttribute('aria-expanded', 'false');
    });
  }

  function bindCanvasFocusReturn(mainCol) {
    if (!mainCol || mainCol.dataset.ebiCanvasBound === '1') return;
    mainCol.dataset.ebiCanvasBound = '1';
    mainCol.addEventListener('mousedown', (ev) => {
      const inCanvas = ev.target.closest('.st-canvas-box, #dg-canvas-shell');
      if (!inCanvas) return;
      if (autoPeekCardKey) {
        autoPeekCardKey = null;
        syncAllVisibleShells(false);
      }
      if (effectiveSideMode() !== 'pinned' && drawerOpen) {
        drawerOpen = false;
        syncAllVisibleShells(true);
      }
    });
  }

  function ensureWorkspaceRail(workspace) {
    if (!workspace) return null;
    let rail = workspace.querySelector(':scope > .ebi-side-rail');
    if (!rail) {
      rail = document.createElement('button');
      rail.type = 'button';
      rail.className = 'ebi-side-rail';
      rail.setAttribute('aria-label', 'Desplegar panel lateral dentro del módulo');
      rail.innerHTML = `
        <span class="ebi-reh-arrow">‹</span>
        <span class="ebi-reh-text">Guía · Léxico</span>
        <span class="ebi-reh-badge">Auto</span>
      `;

      rail.addEventListener('mouseenter', () => {
        if (effectiveSideMode() !== 'auto') return;
        if (Date.now() < ignoreAutoHoverUntil) return;
        clearTimeout(drawerCloseTimer);
        if (!drawerOpen) {
          drawerOpen = true;
          syncAllVisibleShells(true);
        }
      });

      rail.addEventListener('click', () => {
        clearTimeout(drawerCloseTimer);
        drawerOpen = !drawerOpen;
        syncAllVisibleShells(true);
      });

      workspace.appendChild(rail);
    }

    const sMode = effectiveSideMode();
    const badge = rail.querySelector('.ebi-reh-badge');
    setTextIfChanged(badge, sMode === 'auto' ? 'Auto' : 'Abrir');
    const nextTitle = sMode === 'auto'
      ? 'Acerca el cursor o haz clic para desplegar el panel lateral dentro del módulo'
      : 'Haz clic para desplegar el panel lateral dentro del módulo';
    if (rail.title !== nextTitle) rail.title = nextTitle;
    return rail;
  }

  function enhanceShell(shell) {
    if (!shell) return;
    isApplying = true;
    try {
      const workspace = shell.querySelector('.st-workspace');
      const mainCol = workspace ? workspace.querySelector('.st-main-col') : null;
      const sideCol = workspace ? workspace.querySelector('.st-side-col') : null;

      const bottomCards = findBottomCards(mainCol);
      bottomCards.forEach(({ el, key, zone }) => decorateBottomCard(el, key, zone));

      decorateRightSide(sideCol);
      if (sideCol) ensureWorkspaceRail(workspace);
      decorateTopToolbar(shell, bottomCards.length > 0);
      bindCanvasFocusReturn(mainCol);

      const sMode = effectiveSideMode();
      shell.classList.toggle('ebi-zen-active', Boolean(prefs.zenMode));
      if (workspace) {
        workspace.classList.toggle('ebi-side-pinned', sMode === 'pinned');
        workspace.classList.toggle('ebi-side-auto', sMode === 'auto');
        workspace.classList.toggle('ebi-side-hidden', sMode === 'hidden');
        workspace.classList.toggle('ebi-drawer-open', sMode !== 'pinned' && drawerOpen);
      }
    } finally {
      flushObserverRecords();
      isApplying = false;
    }
  }

  function syncAllVisibleShells(withResize) {
    STUDIO_MOUNT_IDS.forEach(id => {
      const mount = document.getElementById(id);
      const shell = mount ? mount.querySelector('.st-shell') : null;
      if (shell) enhanceShell(shell);
    });
    if (withResize) scheduleSvgRefresh();
  }

  // ==========================================================================
  // ACCIONES PÚBLICAS DE USUARIO
  // ==========================================================================
  function setSideMode(mode) {
    if (!['pinned', 'auto', 'hidden'].includes(mode)) return;
    if (prefs.zenMode) prefs.zenMode = false;
    prefs.sideMode = mode;
    if (mode === 'pinned') drawerOpen = false;
    savePrefs();
    syncAllVisibleShells(true);
  }

  function cycleSideMode() {
    const cur = effectiveSideMode();
    const next = cur === 'pinned' ? 'auto' : (cur === 'auto' ? 'hidden' : 'pinned');
    drawerOpen = false;
    ignoreAutoHoverUntil = Date.now() + 480;
    setSideMode(next);
  }

  function setSingleCardMode(cardKey, mode) {
    if (!cardKey || !['pinned', 'auto'].includes(mode)) return;
    if (prefs.zenMode) prefs.zenMode = false;
    if (!prefs.cardModes || typeof prefs.cardModes !== 'object') prefs.cardModes = {};
    prefs.cardModes[cardKey] = mode;
    if (mode === 'pinned') {
      prefs.collapsedCards[cardKey] = false;
      if (autoPeekCardKey === cardKey) autoPeekCardKey = null;
    } else if (mode === 'auto') {
      delete prefs.collapsedCards[cardKey];
      if (autoPeekCardKey === cardKey) autoPeekCardKey = null;
    }
    savePrefs();
    syncAllVisibleShells(false);
  }

  function setBottomMode(mode, focusCardKey) {
    if (!['pinned', 'auto', 'collapsed'].includes(mode)) return;
    if (prefs.zenMode) prefs.zenMode = false;
    prefs.bottomMode = mode;
    // Cambio global desde «⋯ Opciones ▾»: alinea todas las tarjetas al modo elegido
    prefs.cardModes = {};
    if (mode === 'pinned') {
      if (focusCardKey) delete prefs.collapsedCards[focusCardKey];
      else prefs.collapsedCards = {};
      autoPeekCardKey = null;
    } else if (mode === 'collapsed') {
      autoPeekCardKey = null;
    }
    savePrefs();
    syncAllVisibleShells(false);
  }

  function cycleBottomMode() {
    const cur = effectiveBottomMode();
    const next = cur === 'pinned' ? 'auto' : (cur === 'auto' ? 'collapsed' : 'pinned');
    setBottomMode(next);
  }

  function toggleSingleBottomCard(cardKey) {
    const cMode = effectiveCardMode(cardKey);
    if (cMode === 'auto') {
      // Si el usuario hace clic explícito en Desplegar/Ocultar sobre una tarjeta en Auto,
      // abrirla o cerrarla de forma independiente sin mover las demás
      autoPeekCardKey = (autoPeekCardKey === cardKey) ? null : cardKey;
      syncAllVisibleShells(false);
      return;
    }
    if (cMode === 'collapsed') {
      autoPeekCardKey = (autoPeekCardKey === cardKey) ? null : cardKey;
      syncAllVisibleShells(false);
      return;
    }
    prefs.collapsedCards[cardKey] = !prefs.collapsedCards[cardKey];
    savePrefs();
    syncAllVisibleShells(false);
  }

  function toggleZenMode() {
    if (!prefs.zenMode) {
      prefs.prevBeforeZen = { sideMode: prefs.sideMode, bottomMode: prefs.bottomMode };
      prefs.zenMode = true;
      drawerOpen = false;
      autoPeekCardKey = null;
    } else {
      prefs.zenMode = false;
      if (prefs.prevBeforeZen) {
        prefs.sideMode = prefs.prevBeforeZen.sideMode || 'pinned';
        prefs.bottomMode = prefs.prevBeforeZen.bottomMode || 'pinned';
      }
    }
    savePrefs();
    if (window.EBISideRailPro && typeof window.EBISideRailPro.setZenHidden === 'function') {
      window.EBISideRailPro.setZenHidden(prefs.zenMode);
    }
    syncAllVisibleShells(true);
  }

  function initObservers() {
    loadPrefs();

    // IMPORTANTE: Observar SOLO childList DIRECTO en cada contenedor mount (sin subtree:true)
    // para que las decoraciones internas dentro de .st-shell JAMÁS puedan disparar bucles.
    mountObserver = new MutationObserver((mutations) => {
      if (isApplying) return;
      const touchedMounts = new Set();
      for (const m of mutations) {
        if (m.target && STUDIO_MOUNT_IDS.includes(m.target.id)) {
          touchedMounts.add(m.target);
        }
      }
      if (!touchedMounts.size) return;
      touchedMounts.forEach(mount => {
        const shell = mount.querySelector('.st-shell');
        if (shell) enhanceShell(shell);
      });
    });

    STUDIO_MOUNT_IDS.forEach(id => {
      const mount = document.getElementById(id);
      if (mount) mountObserver.observe(mount, { childList: true });
    });

    // Observar SOLO atributos directos de #mesaInteractiva y de cada .mesa-tab-content (sin subtree:true)
    attrObserver = new MutationObserver(() => {
      if (isApplying) return;
      drawerOpen = false;
      syncAllVisibleShells(true);
    });
    const mesaSection = document.getElementById('mesaInteractiva');
    if (mesaSection) {
      attrObserver.observe(mesaSection, { attributes: true, attributeFilter: ['style', 'class'] });
      mesaSection.querySelectorAll('.mesa-tab-content').forEach(tabEl => {
        attrObserver.observe(tabEl, { attributes: true, attributeFilter: ['class', 'style'] });
      });
    }

    // Atajo global Alt+Z para Lienzo Completo (Modo Zen) y Escape para cerrar cajón flotante
    document.addEventListener('keydown', (ev) => {
      if (ev.altKey && (ev.key === 'z' || ev.key === 'Z')) {
        if (isMesaVisible()) {
          ev.preventDefault();
          toggleZenMode();
        }
      } else if (ev.key === 'Escape') {
        closeAllMoreMenus();
        if (drawerOpen && effectiveSideMode() !== 'pinned') {
          drawerOpen = false;
          syncAllVisibleShells(true);
        }
      }
    });
    document.addEventListener('click', (ev) => {
      if (openMoreMenuMountId && !ev.target.closest('.ebi-more-wrap')) {
        closeAllMoreMenus();
      }
    });

    syncAllVisibleShells(true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initObservers);
  } else {
    initObservers();
  }

  return {
    setSideMode,
    cycleSideMode,
    setBottomMode,
    setSingleCardMode,
    cycleBottomMode,
    toggleSingleBottomCard,
    toggleZenMode,
    refresh: () => syncAllVisibleShells(true),
    getPrefs: () => Object.assign({}, prefs)
  };
})();
