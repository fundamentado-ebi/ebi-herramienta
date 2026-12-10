// ============================================================================
// EBI UI PRO — FASE 1 + FASE 2 (INTERFAZ EJECUTIVA ESTILO BIBLEWORKS / THEWORD)
// - Menús compactos en la Mesa de Trabajo (Proyecto ▾, Exportar, Mesa ▾)
// - Barra de Pasaje colapsable + auto-ocultado en Pizarra Libre y Compendio
// - Comando rápido estilo BibleWorks (Col 1:13-23 o G3056 + Enter)
// - Compactación de barras de consejos (? Ayuda) preservando avisos dinámicos
// - Atajos de teclado de estudio (1-9 pinceles, 0 todos, F flecha, E borrador,
//   Ctrl+Z deshacer, Alt+P pasaje, ? atajos)
// - Tooltips instantáneos estilo theWord al pasar el cursor sobre Strong/Morf.
// ============================================================================
window.EBIUIPro = (function () {
  'use strict';

  const PBAR_PREF_KEY = 'ebi_passage_bar_collapsed_v1';
  const AUTO_HIDE_PBAR_TABS = new Set(['mesa-pizarra', 'mesa-compendio']);

  let passageBarCollapsed = false;
  let openDropName = null;
  let hoverEl = null;
  let hoverHideTimer = null;
  let activeHoverBadge = null;
  let hoverVisible = false;
  let hoverSuppressUntil = 0;
  let shortcutsModalOpen = false;
  let helpPopoverEl = null;

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normBookKey(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\./g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function loadPrefs() {
    try {
      const saved = localStorage.getItem(PBAR_PREF_KEY);
      if (saved === '1') passageBarCollapsed = true;
    } catch (e) {}
  }

  function savePrefs() {
    try {
      localStorage.setItem(PBAR_PREF_KEY, passageBarCollapsed ? '1' : '0');
    } catch (e) {}
  }

  // ==========================================================================
  // 1. MENÚS DESPLEGABLES DE LA BARRA SUPERIOR DE MESA (Proyecto ▾ / Mesa ▾)
  // ==========================================================================
  function closeMesaDrops() {
    openDropName = null;
    document.querySelectorAll('.mesa-drop-wrap.open').forEach(w => {
      w.classList.remove('open');
      const btn = w.querySelector('.mesa-drop-trigger');
      if (btn) btn.setAttribute('aria-expanded', 'false');
    });
  }

  function toggleMesaDrop(name, ev) {
    if (ev) ev.stopPropagation();
    const wasOpen = openDropName === name;
    closeMesaDrops();
    if (!wasOpen) {
      const wrap = document.querySelector(`.mesa-drop-wrap[data-mesa-drop="${name}"]`);
      if (wrap) {
        wrap.classList.add('open');
        const btn = wrap.querySelector('.mesa-drop-trigger');
        if (btn) btn.setAttribute('aria-expanded', 'true');
        openDropName = name;
      }
    }
  }

  // ==========================================================================
  // 2. BARRA DE PASAJE COLAPSABLE + AUTO-OCULTADO EN PIZARRA / COMPENDIO
  // ==========================================================================
  function getActiveMesaTabId() {
    const el = document.querySelector('#mesaInteractiva .mesa-tab-content.active');
    return el ? el.id : 'mesa-morfologia';
  }

  function isMesaVisible() {
    const mesa = document.getElementById('mesaInteractiva');
    return Boolean(mesa && mesa.style.display !== 'none');
  }

  function syncPassagePillText() {
    const pillTxt = document.getElementById('ebiPassagePillText');
    if (!pillTxt) return;
    const badgeLbl = document.getElementById('activePassageLabel');
    const verSel = document.getElementById('phrasingBibleVersion');
    const bookSel = document.getElementById('bibleBook');
    const chInp = document.getElementById('bibleChapter');
    const vsInp = document.getElementById('bibleVerseStart');
    const veInp = document.getElementById('bibleVerseEnd');

    let label = (badgeLbl && badgeLbl.textContent && badgeLbl.textContent.trim() !== '—')
      ? badgeLbl.textContent.trim()
      : '';

    if (!label && bookSel && bookSel.value) {
      const bName = bookSel.value.split('|')[0];
      const ch = (chInp && chInp.value) || '1';
      const vs = (vsInp && vsInp.value) || '1';
      const ve = (veInp && veInp.value) || vs;
      const ver = (verSel && verSel.value) || 'LBLA';
      label = `${bName} ${ch}:${vs === ve ? vs : `${vs}–${ve}`} (${ver})`;
    }
    pillTxt.textContent = label || 'Selector de pasaje';
  }

  function applyPassageBarVisibility() {
    const bar = document.getElementById('passageSelectorBar');
    const pill = document.getElementById('ebiPassageTogglePill');
    if (!bar) return;

    const tabId = (window.EBIBiblearcDesk && typeof window.EBIBiblearcDesk.getActiveTabId === 'function')
      ? window.EBIBiblearcDesk.getActiveTabId()
      : getActiveMesaTabId();
    const autoHidden = AUTO_HIDE_PBAR_TABS.has(tabId);
    const shouldHide = autoHidden || passageBarCollapsed;

    bar.classList.toggle('ebi-pbar-collapsed', shouldHide);
    if (pill) {
      pill.style.display = autoHidden ? 'none' : 'inline-flex';
      pill.classList.toggle('is-open', !passageBarCollapsed);
    }
    syncPassagePillText();
  }

  function togglePassageBar(forceOpen) {
    if (typeof forceOpen === 'boolean') {
      passageBarCollapsed = !forceOpen;
    } else {
      passageBarCollapsed = !passageBarCollapsed;
    }
    savePrefs();
    applyPassageBarVisibility();
    if (!passageBarCollapsed) {
      const qInp = document.getElementById('ebiQuickRefInput');
      if (qInp) setTimeout(() => qInp.focus(), 40);
    }
  }

  // ==========================================================================
  // 3. COMANDO RÁPIDO ESTILO BIBLEWORKS (Col 1:13-23 o G3056 + Enter)
  // ==========================================================================
  function resolveBookOptionValue(rawBook) {
    const sel = document.getElementById('bibleBook');
    if (!sel) return null;
    const target = normBookKey(rawBook);
    if (!target) return null;

    // 1. Intentar con el catálogo maestro de ExegesisBibleStore
    if (window.ExegesisBibleStore && typeof window.ExegesisBibleStore.resolveBookEntry === 'function') {
      const entry = window.ExegesisBibleStore.resolveBookEntry(rawBook);
      if (entry) {
        const dispNorm = normBookKey(entry.display);
        for (const opt of Array.from(sel.options)) {
          const optName = normBookKey(opt.value.split('|')[0]);
          if (optName === dispNorm) return opt.value;
        }
      }
    }

    // 2. Búsqueda directa en opciones del <select id="bibleBook">
    const opts = Array.from(sel.options);
    for (const opt of opts) {
      const parts = opt.value.split('|');
      const nameNorm = normBookKey(parts[0]);
      const abbrevNorm = normBookKey(parts[2] || '');
      if (nameNorm === target || abbrevNorm === target) return opt.value;
    }
    for (const opt of opts) {
      const nameNorm = normBookKey(opt.value.split('|')[0]);
      if (nameNorm.startsWith(target)) return opt.value;
    }
    return null;
  }

  function executeQuickCommand(rawInput) {
    const q = String(rawInput || '').trim();
    if (!q) return false;

    // Caso A: Código Strong (G3056, H7225, etc.)
    const strongMatch = q.toUpperCase().match(/^([HG])0*(\d{1,5})$/);
    if (strongMatch) {
      const normCode = strongMatch[1] + String(parseInt(strongMatch[2], 10));
      if (window.EBIConcordance && typeof window.EBIConcordance.openStrongCode === 'function') {
        window.EBIConcordance.openStrongCode(normCode);
        return true;
      }
    }

    // Caso B: Referencia bíblica (ej: "Col 1:13-23", "1 Co 13:1-8", "Sal 19:7", "Juan 3")
    const refMatch = q.match(/^([1-3]?\s*[A-Za-zÁÉÍÓÚáéíóúÑñ\.]+(?:\s+[A-Za-zÁÉÍÓÚáéíóúÑñ]+)?)\s+(\d{1,3})(?:\s*[:.,]\s*(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?)?(?:\s+([A-Za-z0-9]+))?$/);
    if (!refMatch) {
      if (window.EBIWorkspaceBridge && typeof window.EBIWorkspaceBridge.showToast === 'function') {
        window.EBIWorkspaceBridge.showToast('Formato rápido: «Col 1:13-23», «Jn 1:1» o Strong «G3056»');
      }
      return false;
    }

    const rawBook = refMatch[1].trim();
    const chap = parseInt(refMatch[2], 10) || 1;
    const vStart = refMatch[3] ? (parseInt(refMatch[3], 10) || 1) : 1;
    const vEnd = refMatch[4] ? (parseInt(refMatch[4], 10) || vStart) : (refMatch[3] ? vStart : 10);
    const optVer = refMatch[5] ? refMatch[5].toUpperCase() : '';

    const bookVal = resolveBookOptionValue(rawBook);
    if (!bookVal) {
      if (window.EBIWorkspaceBridge && typeof window.EBIWorkspaceBridge.showToast === 'function') {
        window.EBIWorkspaceBridge.showToast(`Libro no reconocido: «${rawBook}»`);
      }
      return false;
    }

    const verSel = document.getElementById('phrasingBibleVersion');
    const bookSel = document.getElementById('bibleBook');
    const chInp = document.getElementById('bibleChapter');
    const vsInp = document.getElementById('bibleVerseStart');
    const veInp = document.getElementById('bibleVerseEnd');
    const btnLoad = document.getElementById('btnLoadPassageText');

    if (optVer && verSel) {
      const hasVer = Array.from(verSel.options).some(o => o.value.toUpperCase() === optVer);
      if (hasVer) verSel.value = optVer;
    }
    if (bookSel) bookSel.value = bookVal;
    if (chInp) chInp.value = String(chap);
    if (vsInp) vsInp.value = String(vStart);
    if (veInp) veInp.value = String(vEnd >= vStart ? vEnd : vStart);

    if (btnLoad) btnLoad.click();
    syncPassagePillText();
    return true;
  }

  // ==========================================================================
  // 4. COMPACTAR BARRAS DE CONSEJOS (.st-canvas-toolbar -> BOTÓN ? AYUDA)
  // ==========================================================================
  function closeHelpPopover() {
    if (helpPopoverEl && helpPopoverEl.parentNode) {
      helpPopoverEl.parentNode.removeChild(helpPopoverEl);
    }
    helpPopoverEl = null;
  }

  function showHelpPopover(anchorBtn, htmlContent) {
    closeHelpPopover();
    const pop = document.createElement('div');
    pop.className = 'ebi-help-popover';
    pop.innerHTML = `<div class="ebi-help-pop-head"><span>💡 Guía rápida de este paso</span><button type="button" class="ebi-help-pop-close" aria-label="Cerrar">✕</button></div><div class="ebi-help-pop-body">${htmlContent}</div>`;
    document.body.appendChild(pop);
    helpPopoverEl = pop;
    pop.querySelector('.ebi-help-pop-close').addEventListener('click', closeHelpPopover);

    const rect = anchorBtn.getBoundingClientRect();
    const left = Math.min(window.innerWidth - 340, Math.max(12, rect.left));
    const top = Math.min(window.innerHeight - 160, rect.bottom + 6);
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
  }

  function enhanceCanvasToolbars() {
    document.querySelectorAll('#mesaInteractiva .st-canvas-toolbar').forEach(bar => {
      const tip = bar.querySelector('.st-canvas-tip');
      if (!tip || tip.dataset.ebiTipCompacted === '1') return;

      const txt = tip.textContent || '';
      // Si el tip muestra un estado dinámico importante (Modo Flecha o filtro activo), mantenerlo visible
      const isDynamicAlert = /Modo Flecha|Solo |Origen /i.test(txt);
      if (isDynamicAlert) {
        tip.dataset.ebiTipCompacted = '1';
        return;
      }

      const fullHtml = tip.innerHTML;
      const firstStrong = tip.querySelector('strong');
      const shortTitle = firstStrong ? firstStrong.textContent.trim().replace(/:$/, '') : 'Guía del paso';

      tip.dataset.ebiTipCompacted = '1';
      tip.classList.add('ebi-tip-compact');
      tip.innerHTML = `<span class="ebi-tip-short-lbl">${esc(shortTitle)}</span><button type="button" class="ebi-tip-help-btn" title="Ver instrucciones rápidas de este paso">? Ayuda</button>`;
      const btn = tip.querySelector('.ebi-tip-help-btn');
      if (btn) {
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          showHelpPopover(btn, fullHtml);
        });
      }
    });
  }

  // ==========================================================================
  // 5. TOOLTIPS FLOTANTES ESTILO THEWORD (STRONG & MORFOLOGÍA)
  // ==========================================================================
  function ensureHoverBox() {
    if (hoverEl && document.body.contains(hoverEl)) return hoverEl;
    hoverEl = document.createElement('div');
    hoverEl.id = 'ebiTheWordHoverTip';
    hoverEl.className = 'ebi-hover-tip';
    hoverEl.style.display = 'none';
    document.body.appendChild(hoverEl);
    return hoverEl;
  }

  function hideHoverTip() {
    clearTimeout(hoverHideTimer);
    hoverHideTimer = null;
    hoverVisible = false;
    activeHoverBadge = null;
    if (hoverEl) hoverEl.style.display = 'none';
  }

  function positionHoverTip(targetEl) {
    if (!hoverEl || !targetEl) return;
    const r = targetEl.getBoundingClientRect();
    hoverEl.style.display = 'block';
    const boxW = hoverEl.offsetWidth || 290;
    const boxH = hoverEl.offsetHeight || 100;
    let left = r.left;
    if (left + boxW > window.innerWidth - 12) left = window.innerWidth - boxW - 12;
    if (left < 10) left = 10;
    let top = r.top - boxH - 8;
    if (top < 10) top = r.bottom + 8;
    hoverEl.style.left = `${Math.round(left)}px`;
    hoverEl.style.top = `${Math.round(top)}px`;
  }

  function showHoverForBadge(badgeEl) {
    if (!window.EBIConcordance || typeof window.EBIConcordance.getHoverPreview !== 'function') return;
    const isStrong = badgeEl.classList.contains('ebi-str-tag');
    const isMorph = badgeEl.classList.contains('ebi-morph-tag');
    if (!isStrong && !isMorph) return;

    const code = isStrong
      ? (badgeEl.getAttribute('data-str-code') || badgeEl.textContent.trim())
      : (badgeEl.getAttribute('data-morph-code') || badgeEl.textContent.trim());

    const info = window.EBIConcordance.getHoverPreview(isStrong ? 'strong' : 'morph', code);
    if (!info) return;

    const box = ensureHoverBox();
    if (info.kind === 'strong') {
      box.innerHTML = `
        <div class="ebi-ht-head">
          <span class="ebi-ht-pill strong">${esc(info.code)}</span>
          ${info.lemma ? `<span class="ebi-ht-lemma" dir="${info.isHeb ? 'rtl' : 'ltr'}">${esc(info.lemma)}</span>` : ''}
          ${info.translit ? `<em class="ebi-ht-translit">${esc(info.translit)}</em>` : ''}
          <span class="ebi-ht-src">${esc(info.source)}</span>
        </div>
        <div class="ebi-ht-body">${esc(info.snippet)}</div>
      `;
    } else {
      box.innerHTML = `
        <div class="ebi-ht-head">
          <span class="ebi-ht-pill morph">${esc(info.code)}</span>
          <span class="ebi-ht-src">${esc(info.lang)}</span>
        </div>
        <div class="ebi-ht-body"><strong>${esc(info.summary)}</strong>${info.colorHint ? `<div class="ebi-ht-color">${esc(info.colorHint)}</div>` : ''}</div>
      `;
    }
    activeHoverBadge = badgeEl;
    hoverVisible = true;
    positionHoverTip(badgeEl);
  }

  function initHoverTooltips() {
    document.addEventListener('mouseover', (ev) => {
      const badge = ev.target && ev.target.closest ? ev.target.closest('.ebi-str-tag, .ebi-morph-tag') : null;
      if (!badge) {
        if (hoverVisible) hideHoverTip();
        return;
      }
      if (Date.now() < hoverSuppressUntil) return;
      clearTimeout(hoverHideTimer);
      showHoverForBadge(badge);
    }, true);

    document.addEventListener('mouseout', (ev) => {
      if (!hoverVisible) return;
      if (!ev.relatedTarget) {
        hideHoverTip();
        return;
      }
      const fromBadge = ev.target && ev.target.closest ? ev.target.closest('.ebi-str-tag, .ebi-morph-tag') : null;
      const toBadge = ev.relatedTarget && ev.relatedTarget.closest ? ev.relatedTarget.closest('.ebi-str-tag, .ebi-morph-tag') : null;
      if (fromBadge && toBadge !== fromBadge) {
        clearTimeout(hoverHideTimer);
        hoverHideTimer = setTimeout(hideHoverTip, 70);
      }
    }, true);

    // Respaldo: si el DOM reemplazó el botón bajo el cursor tras un clic o el cursor salió del botón, ocultar al instante
    document.addEventListener('pointermove', (ev) => {
      if (!hoverVisible) return;
      if (!activeHoverBadge || !activeHoverBadge.isConnected) {
        hideHoverTip();
        return;
      }
      const r = activeHoverBadge.getBoundingClientRect();
      const pad = 3;
      if (ev.clientX < r.left - pad || ev.clientX > r.right + pad || ev.clientY < r.top - pad || ev.clientY > r.bottom + pad) {
        hideHoverTip();
      }
    }, { passive: true });

    // Fase de captura (true) para actuar incluso dentro de ventanas/popovers que usan stopPropagation()
    const dismissOnPress = () => {
      hoverSuppressUntil = Date.now() + 260;
      if (hoverVisible || hoverHideTimer) hideHoverTip();
    };
    document.addEventListener('pointerdown', dismissOnPress, true);
    document.addEventListener('click', dismissOnPress, true);
    document.addEventListener('scroll', hideHoverTip, true);
    window.addEventListener('blur', hideHoverTip);
    window.addEventListener('resize', hideHoverTip);
    document.addEventListener('mouseleave', hideHoverTip);
  }

  // ==========================================================================
  // 6. ATAJOS DE TECLADO ESTILO BIBLEWORKS + MODAL DE AYUDA
  // ==========================================================================
  function isEditableTarget(el) {
    if (!el) return false;
    if (el.isContentEditable) return true;
    const tag = (el.tagName || '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }

  function closeShortcutsModal() {
    const el = document.getElementById('ebiShortcutsModal');
    if (el && el.parentNode) el.parentNode.removeChild(el);
    shortcutsModalOpen = false;
  }

  function openShortcutsModal() {
    if (shortcutsModalOpen) { closeShortcutsModal(); return; }
    shortcutsModalOpen = true;
    const wrap = document.createElement('div');
    wrap.id = 'ebiShortcutsModal';
    wrap.className = 'st-modal-backdrop';
    wrap.innerHTML = `
      <div class="st-modal ebi-shortcuts-modal" onclick="event.stopPropagation()">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <h3 style="margin:0;">⌨️ Atajos de Teclado de Estudio</h3>
          <button type="button" class="st-btn secondary st-xs" id="ebiCloseShortcutsBtn">✕</button>
        </div>
        <div class="ebi-sc-grid">
          <div class="ebi-sc-row"><kbd>1</kbd> – <kbd>9</kbd><span>Elegir pincel 1 al 9 en Morfología, Markup o Fraseo</span></div>
          <div class="ebi-sc-row"><kbd>0</kbd><span>Mostrar todos los pinceles (👁️ Ver todos)</span></div>
          <div class="ebi-sc-row"><kbd>F</kbd><span>Activar / salir del modo <strong>↗ Flecha</strong> (Morfología y Markup)</span></div>
          <div class="ebi-sc-row"><kbd>Supr</kbd> / <kbd>⌫</kbd><span>Eliminar la flecha seleccionada en el lienzo</span></div>
          <div class="ebi-sc-row"><kbd>E</kbd><span>Activar borrador (🧹)</span></div>
          <div class="ebi-sc-row"><kbd>Esc</kbd><span>Soltar pincel/flecha y cerrar ventanas</span></div>
          <div class="ebi-sc-row"><kbd>Ctrl</kbd> + <kbd>Z</kbd><span>Deshacer última acción en el módulo activo</span></div>
          <div class="ebi-sc-row"><kbd>Alt</kbd> + <kbd>E</kbd><span>Bloquear / desbloquear panel (<strong>🔒 Lectura</strong> ↔ <strong>✏️ Edición</strong>)</span></div>
          <div class="ebi-sc-row"><kbd>Shift</kbd> + <kbd>Clic</kbd><span>Marcar frase completa (un clic la desmarca o cambia junta)</span></div>
          <div class="ebi-sc-row"><kbd>Alt</kbd> + <kbd>Clic</kbd><span>Ajustar o quitar solo 1 palabra dentro de una frase</span></div>
          <div class="ebi-sc-row"><kbd>Alt</kbd> + <kbd>Z</kbd><span>Modo Lienzo Completo (Zen)</span></div>
          <div class="ebi-sc-row"><kbd>Alt</kbd> + <kbd>P</kbd><span>Mostrar u ocultar barra de Pasaje</span></div>
          <div class="ebi-sc-row"><kbd>?</kbd><span>Abrir o cerrar esta guía de atajos</span></div>
        </div>
        <div style="font-size:0.78rem;opacity:0.78;margin-top:10px;">💡 En el campo <strong>⚡ Ir rápido</strong> de la barra de Pasaje puedes escribir <code>Col 1:13-23</code> o un código Strong como <code>G3056</code> y pulsar <kbd>Enter</kbd>.</div>
      </div>
    `;
    wrap.addEventListener('click', closeShortcutsModal);
    document.body.appendChild(wrap);
    const closeBtn = document.getElementById('ebiCloseShortcutsBtn');
    if (closeBtn) closeBtn.addEventListener('click', closeShortcutsModal);
  }

  function handleStudyKeydown(ev) {
    if (!isMesaVisible()) return;

    // Alt+P funciona siempre (incluso con foco en controles)
    if (ev.altKey && (ev.key === 'p' || ev.key === 'P')) {
      ev.preventDefault();
      togglePassageBar();
      return;
    }

    if (ev.key === 'Escape') {
      closeMesaDrops();
      closeHelpPopover();
      hideHoverTip();
      if (shortcutsModalOpen) { closeShortcutsModal(); return; }
      const tabId = (window.EBIBiblearcDesk && typeof window.EBIBiblearcDesk.getActiveTabId === 'function')
        ? window.EBIBiblearcDesk.getActiveTabId()
        : getActiveMesaTabId();
      if (!isEditableTarget(ev.target)) {
        if (tabId === 'mesa-morfologia' && window.MorphologyStudio) {
          if (window.MorphologyStudio.clearCanvasSelection) window.MorphologyStudio.clearCanvasSelection();
          if (window.MorphologyStudio.selectBrush) window.MorphologyStudio.selectBrush(null);
        } else if (tabId === 'mesa-markup' && window.MarkupStudio) {
          if (window.MarkupStudio.clearCanvasSelection) window.MarkupStudio.clearCanvasSelection();
          if (window.MarkupStudio.selectBrush) window.MarkupStudio.selectBrush(null);
        }
      }
      return;
    }

    if (isEditableTarget(ev.target)) return;

    const tabId = getActiveMesaTabId();

    // Ctrl+Z -> Undo en módulo activo
    if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && (ev.key === 'z' || ev.key === 'Z')) {
      const undoMap = {
        'mesa-morfologia': window.MorphologyStudio,
        'mesa-markup': window.MarkupStudio,
        'mesa-herramientas': window.PhrasingStudio,
        'mesa-arcing': window.ArcingStudio,
        'mesa-diagramming': window.DiagrammingStudio
      };
      const mod = undoMap[tabId];
      if (mod && typeof mod.undo === 'function') {
        ev.preventDefault();
        mod.undo();
      }
      return;
    }

    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;

    // ? -> Modal de atajos
    if (ev.key === '?') {
      ev.preventDefault();
      openShortcutsModal();
      return;
    }

    // Si el panel activo está en 🔒 Lectura, no activar pinceles/flecha/borrador por teclado
    if (window.EBIBiblearcDesk && typeof window.EBIBiblearcDesk.isActivePaneReadOnly === 'function' && window.EBIBiblearcDesk.isActivePaneReadOnly()) {
      return;
    }

    // Supr / Backspace -> Eliminar flecha seleccionada en Morfología o Markup (con deshacer Ctrl+Z)
    if (ev.key === 'Delete' || ev.key === 'Backspace') {
      let deleted = false;
      if (tabId === 'mesa-morfologia' && window.MorphologyStudio && typeof window.MorphologyStudio.deleteSelectedArrow === 'function') {
        deleted = window.MorphologyStudio.deleteSelectedArrow();
      } else if (tabId === 'mesa-markup' && window.MarkupStudio && typeof window.MarkupStudio.deleteSelectedArrow === 'function') {
        deleted = window.MarkupStudio.deleteSelectedArrow();
      }
      if (deleted) {
        ev.preventDefault();
        if (window.EBIWorkspaceBridge && typeof window.EBIWorkspaceBridge.showToast === 'function') {
          window.EBIWorkspaceBridge.showToast('🗑️ Flecha eliminada (Ctrl+Z para deshacer)');
        }
      }
      return;
    }

    // F -> Modo Flecha en Morfología o Markup
    if (ev.key === 'f' || ev.key === 'F') {
      if (tabId === 'mesa-morfologia' && window.MorphologyStudio && window.MorphologyStudio.toggleArrowMode) {
        ev.preventDefault();
        window.MorphologyStudio.toggleArrowMode();
      } else if (tabId === 'mesa-markup' && window.MarkupStudio && window.MarkupStudio.toggleArrowMode) {
        ev.preventDefault();
        window.MarkupStudio.toggleArrowMode();
      }
      return;
    }

    // E -> Borrador
    if (ev.key === 'e' || ev.key === 'E') {
      if (tabId === 'mesa-morfologia' && window.MorphologyStudio && window.MorphologyStudio.selectBrush) {
        ev.preventDefault();
        window.MorphologyStudio.selectBrush('eraser');
      } else if (tabId === 'mesa-markup' && window.MarkupStudio && window.MarkupStudio.selectBrush) {
        ev.preventDefault();
        window.MarkupStudio.selectBrush('eraser');
      }
      return;
    }

    // 0 -> Ver todos
    if (ev.key === '0') {
      if (tabId === 'mesa-morfologia' && window.MorphologyStudio && window.MorphologyStudio.showAllBrushes) {
        ev.preventDefault();
        window.MorphologyStudio.showAllBrushes();
      } else if (tabId === 'mesa-markup' && window.MarkupStudio && window.MarkupStudio.showAllBrushes) {
        ev.preventDefault();
        window.MarkupStudio.showAllBrushes();
      }
      return;
    }

    // 1..9 -> Seleccionar pincel por índice real en el ribbon del módulo activo
    if (/^[1-9]$/.test(ev.key)) {
      const activePane = document.querySelector('#mesaInteractiva .mesa-tab-content.active');
      if (!activePane) return;
      const idx = parseInt(ev.key, 10) - 1;
      const brushes = Array.from(activePane.querySelectorAll('.st-ribbon .st-brush-pill[onclick*="selectBrush("]'))
        .filter(btn => {
          const oc = btn.getAttribute('onclick') || '';
          return !oc.includes("'eraser'") && !oc.includes('(null)');
        });
      if (brushes[idx]) {
        ev.preventDefault();
        brushes[idx].click();
      }
    }
  }

  // ==========================================================================
  // 7. INICIALIZACIÓN Y OBSERVADORES LIGEROS
  // ==========================================================================
  function init() {
    loadPrefs();

    const qInp = document.getElementById('ebiQuickRefInput');
    if (qInp) {
      qInp.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          if (executeQuickCommand(qInp.value)) {
            qInp.select();
          }
        }
      });
    }

    document.addEventListener('click', (ev) => {
      if (openDropName && !ev.target.closest('.mesa-drop-wrap')) {
        closeMesaDrops();
      }
      if (helpPopoverEl && !ev.target.closest('.ebi-help-popover') && !ev.target.closest('.ebi-tip-help-btn')) {
        closeHelpPopover();
      }
    });

    document.addEventListener('keydown', handleStudyKeydown);
    initHoverTooltips();

    // Sincronizar píldora de pasaje y visibilidad al cambiar de pestaña o pasaje
    const mesa = document.getElementById('mesaInteractiva');
    if (mesa) {
      const tabObs = new MutationObserver(() => {
        applyPassageBarVisibility();
        setTimeout(enhanceCanvasToolbars, 60);
      });
      mesa.querySelectorAll('.mesa-tab-content').forEach(t => {
        tabObs.observe(t, { attributes: true, attributeFilter: ['class', 'style'] });
      });

      const mountIds = [
        'morphologyGuidedStudioMount',
        'markupGuidedStudioMount',
        'phrasingGuidedStudioMount',
        'arcingGuidedStudioMount',
        'diagrammingStudioMount'
      ];
      const mountObs = new MutationObserver(() => {
        enhanceCanvasToolbars();
      });
      mountIds.forEach(id => {
        const el = document.getElementById(id);
        if (el) mountObs.observe(el, { childList: true });
      });
    }

    const badgeLbl = document.getElementById('activePassageLabel');
    if (badgeLbl) {
      const bObs = new MutationObserver(syncPassagePillText);
      bObs.observe(badgeLbl, { childList: true, characterData: true, subtree: true });
    }

    ['phrasingBibleVersion', 'bibleBook', 'bibleChapter', 'bibleVerseStart', 'bibleVerseEnd'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', syncPassagePillText);
    });

    applyPassageBarVisibility();
    setTimeout(enhanceCanvasToolbars, 150);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  return {
    toggleMesaDrop,
    closeMesaDrops,
    togglePassageBar,
    executeQuickCommand,
    openShortcutsModal,
    closeShortcutsModal,
    hideHoverTip,
    refresh: () => {
      applyPassageBarVisibility();
      enhanceCanvasToolbars();
    }
  };
})();
