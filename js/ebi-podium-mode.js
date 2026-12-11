/* ============================================================================
   EBI EXÉGESIS — MODO PÚLPITO Y ENTREGABLES LIMPIOS (v23.2 — FASE 3)
   ----------------------------------------------------------------------------
   Módulo de predicación a pantalla completa + generador de entregables:
     1. Modo Púlpito (Podium Mode):
        - Columna única de ancho completo, tipografía ajustable (16px–44px).
        - Temas: Día, Sepia y Nocturno.
        - Modo Continuo (scroll) o Modo Tarjetas (paso a paso ← / → sin scroll).
        - Cronómetro con alertas suaves (en ritmo / últimos 5 min / exceso) y reloj.
        - Wake Lock API (evita que la pantalla de tablet/Android se apague).
        - Registro de predicación (deliveryLog) sincronizado con GitHub o local.
     2. Entregables limpios:
        - HTML autónomo de Púlpito offline (1 solo archivo para móvil/tablet).
        - Vista imprimible / PDF limpia para Bosquejo, Hoja Iglesia (con huecos),
          Manuscrito completo y Diapositivas proyectables.
   Exposición global: window.EBIPodiumMode (0 escrituras en localStorage)
   ============================================================================ */
(function (global) {
  'use strict';

  const VERSION = '23.2-fase3';
  const OVERLAY_ID = 'ebiPodiumOverlay';

  const ui = {
    open: false,
    sermon: null,
    theme: 'day',          // 'day' | 'sepia' | 'night'
    fontSize: 24,          // 16..44 px
    readingMode: 'scroll', // 'scroll' | 'step'
    stepIndex: 0,
    showPrompts: true,
    showColors: true,
    showLogForm: false,
    // Cronómetro
    timerRunning: false,
    elapsedSec: 0,
    timerInterval: null,
    clockInterval: null,
    wakeLockSentinel: null,
    wakeLockActive: false
  };

  function store() {
    return global.EBISermonStore || null;
  }

  function studio() {
    return global.SermonStudio || null;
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

  function formatBlockHtml(text) {
    // Resalta visualmente las palabras clave marcadas con [[...]] en púlpito
    return esc(text).replace(/\[\[([^\]]+)\]\]/g, '<span class="epm-highlight-key">$1</span>');
  }

  function formatDurationMMSS(totalSec) {
    const neg = totalSec < 0;
    const abs = Math.abs(Math.floor(totalSec));
    const h = Math.floor(abs / 3600);
    const m = Math.floor((abs % 3600) / 60);
    const s = abs % 60;
    const mm = String(m).padStart(2, '0');
    const ss = String(s).padStart(2, '0');
    return `${neg ? '-' : ''}${h > 0 ? h + ':' : ''}${mm}:${ss}`;
  }

  function currentWallClock() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function getActiveSermon(passedSermon) {
    if (passedSermon && typeof passedSermon === 'object') return passedSermon;
    if (studio() && typeof studio().getState === 'function') {
      const st = studio().getState();
      if (st && st.sermon) return st.sermon;
    }
    if (store() && typeof store().getStateSnapshot === 'function') {
      const snap = store().getStateSnapshot();
      if (snap && snap.currentSermon) return snap.currentSermon;
    }
    return null;
  }

  function getVisibleBlocks() {
    const s = ui.sermon;
    if (!s || !Array.isArray(s.blocks)) return [];
    return s.blocks.filter(b => ui.showPrompts || b.type !== 'prompt');
  }

  function getBlockMeta(type) {
    const st = store();
    if (st && st.BLOCK_TYPES && st.BLOCK_TYPES[type]) return st.BLOCK_TYPES[type];
    return { label: type || 'Bloque', icon: '📝', color: 'slate' };
  }

  function computePaceClass() {
    const targetSec = Math.max(60, ((ui.sermon && ui.sermon.meta && Number(ui.sermon.meta.targetMinutes)) || 40) * 60);
    const remaining = targetSec - ui.elapsedSec;
    if (remaining < 0) return 'pace-over';
    if (remaining <= 300) return 'pace-warn';
    return 'pace-ok';
  }

  // ============================================================================
  // CRONÓMETRO Y WAKE LOCK (EVITA APAGADO DE PANTALLA EN PÚLPITO)
  // ============================================================================
  function startTimer() {
    if (ui.timerRunning) return;
    ui.timerRunning = true;
    ui.timerInterval = setInterval(() => {
      ui.elapsedSec += 1;
      updateTimerDom();
    }, 1000);
    updateTimerDom();
  }

  function pauseTimer() {
    ui.timerRunning = false;
    if (ui.timerInterval) {
      clearInterval(ui.timerInterval);
      ui.timerInterval = null;
    }
    updateTimerDom();
  }

  function toggleTimer() {
    if (ui.timerRunning) pauseTimer();
    else startTimer();
  }

  function resetTimer() {
    pauseTimer();
    ui.elapsedSec = 0;
    updateTimerDom();
  }

  function updateTimerDom() {
    const wrap = document.getElementById('epmTimerWrap');
    const toggleBtn = document.getElementById('epmTimerToggleBtn');
    const clockEl = document.getElementById('epmWallClock');
    if (clockEl) clockEl.textContent = currentWallClock();
    if (!wrap) return;

    const targetMin = (ui.sermon && ui.sermon.meta && Number(ui.sermon.meta.targetMinutes)) || 40;
    const remainingSec = targetMin * 60 - ui.elapsedSec;
    const paceCls = ui.elapsedSec === 0 ? '' : computePaceClass();
    wrap.className = `epm-timer-wrap ${paceCls}`.trim();
    const remLabel = remainingSec >= 0 ? `resta ${formatDurationMMSS(remainingSec)}` : `+${formatDurationMMSS(-remainingSec)} extra`;
    wrap.innerHTML = `⏱️ <span>${formatDurationMMSS(ui.elapsedSec)}</span> <span style="font-size:0.74rem;opacity:0.82;">(${remLabel})</span>`;
    if (toggleBtn) {
      toggleBtn.textContent = ui.timerRunning ? '⏸ Pausar' : (ui.elapsedSec > 0 ? '▶ Seguir' : '▶ Iniciar');
      toggleBtn.classList.toggle('active', ui.timerRunning);
    }
  }

  async function toggleWakeLock() {
    if (!navigator.wakeLock || typeof navigator.wakeLock.request !== 'function') {
      toast('ℹ️ Tu navegador no soporta Wake Lock automático.');
      return;
    }
    try {
      if (ui.wakeLockActive && ui.wakeLockSentinel) {
        await ui.wakeLockSentinel.release();
        ui.wakeLockSentinel = null;
        ui.wakeLockActive = false;
        toast('🔓 Pantalla con bloqueo normal.');
      } else {
        ui.wakeLockSentinel = await navigator.wakeLock.request('screen');
        ui.wakeLockActive = true;
        ui.wakeLockSentinel.addEventListener('release', () => {
          ui.wakeLockActive = false;
          const b = document.getElementById('epmWakeLockBtn');
          if (b) b.classList.remove('active');
        });
        toast('🔒 Pantalla activa: no se apagará mientras predicas.');
      }
      const b = document.getElementById('epmWakeLockBtn');
      if (b) b.classList.toggle('active', ui.wakeLockActive);
    } catch (e) {
      toast('⚠️ No se pudo activar pantalla fija: ' + e.message);
    }
  }

  function releaseWakeLockQuietly() {
    try {
      if (ui.wakeLockSentinel) ui.wakeLockSentinel.release();
    } catch (e) {}
    ui.wakeLockSentinel = null;
    ui.wakeLockActive = false;
  }

  function toggleBrowserFullscreen() {
    const ov = document.getElementById(OVERLAY_ID);
    if (!ov) return;
    try {
      if (!document.fullscreenElement) {
        if (ov.requestFullscreen) ov.requestFullscreen();
      } else if (document.exitFullscreen) {
        document.exitFullscreen();
      }
    } catch (e) {}
  }

  // ============================================================================
  // APERTURA, CIERRE Y RENDER DEL OVERLAY DE PÚLPITO
  // ============================================================================
  function open(passedSermon) {
    const s = getActiveSermon(passedSermon);
    if (!s) {
      toast('⚠️ No hay ningún sermón activo para abrir en Modo Púlpito.');
      return;
    }
    ui.sermon = JSON.parse(JSON.stringify(s));
    ui.open = true;
    ui.stepIndex = 0;
    ui.showLogForm = false;

    if (document.body.classList.contains('dark-mode') && ui.theme === 'day') {
      ui.theme = 'night';
    }

    let ov = document.getElementById(OVERLAY_ID);
    if (!ov) {
      ov = document.createElement('div');
      ov.id = OVERLAY_ID;
      ov.setAttribute('role', 'dialog');
      ov.setAttribute('aria-modal', 'true');
      ov.setAttribute('aria-label', 'Modo Púlpito de Predicación');
      document.body.appendChild(ov);
      bindOverlayEvents(ov);
    }

    document.body.style.overflow = 'hidden';
    if (!ui.clockInterval) {
      ui.clockInterval = setInterval(() => {
        const clockEl = document.getElementById('epmWallClock');
        if (clockEl) clockEl.textContent = currentWallClock();
      }, 15000);
    }
    renderOverlay();
  }

  function close() {
    ui.open = false;
    pauseTimer();
    releaseWakeLockQuietly();
    if (ui.clockInterval) {
      clearInterval(ui.clockInterval);
      ui.clockInterval = null;
    }
    try {
      if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen();
    } catch (e) {}
    const ov = document.getElementById(OVERLAY_ID);
    if (ov && ov.parentElement) ov.parentElement.removeChild(ov);
    document.body.style.overflow = '';
  }

  function updateProgress() {
    const fill = document.getElementById('epmProgressFill');
    if (!fill) return;
    if (ui.readingMode === 'step') {
      const blocks = getVisibleBlocks();
      const total = Math.max(1, blocks.length + 1); // +1 por portada
      const pct = Math.min(100, Math.round(((ui.stepIndex + 1) / total) * 100));
      fill.style.width = `${pct}%`;
      return;
    }
    const stage = document.getElementById('epmStage');
    if (!stage) return;
    const maxScroll = stage.scrollHeight - stage.clientHeight;
    const pct = maxScroll > 0 ? Math.min(100, Math.round((stage.scrollTop / maxScroll) * 100)) : 100;
    fill.style.width = `${pct}%`;
  }

  function renderBlockMarkup(blk, idx) {
    const meta = getBlockMeta(blk.type);
    const cls = [
      'epm-block',
      blk.type === 'subheading' ? 'is-subheading' : '',
      blk.type === 'prompt' ? 'is-prompt' : '',
      ui.showColors ? '' : 'no-colors'
    ].filter(Boolean).join(' ');

    return `
      <article class="${cls}" id="epm-blk-${esc(blk.id)}" data-block-index="${idx}" data-color="${esc(blk.color || meta.color || 'slate')}">
        <div class="epm-block-kicker">
          <span>${meta.icon} ${esc(meta.label)}</span>
          ${blk.source && blk.source.strong ? `<span>${esc(blk.source.strong)}</span>` : ''}
        </div>
        ${blk.title ? `<div class="epm-block-title">${esc(blk.title)}</div>` : ''}
        ${blk.content ? `<div class="epm-block-text">${formatBlockHtml(blk.content)}</div>` : ''}
      </article>
    `;
  }

  function renderDeliveryLogForm() {
    if (!ui.showLogForm) return '';
    const today = new Date().toISOString().slice(0, 10);
    const mins = ui.elapsedSec > 0 ? Math.max(1, Math.round(ui.elapsedSec / 60)) : ((ui.sermon.meta && ui.sermon.meta.targetMinutes) || 40);
    const placeDefault = (ui.sermon.meta && ui.sermon.meta.occasion) || 'Iglesia local';

    return `
      <div class="epm-log-panel">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <strong>✅ Registrar Predicación en Historial (deliveryLog)</strong>
          <button type="button" class="epm-btn" data-epm-action="toggle-log">✕</button>
        </div>
        <div class="epm-log-grid">
          <div class="epm-log-field">
            <label for="epmLogDate">Fecha</label>
            <input id="epmLogDate" type="date" value="${esc(today)}" />
          </div>
          <div class="epm-log-field">
            <label for="epmLogPlace">Lugar / Reunión</label>
            <input id="epmLogPlace" type="text" value="${esc(placeDefault)}" placeholder="Iglesia local, Retiro…" />
          </div>
          <div class="epm-log-field">
            <label for="epmLogMinutes">Duración real (min)</label>
            <input id="epmLogMinutes" type="number" min="1" max="240" value="${mins}" />
          </div>
        </div>
        <div class="epm-log-field">
          <label for="epmLogNotes">Observaciones post-predicación</label>
          <textarea id="epmLogNotes" rows="2" data-ebi-no-rich="1" data-no-rich-notes="1" placeholder="¿Qué resonó más? ¿Qué ajustar para una futura ocasión?"></textarea>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
          <label style="display:inline-flex;align-items:center;gap:6px;font-size:0.84rem;font-weight:700;cursor:pointer;">
            <input id="epmLogMarkPreached" type="checkbox" checked />
            Marcar estado del sermón como «Predicado»
          </label>
          <button type="button" class="epm-btn primary" data-epm-action="save-log">💾 Guardar registro</button>
        </div>
      </div>
    `;
  }

  function renderOverlay() {
    const ov = document.getElementById(OVERLAY_ID);
    if (!ov || !ui.sermon) return;
    const s = ui.sermon;
    const blocks = getVisibleBlocks();
    const headings = blocks
      .map((b, i) => ({ b, i }))
      .filter(x => x.b.type === 'heading' || x.b.type === 'scripture' || x.b.type === 'proposition');

    ov.className = `epm-overlay theme-${ui.theme}`;
    ov.style.setProperty('--epm-font-size', `${ui.fontSize}px`);

    const headerCard = `
      <header class="epm-header-card">
        <h1 class="epm-sermon-title">${esc(s.meta.title || 'Sermón sin título')}</h1>
        <div class="epm-sermon-meta">
          ${[s.meta.passage, s.meta.series ? `Serie: ${s.meta.series}` : '', s.meta.preachDate, `Meta: ${s.meta.targetMinutes || 40} min`].filter(Boolean).map(esc).join(' · ')}
        </div>
        ${s.core && s.core.homileticalProposition ? `<div class="epm-sermon-prop"><strong>🎯 Proposición:</strong> ${esc(s.core.homileticalProposition)}</div>` : ''}
      </header>
    `;

    let stageContent = '';
    let stepFooter = '';

    if (ui.readingMode === 'step') {
      const totalCards = blocks.length + 1;
      ui.stepIndex = Math.max(0, Math.min(totalCards - 1, ui.stepIndex));
      const cardHtml = ui.stepIndex === 0
        ? headerCard
        : renderBlockMarkup(blocks[ui.stepIndex - 1], ui.stepIndex - 1);

      stageContent = `
        <div class="epm-column" style="justify-content:center;min-height:60vh;">
          ${renderDeliveryLogForm()}
          ${cardHtml}
        </div>
      `;
      stepFooter = `
        <div class="epm-step-footer">
          <button type="button" class="epm-btn epm-step-btn" data-epm-action="step-prev" ${ui.stepIndex === 0 ? 'disabled' : ''}>← Anterior</button>
          <span style="font-weight:800;font-size:0.9rem;color:var(--epm-muted);">Tarjeta ${ui.stepIndex + 1} de ${totalCards}</span>
          <button type="button" class="epm-btn epm-step-btn active" data-epm-action="step-next" ${ui.stepIndex >= totalCards - 1 ? 'disabled' : ''}>Siguiente →</button>
        </div>
      `;
    } else {
      stageContent = `
        <div class="epm-column">
          ${renderDeliveryLogForm()}
          ${headerCard}
          ${blocks.length
            ? blocks.map((b, i) => renderBlockMarkup(b, i)).join('')
            : '<div class="epm-header-card">Este sermón aún no tiene bloques visibles.</div>'}
        </div>
      `;
    }

    ov.innerHTML = `
      <div class="epm-progress-track"><div id="epmProgressFill" class="epm-progress-fill"></div></div>
      <div class="epm-topbar">
        <div class="epm-topbar-group">
          <button type="button" id="epmTimerToggleBtn" class="epm-btn ${ui.timerRunning ? 'active' : ''}" data-epm-action="timer-toggle">${ui.timerRunning ? '⏸ Pausar' : '▶ Iniciar'}</button>
          <div id="epmTimerWrap" class="epm-timer-wrap">⏱️ 00:00</div>
          <button type="button" class="epm-btn" data-epm-action="timer-reset" title="Reiniciar cronómetro">↺</button>
          <span id="epmWallClock" class="epm-clock" title="Hora actual">${currentWallClock()}</span>
        </div>

        <div class="epm-topbar-group">
          <button type="button" class="epm-btn" data-epm-action="font-dec" title="Reducir tamaño de texto">A−</button>
          <span style="font-size:0.78rem;font-weight:800;color:var(--epm-muted);">${ui.fontSize}px</span>
          <button type="button" class="epm-btn" data-epm-action="font-inc" title="Aumentar tamaño de texto">A+</button>

          <button type="button" class="epm-btn ${ui.theme === 'day' ? 'active' : ''}" data-epm-theme="day" title="Tema Día">☀️</button>
          <button type="button" class="epm-btn ${ui.theme === 'sepia' ? 'active' : ''}" data-epm-theme="sepia" title="Tema Sepia">📜</button>
          <button type="button" class="epm-btn ${ui.theme === 'night' ? 'active' : ''}" data-epm-theme="night" title="Tema Nocturno">🌑</button>

          <button type="button" class="epm-btn ${ui.readingMode === 'step' ? 'active' : ''}" data-epm-action="toggle-mode" title="Alternar entre lectura continua y tarjetas paso a paso sin scroll">${ui.readingMode === 'step' ? '🃏 Tarjetas' : '📜 Continuo'}</button>
          <button type="button" class="epm-btn ${ui.showPrompts ? 'active' : ''}" data-epm-action="toggle-prompts" title="Mostrar u ocultar indicaciones de púlpito">⏱️ Prompts</button>
          <button type="button" class="epm-btn ${ui.showColors ? 'active' : ''}" data-epm-action="toggle-colors" title="Mostrar u ocultar bordes de color">🎨</button>
          <button type="button" id="epmWakeLockBtn" class="epm-btn ${ui.wakeLockActive ? 'active' : ''}" data-epm-action="wake-lock" title="Mantener pantalla encendida (tablet/Android)">🔒</button>
          <button type="button" class="epm-btn" data-epm-action="fullscreen" title="Pantalla completa">⛶</button>
          <button type="button" class="epm-btn" data-epm-action="export-offline-html" title="Descargar HTML autónomo para predicar offline en celular o tablet">📱 HTML Offline</button>
          <button type="button" class="epm-btn primary" data-epm-action="toggle-log" title="Registrar fecha y duración real de la predicación">✅ Registrar</button>
          <button type="button" class="epm-btn close-btn" data-epm-action="close" title="Salir de Modo Púlpito (ESC)">✕ Salir</button>
        </div>
      </div>

      ${headings.length ? `
        <nav class="epm-jumpbar" aria-label="Navegación rápida de puntos">
          <button type="button" class="epm-jump-chip" data-epm-jump="top">Inicio</button>
          ${headings.map(h => `<button type="button" class="epm-jump-chip" data-epm-jump="${esc(h.b.id)}" data-epm-step="${h.i + 1}">${esc((h.b.title || 'Punto').slice(0, 42))}</button>`).join('')}
        </nav>
      ` : ''}

      <div id="epmStage" class="epm-stage">
        ${stageContent}
      </div>
      ${stepFooter}
    `;

    updateTimerDom();
    const stage = document.getElementById('epmStage');
    if (stage) stage.addEventListener('scroll', updateProgress, { passive: true });
    updateProgress();
  }

  async function saveDeliveryLogEntry() {
    const dateVal = (document.getElementById('epmLogDate') || {}).value || new Date().toISOString().slice(0, 10);
    const placeVal = ((document.getElementById('epmLogPlace') || {}).value || '').trim() || 'Iglesia local';
    const minsVal = Math.max(1, Number((document.getElementById('epmLogMinutes') || {}).value) || 40);
    const notesVal = ((document.getElementById('epmLogNotes') || {}).value || '').trim();
    const markPreached = Boolean((document.getElementById('epmLogMarkPreached') || {}).checked);

    const entry = {
      date: dateVal,
      place: placeVal,
      actualMinutes: minsVal,
      notes: notesVal,
      recordedAt: new Date().toISOString()
    };

    if (!Array.isArray(ui.sermon.deliveryLog)) ui.sermon.deliveryLog = [];
    ui.sermon.deliveryLog.unshift(entry);
    if (markPreached) ui.sermon.meta.status = 'predicado';

    // Sincronizar con EBISermonStore y SermonStudio
    if (store()) {
      const snap = store().getStateSnapshot();
      store().setCurrentSermon(ui.sermon, {
        path: snap ? snap.currentSermonPath : '',
        sha: snap ? snap.currentSermonSha : '',
        dirty: true
      });
    }
    if (studio() && typeof studio().applyExternalSermonUpdate === 'function') {
      studio().applyExternalSermonUpdate(ui.sermon, { markDirty: true });
    }
    if (studio() && typeof studio().save === 'function') {
      await studio().save();
    } else if (store()) {
      await store().saveSermon(ui.sermon, { autoDownloadIfLocal: true });
    }

    ui.showLogForm = false;
    renderOverlay();
    toast(`✅ Predicación registrada (${dateVal} · ${minsVal} min).`);
  }

  function bindOverlayEvents(ov) {
    ov.addEventListener('click', async (ev) => {
      const btn = ev.target.closest('[data-epm-action], [data-epm-theme], [data-epm-jump]');
      if (!btn) return;

      if (btn.dataset.epmTheme) {
        ui.theme = btn.dataset.epmTheme;
        renderOverlay();
        return;
      }

      if (btn.dataset.epmJump) {
        const target = btn.dataset.epmJump;
        if (ui.readingMode === 'step') {
          ui.stepIndex = target === 'top' ? 0 : (Number(btn.dataset.epmStep) || 0);
          renderOverlay();
        } else {
          const stage = document.getElementById('epmStage');
          if (target === 'top' && stage) {
            stage.scrollTo({ top: 0, behavior: 'smooth' });
          } else {
            const el = document.getElementById(`epm-blk-${target}`);
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }
        return;
      }

      const act = btn.dataset.epmAction;
      if (act === 'close') { close(); return; }
      if (act === 'timer-toggle') { toggleTimer(); return; }
      if (act === 'timer-reset') { resetTimer(); return; }
      if (act === 'font-dec') { ui.fontSize = Math.max(16, ui.fontSize - 2); renderOverlay(); return; }
      if (act === 'font-inc') { ui.fontSize = Math.min(44, ui.fontSize + 2); renderOverlay(); return; }
      if (act === 'toggle-mode') { ui.readingMode = ui.readingMode === 'scroll' ? 'step' : 'scroll'; renderOverlay(); return; }
      if (act === 'toggle-prompts') { ui.showPrompts = !ui.showPrompts; renderOverlay(); return; }
      if (act === 'toggle-colors') { ui.showColors = !ui.showColors; renderOverlay(); return; }
      if (act === 'wake-lock') { await toggleWakeLock(); return; }
      if (act === 'fullscreen') { toggleBrowserFullscreen(); return; }
      if (act === 'toggle-log') { ui.showLogForm = !ui.showLogForm; renderOverlay(); return; }
      if (act === 'save-log') { await saveDeliveryLogEntry(); return; }
      if (act === 'step-prev') { ui.stepIndex = Math.max(0, ui.stepIndex - 1); renderOverlay(); return; }
      if (act === 'step-next') {
        const maxIdx = getVisibleBlocks().length;
        ui.stepIndex = Math.min(maxIdx, ui.stepIndex + 1);
        renderOverlay();
        return;
      }
      if (act === 'export-offline-html') {
        exportStandalonePodiumHtml(ui.sermon);
        return;
      }
    });
  }

  // Atajos de teclado globales cuando Modo Púlpito está abierto
  global.addEventListener('keydown', (ev) => {
    if (!ui.open) return;
    const tag = (ev.target && ev.target.tagName) ? ev.target.tagName.toLowerCase() : '';
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
    if (ev.key === 'Escape') {
      ev.preventDefault();
      if (ui.showLogForm) { ui.showLogForm = false; renderOverlay(); }
      else close();
      return;
    }
    if (typing) return;
    if (ui.readingMode === 'step') {
      if (ev.key === 'ArrowRight' || ev.key === 'PageDown' || ev.key === ' ') {
        ev.preventDefault();
        ui.stepIndex = Math.min(getVisibleBlocks().length, ui.stepIndex + 1);
        renderOverlay();
      } else if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') {
        ev.preventDefault();
        ui.stepIndex = Math.max(0, ui.stepIndex - 1);
        renderOverlay();
      }
    }
    if (ev.key === '+' || ev.key === '=') { ui.fontSize = Math.min(44, ui.fontSize + 2); renderOverlay(); }
    if (ev.key === '-') { ui.fontSize = Math.max(16, ui.fontSize - 2); renderOverlay(); }
  });

  // ============================================================================
  // GENERADORES DE ENTREGABLES (HTML PÚLPITO OFFLINE + IMPRESIÓN/PDF + SLIDES)
  // ============================================================================
  function downloadHtmlFile(htmlStr, filename) {
    const blob = new Blob([htmlStr], { type: 'text/html; charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      try { document.body.removeChild(a); URL.revokeObjectURL(url); } catch (e) {}
    }, 300);
  }

  function safeSlug(str) {
    return String(str || 'sermon')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 64) || 'sermon';
  }

  function exportStandalonePodiumHtml(passedSermon) {
    const s = getActiveSermon(passedSermon);
    if (!s) return;
    const blocks = Array.isArray(s.blocks) ? s.blocks : [];
    const targetMin = (s.meta && Number(s.meta.targetMinutes)) || 40;
    const safeJson = JSON.stringify({
      title: s.meta.title || 'Sermón',
      passage: s.meta.passage || '',
      series: s.meta.series || '',
      preachDate: s.meta.preachDate || '',
      targetMinutes: targetMin,
      proposition: (s.core && s.core.homileticalProposition) || '',
      blocks: blocks.map(b => ({
        type: b.type,
        label: getBlockMeta(b.type).label,
        icon: getBlockMeta(b.type).icon,
        color: b.color || getBlockMeta(b.type).color || 'slate',
        title: b.title || '',
        content: b.content || ''
      }))
    }).replace(/<\/script>/gi, '<\\/script>');

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(s.meta.title || 'Modo Púlpito EBI')}</title>
<style>
  :root{--bg:#ffffff;--surf:#f8fafc;--bd:#e2e8f0;--txt:#0f172a;--mut:#64748b;--acc:#1e3a8a;--fs:24px;}
  body.sepia{--bg:#f6efe2;--surf:#ede3d1;--bd:#d7c7ae;--txt:#2b2118;--mut:#76624d;--acc:#854d0e;}
  body.night{--bg:#0b1120;--surf:#111c33;--bd:#24324a;--txt:#f8fafc;--mut:#94a3b8;--acc:#60a5fa;}
  *{box-sizing:border-box;}
  body{margin:0;background:var(--bg);color:var(--txt);font-family:system-ui,-apple-system,sans-serif;display:flex;flex-direction:column;min-height:100vh;}
  .bar{position:sticky;top:0;z-index:10;display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:space-between;padding:8px 12px;background:var(--surf);border-bottom:1px solid var(--bd);}
  .grp{display:flex;flex-wrap:wrap;gap:5px;align-items:center;}
  button{padding:6px 10px;border-radius:8px;border:1px solid var(--bd);background:var(--bg);color:var(--txt);font-weight:700;font-size:13px;cursor:pointer;}
  button.on{background:var(--acc);color:#fff;border-color:var(--acc);}
  .tmr{font-family:monospace;font-weight:800;font-size:14px;padding:4px 9px;border-radius:999px;border:1px solid var(--bd);background:var(--bg);}
  .tmr.warn{background:rgba(245,158,11,.16);color:#b45309;}
  .tmr.over{background:rgba(220,38,38,.16);color:#dc2626;}
  main{width:100%;max-width:1100px;margin:0 auto;padding:18px 16px 60px;flex:1;}
  .card{padding:15px 18px;border-radius:12px;border:1px solid var(--bd);border-left:6px solid var(--c,#64748b);margin-bottom:14px;background:var(--surf);}
  .card.prompt{border-style:dashed;border-left-style:solid;}
  .kicker{font-size:12px;font-weight:800;text-transform:uppercase;color:var(--c,#64748b);margin-bottom:5px;}
  .ttl{font-size:calc(var(--fs)*1.08);font-weight:800;margin:0 0 8px;line-height:1.28;}
  .txt{font-family:Georgia,serif;font-size:var(--fs);line-height:1.65;white-space:pre-wrap;}
  .hl{background:rgba(250,204,21,.34);padding:0 4px;border-radius:4px;font-weight:700;}
  .foot{position:sticky;bottom:0;display:none;justify-content:space-between;align-items:center;padding:10px 14px;background:var(--surf);border-top:1px solid var(--bd);}
  body.step-mode .foot{display:flex;}
</style>
</head>
<body class="night">
<div class="bar">
  <div class="grp">
    <button id="bStart">▶ Iniciar</button>
    <span id="tmr" class="tmr">00:00</span>
    <button id="bReset">↺</button>
  </div>
  <div class="grp">
    <button id="bDec">A−</button><span id="fsLbl" style="font-size:12px;font-weight:800;">24px</span><button id="bInc">A+</button>
    <button id="tDay">☀️</button><button id="tSep">📜</button><button id="tNgt" class="on">🌑</button>
    <button id="bMode">📜 Continuo</button>
    <button id="bPrm" class="on">⏱️ Prompts</button>
  </div>
</div>
<main id="app"></main>
<div class="foot">
  <button id="bPrev" style="min-width:110px;padding:10px 14px;">← Anterior</button>
  <span id="sLbl" style="font-weight:800;font-size:13px;"></span>
  <button id="bNext" class="on" style="min-width:110px;padding:10px 14px;">Siguiente →</button>
</div>
<script>
const D=${safeJson};
const COLORS={indigo:'#4f46e5',violet:'#7c3aed',blue:'#2563eb',sky:'#0284c7',slate:'#475569',teal:'#0d9488',amber:'#d97706',orange:'#ea580c',emerald:'#059669',rose:'#e11d48'};
let fs=24,step=false,idx=0,showP=true,sec=0,run=false,iv=null;
function esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
function fmt(s){return esc(s).replace(/\\[\\[([^\\]]+)\\]\\]/g,'<span class="hl">$1</span>');}
function mmss(t){const n=t<0,a=Math.abs(t),m=Math.floor(a/60),s=a%60;return (n?'-':'')+String(m).padStart(2,'0')+':'+String(s).padStart(2,'0');}
function vis(){return D.blocks.filter(b=>showP||b.type!=='prompt');}
function card(b){return '<article class="card '+(b.type==='prompt'?'prompt':'')+'" style="--c:'+(COLORS[b.color]||'#64748b')+'"><div class="kicker">'+esc(b.icon+' '+b.label)+'</div>'+(b.title?'<div class="ttl">'+esc(b.title)+'</div>':'')+(b.content?'<div class="txt">'+fmt(b.content)+'</div>':'')+'</article>';}
function head(){return '<article class="card" style="--c:#1e3a8a"><div class="kicker">SERMÓN · '+esc(D.passage)+'</div><h1 class="ttl" style="font-size:calc(var(--fs)*1.2)">'+esc(D.title)+'</h1><div style="font-size:14px;color:var(--mut);font-weight:600;">'+esc([D.series,D.preachDate,'Meta '+D.targetMinutes+' min'].filter(Boolean).join(' · '))+'</div>'+(D.proposition?'<div class="txt" style="margin-top:10px;border-left:4px solid #7c3aed;padding-left:10px;"><strong>Proposición:</strong> '+esc(D.proposition)+'</div>':'')+'</article>';}
function render(){
  document.documentElement.style.setProperty('--fs',fs+'px');
  document.getElementById('fsLbl').textContent=fs+'px';
  document.body.classList.toggle('step-mode',step);
  const v=vis(),app=document.getElementById('app');
  if(step){
    const tot=v.length+1; idx=Math.max(0,Math.min(tot-1,idx));
    app.innerHTML=idx===0?head():card(v[idx-1]);
    document.getElementById('sLbl').textContent=(idx+1)+' / '+tot;
    document.getElementById('bPrev').disabled=idx===0;
    document.getElementById('bNext').disabled=idx>=tot-1;
  }else{
    app.innerHTML=head()+v.map(card).join('');
  }
}
function updT(){
  const rem=D.targetMinutes*60-sec,el=document.getElementById('tmr');
  el.className='tmr'+(sec===0?'':(rem<0?' over':(rem<=300?' warn':'')));
  el.textContent=mmss(sec)+' ('+(rem>=0?mmss(rem):'+'+mmss(-rem))+')';
}
document.getElementById('bStart').onclick=()=>{if(run){clearInterval(iv);run=false;document.getElementById('bStart').textContent='▶ Seguir';}else{run=true;document.getElementById('bStart').textContent='⏸ Pausar';iv=setInterval(()=>{sec++;updT();},1000);}};
document.getElementById('bReset').onclick=()=>{clearInterval(iv);run=false;sec=0;document.getElementById('bStart').textContent='▶ Iniciar';updT();};
document.getElementById('bDec').onclick=()=>{fs=Math.max(16,fs-2);render();};
document.getElementById('bInc').onclick=()=>{fs=Math.min(44,fs+2);render();};
function setTh(t){document.body.classList.remove('sepia','night');if(t)document.body.classList.add(t);['tDay','tSep','tNgt'].forEach(id=>document.getElementById(id).classList.remove('on'));document.getElementById(t==='sepia'?'tSep':(t==='night'?'tNgt':'tDay')).classList.add('on');}
document.getElementById('tDay').onclick=()=>setTh('');
document.getElementById('tSep').onclick=()=>setTh('sepia');
document.getElementById('tNgt').onclick=()=>setTh('night');
document.getElementById('bMode').onclick=()=>{step=!step;document.getElementById('bMode').textContent=step?'🃏 Tarjetas':'📜 Continuo';render();};
document.getElementById('bPrm').onclick=()=>{showP=!showP;document.getElementById('bPrm').classList.toggle('on',showP);render();};
document.getElementById('bPrev').onclick=()=>{idx--;render();};
document.getElementById('bNext').onclick=()=>{idx++;render();};
window.addEventListener('keydown',e=>{if(!step)return;if(e.key==='ArrowRight'||e.key===' '){idx++;render();}if(e.key==='ArrowLeft'){idx--;render();}});
updT();render();
</script>
</body>
</html>`;

    const filename = `${(s.meta.preachDate || 'pulpito')}_${safeSlug(s.meta.title)}_pulpito.html`;
    downloadHtmlFile(html, filename);
    toast(`📱 HTML de Púlpito offline descargado: ${filename}`);
  }

  function openPrintableDeliverable(passedSermon, kind, opts) {
    const s = getActiveSermon(passedSermon);
    const st = store();
    if (!s || !st) return;
    const options = opts || {};

    let titlePrefix = 'Entregable';
    let bodyHtml = '';

    if (kind === 'outline') {
      titlePrefix = 'Bosquejo';
      const out = st.buildOutline(s);
      bodyHtml = `
        <h1>${esc(out.title)}</h1>
        <p class="meta">${[out.series ? `Serie: ${out.series}` : '', out.passage, out.preachDate].filter(Boolean).map(esc).join(' · ')}</p>
        ${out.proposition ? `<div class="prop"><strong>Proposición:</strong> ${esc(out.proposition)}</div>` : ''}
        <div class="list">
          ${out.items.map(it => `
            <div class="item lvl-${it.level || 1}">
              <div class="it-title">${esc(it.title)}</div>
              ${it.summary ? `<div class="it-body">${esc(it.summary)}</div>` : ''}
            </div>
          `).join('')}
        </div>
      `;
    } else if (kind === 'handout') {
      titlePrefix = 'Hoja de Estudio';
      const h = st.buildHandout(s, { withFillBlanks: options.withFillBlanks !== false });
      bodyHtml = `
        <h1>${esc(h.title)}</h1>
        <p class="meta">${[h.series ? `Serie: ${h.series}` : '', h.passage, h.preachDate].filter(Boolean).map(esc).join(' · ')}</p>
        ${h.proposition ? `<div class="prop"><strong>Idea central:</strong> ${esc(h.proposition)}</div>` : ''}
        ${h.sections.map(sec => `
          <section class="sec lvl-${sec.level || 1}">
            <h2>${esc(sec.title)}</h2>
            ${sec.content ? `<div class="sec-body">${esc(sec.content)}</div>` : ''}
          </section>
        `).join('')}
        <div class="notes-lines">
          <strong>Notas personales / Aplicación de la semana:</strong>
          <div class="line"></div><div class="line"></div><div class="line"></div><div class="line"></div>
        </div>
      `;
    } else if (kind === 'slides') {
      const slides = st.buildSlidesData(s);
      const safeSlides = JSON.stringify(slides).replace(/<\/script>/gi, '<\\/script>');
      const deckHtml = `<!DOCTYPE html>
<html lang="es"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>Diapositivas — ${esc(s.meta.title)}</title>
<style>
  *{box-sizing:border-box} body{margin:0;background:#0b1120;color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;height:100vh;display:flex;flex-direction:column;}
  .slide{flex:1;display:flex;flex-direction:column;justify-content:center;padding:8vh 10vw;background:radial-gradient(circle at top right,#1e3a8a 0%,#0b1120 72%);}
  .kind{font-size:14px;text-transform:uppercase;letter-spacing:.14em;color:#93c5fd;font-weight:800;margin-bottom:14px;}
  h1{margin:0 0 18px;font-size:clamp(30px,4.8vw,60px);line-height:1.15;}
  .sub{font-size:clamp(18px,2.2vw,28px);color:#bfdbfe;font-weight:600;margin-bottom:18px;}
  .body{font-family:Georgia,serif;font-size:clamp(20px,2.5vw,34px);line-height:1.5;color:#e2e8f0;white-space:pre-wrap;}
  .nav{display:flex;justify-content:space-between;align-items:center;padding:10px 20px;background:#0f172a;border-top:1px solid #1e293b;}
  button{padding:7px 14px;border-radius:8px;border:1px solid #334155;background:#1e293b;color:#fff;font-weight:700;cursor:pointer;}
</style></head><body>
<div class="slide" id="sl"></div>
<div class="nav"><button id="p">← Anterior</button><span id="c"></span><div style="display:flex;gap:8px;"><button id="fs">⛶ Pantalla completa</button><button id="n">Siguiente →</button></div></div>
<script>
const S=${safeSlides};let i=0;
function esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
function r(){const x=S[i];document.getElementById('sl').innerHTML='<div class="kind">'+esc(x.kind)+'</div><h1>'+esc(x.title)+'</h1>'+(x.subtitle?'<div class="sub">'+esc(x.subtitle)+'</div>':'')+(x.body?'<div class="body">'+esc(x.body)+'</div>':'');document.getElementById('c').textContent=(i+1)+' / '+S.length;}
document.getElementById('p').onclick=()=>{if(i>0){i--;r();}};
document.getElementById('n').onclick=()=>{if(i<S.length-1){i++;r();}};
document.getElementById('fs').onclick=()=>{if(!document.fullscreenElement)document.documentElement.requestFullscreen();else document.exitFullscreen();};
window.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key===' '){if(i<S.length-1){i++;r();}}if(e.key==='ArrowLeft'){if(i>0){i--;r();}}});
r();
</script></body></html>`;
      if (options.download) {
        downloadHtmlFile(deckHtml, `${(s.meta.preachDate || 'slides')}_${safeSlug(s.meta.title)}_diapositivas.html`);
        toast('🖥️ Presentación HTML de diapositivas descargada.');
      } else {
        const w = global.open('', '_blank');
        if (w) { w.document.open(); w.document.write(deckHtml); w.document.close(); }
        else downloadHtmlFile(deckHtml, `${safeSlug(s.meta.title)}_diapositivas.html`);
      }
      return;
    } else {
      titlePrefix = 'Manuscrito';
      const blocks = (s.blocks || []).filter(b => options.includePrompts || b.type !== 'prompt');
      bodyHtml = `
        <h1>${esc(s.meta.title)}</h1>
        <p class="meta">${[s.meta.series ? `Serie: ${s.meta.series}` : '', s.meta.passage, s.meta.preachDate].filter(Boolean).map(esc).join(' · ')}</p>
        ${s.core && s.core.homileticalProposition ? `<div class="prop"><strong>Proposición:</strong> ${esc(s.core.homileticalProposition)}</div>` : ''}
        ${blocks.map(b => `
          <section class="sec">
            <h2>${esc(b.title)}</h2>
            ${b.content ? `<div class="sec-body">${esc(b.content).replace(/\[\[([^\]]+)\]\]/g, '<strong>$1</strong>')}</div>` : ''}
          </section>
        `).join('')}
      `;
    }

    const docHtml = `<!DOCTYPE html>
<html lang="es"><head><meta charset="UTF-8"><title>${esc(titlePrefix)} — ${esc(s.meta.title)}</title>
<style>
  body{font-family:Georgia,'Lora',serif;color:#111827;max-width:780px;margin:28px auto;padding:0 22px;line-height:1.65;font-size:15px;}
  h1{font-family:system-ui,sans-serif;margin:0 0 6px;font-size:24px;color:#0f172a;}
  h2{font-family:system-ui,sans-serif;margin:18px 0 6px;font-size:17px;color:#1e3a8a;}
  .meta{font-family:system-ui,sans-serif;color:#475569;font-size:13px;margin:0 0 16px;padding-bottom:10px;border-bottom:2px solid #e2e8f0;}
  .prop{background:#f8fafc;border-left:4px solid #7c3aed;padding:10px 14px;margin-bottom:16px;border-radius:4px;}
  .item{margin:10px 0;} .lvl-2{margin-left:24px;}
  .it-title{font-family:system-ui,sans-serif;font-weight:700;}
  .it-body,.sec-body{white-space:pre-wrap;margin-top:4px;}
  .notes-lines{margin-top:26px;padding-top:12px;border-top:1px solid #cbd5e1;font-family:system-ui,sans-serif;font-size:13px;}
  .line{height:28px;border-bottom:1px solid #cbd5e1;}
  .noprint{margin-bottom:16px;display:flex;gap:8px;}
  .noprint button{padding:7px 14px;border-radius:7px;border:1px solid #cbd5e1;background:#1e3a8a;color:#fff;font-weight:700;cursor:pointer;}
  @media print{.noprint{display:none!important;} body{margin:0;padding:0;}}
</style></head><body>
<div class="noprint"><button onclick="window.print()">🖨️ Imprimir / Guardar como PDF</button></div>
${bodyHtml}
</body></html>`;

    const win = global.open('', '_blank');
    if (win) {
      win.document.open();
      win.document.write(docHtml);
      win.document.close();
    } else {
      downloadHtmlFile(docHtml, `${safeSlug(s.meta.title)}_${kind}.html`);
      toast(`⬇️ Archivo imprimible descargado (${titlePrefix}).`);
    }
  }

  // ============================================================================
  // API PÚBLICA
  // ============================================================================
  global.EBIPodiumMode = Object.freeze({
    VERSION,
    open,
    close,
    exportStandalonePodiumHtml,
    openPrintableDeliverable,
    isOpen: () => ui.open
  });
})(typeof window !== 'undefined' ? window : globalThis);
