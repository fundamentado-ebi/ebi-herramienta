/* ============================================================================
   EBI EXÉGESIS — BÓVEDA PASTORAL Y GESTOR DE SERIES (v23.3 — FASE 4)
   ----------------------------------------------------------------------------
   Módulo transversal de memoria pastoral (estilo Obsidian + Sermon Manager):
     1. Bóveda Pastoral (notas/boveda_notas.json + notas/_index.json):
        - Buscador instantáneo por texto, categoría, #etiqueta, Strong (H/G)
          y pasaje bíblico.
        - Alta, edición, fijado (pin), eliminación e inserción directa como
          bloque dentro del sermón activo en SermonStudio.
        - Exportación/Importación en .json y recuperación de borrador Coolify.
     2. Gestor de Series y Calendario (sermones/_index.json):
        - Panel de métricas (total, series, predicados, en preparación, borradores).
        - Vista por Serie (con botón «+ Nuevo en esta serie») y Vista Cronológica
          por mes/año.
        - Apertura directa en Editor o en Modo Púlpito.
   Exposición global: window.EBINotesVault (0 escrituras en localStorage)
   ============================================================================ */
(function (global) {
  'use strict';

  const VERSION = '23.4-sync';
  const OVERLAY_ID = 'ebiNotesVaultOverlay';

  const ui = {
    open: false,
    activeTab: 'vault',       // 'vault' | 'series'
    loadingVault: false,
    loadingSeries: false,
    // Bóveda
    notes: [],
    vaultFilterQ: '',
    vaultFilterCat: 'all',
    vaultFilterTag: '',
    vaultFilterStrong: '',
    editingNote: null,        // null | noteObj
    savingNote: false,
    // Series y Calendario
    sermons: [],
    seriesSummary: [],
    seriesViewMode: 'by_series', // 'by_series' | 'timeline'
    seriesFilterQ: '',
    seriesFilterName: '',
    seriesFilterStatus: '',
    env: null
  };

  function store() { return global.EBISermonStore || null; }
  function studio() { return global.SermonStudio || null; }
  function podium() { return global.EBIPodiumMode || null; }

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

  function getCatInfo(catId) {
    const st = store();
    const list = (st && st.VAULT_CATEGORIES) || [];
    return list.find(c => c.id === catId) || { id: catId || 'personal', label: catId || 'Apunte', icon: '🗒️' };
  }

  function getStatusLabel(statusId) {
    const st = store();
    const list = (st && st.SERMON_STATUSES) || [];
    const found = list.find(s => s.id === statusId);
    return found ? found.label : (statusId || 'borrador');
  }

  // ============================================================================
  // CARGA DE DATOS (COOLIFY/GITHUB + FALLBACK LOCAL)
  // ============================================================================
  async function loadVaultData(force) {
    const st = store();
    if (!st) return;
    ui.loadingVault = true;
    render();
    try {
      ui.env = await st.detectMode(true);
      const res = await st.getNotesVault(null, { refresh: Boolean(force) });
      if (res && res.ok && res.vault && Array.isArray(res.vault.notes)) {
        ui.notes = res.vault.notes;
      }
    } finally {
      ui.loadingVault = false;
      render();
    }
  }

  async function loadSeriesData(force) {
    const st = store();
    if (!st) return;
    ui.loadingSeries = true;
    render();
    try {
      ui.env = await st.detectMode(true);
      const res = await st.listSermons(null, { refresh: Boolean(force) });
      if (res && res.ok) {
        ui.sermons = Array.isArray(res.items) ? res.items : [];
        ui.seriesSummary = Array.isArray(res.series) ? res.series : [];
      }
    } finally {
      ui.loadingSeries = false;
      render();
    }
  }

  // ============================================================================
  // APERTURA / CIERRE DEL OVERLAY
  // ============================================================================
  async function open(tabName) {
    ui.activeTab = (tabName === 'series') ? 'series' : 'vault';
    ui.open = true;

    let ov = document.getElementById(OVERLAY_ID);
    if (!ov) {
      ov = document.createElement('div');
      ov.id = OVERLAY_ID;
      ov.className = 'env-overlay';
      ov.setAttribute('role', 'dialog');
      ov.setAttribute('aria-modal', 'true');
      ov.setAttribute('aria-label', 'Bóveda Pastoral y Gestor de Series');
      document.body.appendChild(ov);
      bindEvents(ov);
    }

    render();
    if (ui.activeTab === 'vault') await loadVaultData(false);
    else await loadSeriesData(false);
  }

  function close() {
    ui.open = false;
    ui.editingNote = null;
    const ov = document.getElementById(OVERLAY_ID);
    if (ov && ov.parentElement) ov.parentElement.removeChild(ov);
  }

  // ============================================================================
  // ACCIONES DE BÓVEDA PASTORAL
  // ============================================================================
  function startNewNote(preset) {
    const st = store();
    const s = studio() && studio().getState ? (studio().getState().sermon || null) : null;
    const defaultRef = (s && s.meta && s.meta.passage) ? [s.meta.passage] : [];
    const base = st ? st.createEmptyVaultNote(Object.assign({ refs: defaultRef }, preset || {})) : {
      id: '',
      category: 'personal',
      title: '',
      body: '',
      authorOrSource: '',
      refs: defaultRef,
      strongs: [],
      tags: [],
      pinned: false
    };
    ui.editingNote = base;
    render();
    setTimeout(() => {
      const inp = document.getElementById('envNoteTitle');
      if (inp) inp.focus();
    }, 30);
  }

  function startEditNote(noteId) {
    const found = ui.notes.find(n => n.id === noteId);
    if (!found) return;
    ui.editingNote = JSON.parse(JSON.stringify(found));
    render();
  }

  async function saveEditingNote() {
    const st = store();
    if (!st || !ui.editingNote || ui.savingNote) return;

    const title = ((document.getElementById('envNoteTitle') || {}).value || '').trim();
    const category = ((document.getElementById('envNoteCategory') || {}).value || 'personal').trim();
    const body = ((document.getElementById('envNoteBody') || {}).value || '').trim();
    const authorOrSource = ((document.getElementById('envNoteAuthor') || {}).value || '').trim();
    const refsRaw = ((document.getElementById('envNoteRefs') || {}).value || '');
    const strongsRaw = ((document.getElementById('envNoteStrongs') || {}).value || '');
    const tagsRaw = ((document.getElementById('envNoteTags') || {}).value || '');
    const pinned = Boolean((document.getElementById('envNotePinned') || {}).checked);

    if (!title && !body) {
      toast('⚠️ Escribe al menos un título o contenido para la nota.');
      return;
    }

    const payload = Object.assign({}, ui.editingNote, {
      title: title || 'Apunte pastoral',
      category,
      body,
      authorOrSource,
      refs: refsRaw.split(',').map(x => x.trim()).filter(Boolean),
      strongs: strongsRaw.split(',').map(x => x.trim().toUpperCase()).filter(Boolean),
      tags: tagsRaw.split(',').map(x => x.trim().toLowerCase().replace(/^#/, '')).filter(Boolean),
      pinned
    });

    ui.savingNote = true;
    render();
    try {
      const res = await st.saveVaultNote(payload);
      if (res.ok) {
        const saved = res.note || payload;
        const idx = ui.notes.findIndex(n => n.id === saved.id);
        if (idx >= 0) ui.notes[idx] = saved;
        else ui.notes.unshift(saved);
        ui.editingNote = null;
        toast(res.savedLocally
          ? '💾 Nota guardada en memoria local (usa «⬇️ .json» para respaldar tu bóveda).'
          : '☁️ Nota sincronizada en GitHub (notas/boveda_notas.json).');
        if (studio() && typeof studio().refreshWorkbenchInputs === 'function') {
          studio().refreshWorkbenchInputs();
        }
      } else {
        toast('❌ ' + (res.error || 'No se pudo guardar la nota.'));
      }
    } finally {
      ui.savingNote = false;
      render();
    }
  }

  async function togglePinNote(noteId) {
    const st = store();
    const found = ui.notes.find(n => n.id === noteId);
    if (!st || !found) return;
    const updated = Object.assign({}, found, { pinned: !found.pinned });
    const res = await st.saveVaultNote(updated);
    if (res.ok) {
      const idx = ui.notes.findIndex(n => n.id === noteId);
      if (idx >= 0) ui.notes[idx] = res.note || updated;
      render();
    } else {
      toast('❌ ' + (res.error || 'Error actualizando nota.'));
    }
  }

  async function removeNote(noteId, title) {
    const st = store();
    if (!st) return;
    if (!global.confirm(`¿Eliminar la nota «${title}» de tu Bóveda Pastoral?`)) return;
    const res = await st.deleteVaultNote(noteId);
    if (res.ok) {
      ui.notes = ui.notes.filter(n => n.id !== noteId);
      render();
      toast('🗑️ Nota eliminada de la Bóveda.');
    } else {
      toast('❌ ' + (res.error || 'No se pudo eliminar la nota.'));
    }
  }

  function insertNoteIntoActiveSermon(noteId) {
    const found = ui.notes.find(n => n.id === noteId);
    if (!found) return;
    if (studio() && typeof studio().insertVaultNote === 'function') {
      studio().insertVaultNote(found);
      close();
    } else {
      toast('⚠️ Abre la pestaña 8. Sermón y Púlpito para insertar la nota.');
    }
  }

  async function handleImportVaultJson() {
    const st = store();
    if (!st) return;
    try {
      const file = await st.pickJsonFile();
      if (!file) return;
      const merge = global.confirm('¿Deseas COMBINAR las notas del archivo con las actuales?\n(Aceptar = Combinar · Cancelar = Reemplazar)');
      const res = await st.importVaultJsonFile(file, { merge });
      if (res.ok) {
        ui.notes = res.notes || [];
        if (ui.env && ui.env.canUseGithub && global.confirm('¿Sincronizar la bóveda importada hacia GitHub ahora?')) {
          await st.replaceNotesVault(ui.notes);
          toast(`☁️ Bóveda sincronizada en GitHub (${ui.notes.length} notas).`);
        } else {
          toast(`📂 Bóveda cargada (${ui.notes.length} notas).`);
        }
        render();
      }
    } catch (e) {
      toast('❌ Error importando bóveda: ' + e.message);
    }
  }

  function handleExportVaultJson() {
    const st = store();
    if (!st) return;
    const r = st.exportVaultJson(ui.notes);
    if (r && r.ok) toast(`⬇️ Bóveda exportada: ${r.filename}`);
  }

  // ============================================================================
  // ACCIONES DE SERIES Y CALENDARIO
  // ============================================================================
  async function openSermonFromManager(pathStr, launchPodium) {
    const st = store();
    if (!st) return;
    if (launchPodium) {
      const res = await st.getSermon({ path: pathStr });
      if (!res.ok || !res.sermon) {
        toast('❌ ' + (res.error || 'No se pudo abrir el sermón.'));
        return;
      }
      if (studio() && typeof studio().applyExternalSermonUpdate === 'function') {
        studio().applyExternalSermonUpdate(res.sermon, { markDirty: false });
      }
      close();
      if (podium()) podium().open(res.sermon);
      return;
    }
    if (studio() && typeof studio().openSermonByPath === 'function') {
      close();
      await studio().openSermonByPath(pathStr);
    }
  }

  function createSermonInSeries(seriesName) {
    if (studio() && typeof studio().newSermonInSeries === 'function') {
      close();
      studio().newSermonInSeries(seriesName);
    }
  }

  // ============================================================================
  // RENDERIZADO
  // ============================================================================
  function renderVaultTab() {
    const st = store();
    const cats = (st && st.VAULT_CATEGORIES) || [];
    const filtered = st
      ? st.filterVaultNotes(ui.notes, {
          category: ui.vaultFilterCat === 'all' ? '' : ui.vaultFilterCat,
          tag: ui.vaultFilterTag,
          strong: ui.vaultFilterStrong,
          q: ui.vaultFilterQ
        })
      : ui.notes;

    // Top tags y strongs frecuentes
    const tagMap = new Map();
    const strongMap = new Map();
    ui.notes.forEach(n => {
      (n.tags || []).forEach(t => tagMap.set(t, (tagMap.get(t) || 0) + 1));
      (n.strongs || []).forEach(s => strongMap.set(s, (strongMap.get(s) || 0) + 1));
    });
    const topTags = Array.from(tagMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 12);
    const topStrongs = Array.from(strongMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 10);

    const editorHtml = ui.editingNote ? `
      <div class="env-editor-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <strong>${ui.editingNote.createdAt && ui.notes.some(n => n.id === ui.editingNote.id) ? '✏️ Editar Nota Pastoral' : '✨ Nueva Nota en Bóveda Pastoral'}</strong>
          <button type="button" class="env-btn sm" data-env-action="cancel-note">Cancelar</button>
        </div>
        <div class="env-form-grid">
          <div class="env-field span-2">
            <label for="envNoteTitle">Título</label>
            <input id="envNoteTitle" class="env-input" value="${esc(ui.editingNote.title)}" placeholder="Ej. Ilustración del documento de deuda clavado en la cruz" />
          </div>
          <div class="env-field">
            <label for="envNoteCategory">Categoría</label>
            <select id="envNoteCategory" class="env-select">
              ${cats.map(c => `<option value="${esc(c.id)}" ${ui.editingNote.category === c.id ? 'selected' : ''}>${c.icon} ${esc(c.label)}</option>`).join('')}
            </select>
          </div>
          <div class="env-field">
            <label for="envNoteAuthor">Autor / Fuente (opcional)</label>
            <input id="envNoteAuthor" class="env-input" value="${esc(ui.editingNote.authorOrSource || '')}" placeholder="Ej. Spurgeon, Notas propias…" />
          </div>
          <div class="env-field">
            <label for="envNoteRefs">Pasajes (separados por coma)</label>
            <input id="envNoteRefs" class="env-input" value="${esc((ui.editingNote.refs || []).join(', '))}" placeholder="Col 2:14, Ro 8:1" />
          </div>
          <div class="env-field">
            <label for="envNoteStrongs">Strongs (separados por coma)</label>
            <input id="envNoteStrongs" class="env-input" value="${esc((ui.editingNote.strongs || []).join(', '))}" placeholder="G5498, H2617" />
          </div>
          <div class="env-field span-2">
            <label for="envNoteTags">Etiquetas (#temas separados por coma)</label>
            <input id="envNoteTags" class="env-input" value="${esc((ui.editingNote.tags || []).join(', '))}" placeholder="gracia, perdon, cruz, fe" />
          </div>
        </div>
        <div class="env-field">
          <label for="envNoteBody">Contenido</label>
          <textarea id="envNoteBody" class="env-textarea" rows="4" data-ebi-no-rich="1" data-no-rich-notes="1" placeholder="Escribe aquí la ilustración, cita, apunte exegético o doctrinal…">${esc(ui.editingNote.body || '')}</textarea>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
          <label style="display:inline-flex;align-items:center;gap:6px;font-size:0.82rem;font-weight:700;cursor:pointer;">
            <input id="envNotePinned" type="checkbox" ${ui.editingNote.pinned ? 'checked' : ''} /> 📌 Fijar arriba
          </label>
          <button type="button" class="env-btn primary" data-env-action="save-note" ${ui.savingNote ? 'disabled' : ''}>${ui.savingNote ? 'Guardando…' : '💾 Guardar Nota'}</button>
        </div>
      </div>
    ` : '';

    return `
      <div class="env-filter-bar">
        <input type="text" class="env-input" style="flex:2;min-width:210px;" data-env-filter="vaultQ" value="${esc(ui.vaultFilterQ)}" placeholder="🔎 Buscar por palabra, pasaje, autor, #tema o Strong (G3056, H7225)…" />
        <select class="env-select" style="min-width:150px;" data-env-filter="vaultCat">
          <option value="all">Todas las categorías (${ui.notes.length})</option>
          ${cats.map(c => `<option value="${esc(c.id)}" ${ui.vaultFilterCat === c.id ? 'selected' : ''}>${c.icon} ${esc(c.label)}</option>`).join('')}
        </select>
        <button type="button" class="env-btn primary" data-env-action="new-note">➕ Nueva Nota</button>
        <button type="button" class="env-btn sm" data-env-action="refresh-vault" title="Recargar desde GitHub">🔄</button>
        <button type="button" class="env-btn sm" data-env-action="import-vault" title="Importar archivo JSON de bóveda">📁 Importar</button>
        <button type="button" class="env-btn sm" data-env-action="export-vault" title="Descargar respaldo JSON de tu bóveda">⬇️ .json</button>
      </div>

      ${(topTags.length || topStrongs.length) ? `
        <div class="env-chips-row">
          ${ui.vaultFilterTag || ui.vaultFilterStrong ? `<button type="button" class="env-chip active" data-env-action="clear-vault-chips">✕ Limpiar filtros</button>` : ''}
          ${topTags.map(([t, cnt]) => `<button type="button" class="env-chip ${ui.vaultFilterTag === t ? 'active' : ''}" data-env-tag="${esc(t)}">#${esc(t)} (${cnt})</button>`).join('')}
          ${topStrongs.map(([s, cnt]) => `<button type="button" class="env-chip ${ui.vaultFilterStrong === s ? 'active' : ''}" data-env-strong="${esc(s)}">${esc(s)} (${cnt})</button>`).join('')}
        </div>
      ` : ''}

      ${editorHtml}

      ${ui.loadingVault ? '<div class="env-empty">Cargando Bóveda Pastoral…</div>' : (
        filtered.length ? `
          <div class="env-notes-grid">
            ${filtered.map(n => {
              const cat = getCatInfo(n.category);
              return `
                <article class="env-note-card ${n.pinned ? 'is-pinned' : ''}">
                  <div class="env-note-head">
                    <span>${cat.icon} ${esc(cat.label)}</span>
                    <span>${n.pinned ? '📌 Fijada' : (n.updatedAt ? esc(String(n.updatedAt).slice(0, 10)) : '')}</span>
                  </div>
                  <div class="env-note-title">${esc(n.title)}</div>
                  <div class="env-note-body">${esc(n.body)}</div>
                  ${n.authorOrSource ? `<div style="font-size:0.75rem;color:var(--env-muted);font-style:italic;">— ${esc(n.authorOrSource)}</div>` : ''}
                  <div class="env-note-meta">
                    ${(n.refs || []).map(r => `<span class="env-badge">📖 ${esc(r)}</span>`).join('')}
                    ${(n.strongs || []).map(s => `<span class="env-badge strong">${esc(s)}</span>`).join('')}
                    ${(n.tags || []).map(t => `<span class="env-badge">#${esc(t)}</span>`).join('')}
                  </div>
                  <div class="env-note-actions">
                    <button type="button" class="env-btn primary sm" data-env-action="insert-note" data-id="${esc(n.id)}">➕ Al sermón</button>
                    <button type="button" class="env-btn sm" data-env-action="edit-note" data-id="${esc(n.id)}">✏️ Editar</button>
                    <button type="button" class="env-btn sm" data-env-action="pin-note" data-id="${esc(n.id)}">${n.pinned ? 'Quitar pin' : '📌'}</button>
                    <button type="button" class="env-btn danger sm" data-env-action="del-note" data-id="${esc(n.id)}" data-title="${esc(n.title)}">🗑️</button>
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        ` : `<div class="env-empty">No se encontraron notas con este filtro.<br>Crea tu primera ilustración, cita o nota exegética con <strong>➕ Nueva Nota</strong> o envía bloques desde el Constructor de Sermón con <strong>🏛️ A Bóveda</strong>.</div>`
      )}
    `;
  }

  function renderSeriesTab() {
    const st = store();
    const statuses = (st && st.SERMON_STATUSES) || [];
    const filtered = st
      ? st.filterSermonIndex(ui.sermons, {
          q: ui.seriesFilterQ,
          series: ui.seriesFilterName,
          status: ui.seriesFilterStatus
        })
      : ui.sermons;

    const total = ui.sermons.length;
    const preachedCount = ui.sermons.filter(s => s.status === 'predicado').length;
    const readyCount = ui.sermons.filter(s => s.status === 'listo').length;
    const prepCount = ui.sermons.filter(s => s.status === 'en_preparacion' || s.status === 'borrador').length;

    let listHtml = '';
    if (ui.loadingSeries) {
      listHtml = '<div class="env-empty">Consultando índice de sermones en GitHub…</div>';
    } else if (!filtered.length) {
      listHtml = '<div class="env-empty">No hay sermones que coincidan con el filtro actual.</div>';
    } else if (ui.seriesViewMode === 'timeline') {
      // Agrupar por YYYY-MM
      const byMonth = new Map();
      filtered.forEach(s => {
        const key = (s.preachDate && /^\d{4}-\d{2}/.test(s.preachDate)) ? s.preachDate.slice(0, 7) : 'Sin fecha';
        if (!byMonth.has(key)) byMonth.set(key, []);
        byMonth.get(key).push(s);
      });
      const keys = Array.from(byMonth.keys()).sort((a, b) => b.localeCompare(a));
      listHtml = keys.map(k => `
        <div class="env-series-group">
          <div class="env-series-head">
            <strong>📅 ${esc(k)}</strong>
            <span class="env-badge">${byMonth.get(k).length} sermón(es)</span>
          </div>
          <div class="env-series-list">
            ${byMonth.get(k).map(renderSermonRow).join('')}
          </div>
        </div>
      `).join('');
    } else {
      // Agrupar por Serie
      const bySeries = new Map();
      filtered.forEach(s => {
        const key = (s.series && s.series.trim()) ? s.series.trim() : 'Sermones Independientes';
        if (!bySeries.has(key)) bySeries.set(key, []);
        bySeries.get(key).push(s);
      });
      const keys = Array.from(bySeries.keys()).sort((a, b) => a.localeCompare(b, 'es'));
      listHtml = keys.map(k => {
        const arr = bySeries.get(k);
        const preachedInSeries = arr.filter(x => x.status === 'predicado').length;
        return `
          <div class="env-series-group">
            <div class="env-series-head">
              <div>
                <strong>📚 ${esc(k)}</strong>
                <span class="env-badge" style="margin-left:6px;">${arr.length} sermón(es) · ${preachedInSeries} predicado(s)</span>
              </div>
              <button type="button" class="env-btn sm" data-env-action="new-in-series" data-series="${esc(k === 'Sermones Independientes' ? '' : k)}">➕ Nuevo en esta serie</button>
            </div>
            <div class="env-series-list">
              ${arr.map(renderSermonRow).join('')}
            </div>
          </div>
        `;
      }).join('');
    }

    return `
      <div class="env-stats-grid">
        <div class="env-stat-card"><span class="env-stat-val">${total}</span><span class="env-stat-lbl">Total Sermones</span></div>
        <div class="env-stat-card"><span class="env-stat-val">${ui.seriesSummary.length}</span><span class="env-stat-lbl">Series Activas</span></div>
        <div class="env-stat-card"><span class="env-stat-val" style="color:#15803d;">${preachedCount}</span><span class="env-stat-lbl">Predicados</span></div>
        <div class="env-stat-card"><span class="env-stat-val" style="color:#2563eb;">${readyCount}</span><span class="env-stat-lbl">Listos Púlpito</span></div>
        <div class="env-stat-card"><span class="env-stat-val" style="color:#d97706;">${prepCount}</span><span class="env-stat-lbl">En Preparación</span></div>
      </div>

      <div class="env-filter-bar">
        <input type="text" class="env-input" style="flex:2;min-width:190px;" data-env-filter="seriesQ" value="${esc(ui.seriesFilterQ)}" placeholder="🔎 Buscar sermón por título, pasaje, serie o etiqueta…" />
        <select class="env-select" style="min-width:140px;" data-env-filter="seriesName">
          <option value="">Todas las series</option>
          ${ui.seriesSummary.map(sr => `<option value="${esc(sr.name)}" ${ui.seriesFilterName === sr.name ? 'selected' : ''}>${esc(sr.name)} (${sr.count})</option>`).join('')}
        </select>
        <select class="env-select" style="min-width:130px;" data-env-filter="seriesStatus">
          <option value="">Todos los estados</option>
          ${statuses.map(o => `<option value="${esc(o.id)}" ${ui.seriesFilterStatus === o.id ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
        </select>
        <button type="button" class="env-btn sm ${ui.seriesViewMode === 'by_series' ? 'primary' : ''}" data-env-action="mode-series">📚 Por Serie</button>
        <button type="button" class="env-btn sm ${ui.seriesViewMode === 'timeline' ? 'primary' : ''}" data-env-action="mode-timeline">📅 Calendario</button>
        <button type="button" class="env-btn sm" data-env-action="refresh-series" title="Actualizar índice desde GitHub">🔄</button>
      </div>

      ${listHtml}
    `;
  }

  function renderSermonRow(it) {
    return `
      <div class="env-sermon-row">
        <div style="flex:1;min-width:220px;">
          <div style="font-weight:800;font-size:0.9rem;">${esc(it.title)}</div>
          <div style="font-size:0.77rem;color:var(--env-muted);margin-top:2px;">
            ${[it.passage, it.preachDate || 'Sin fecha', `~${it.estimatedMinutes || 0} min`, `${it.blockCount || 0} bloques`].filter(Boolean).map(esc).join(' · ')}
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <span class="env-badge">${esc(getStatusLabel(it.status))}</span>
          <button type="button" class="env-btn primary sm" data-env-action="open-sermon" data-path="${esc(it.path)}">✏️ Editar</button>
          <button type="button" class="env-btn success sm" data-env-action="podium-sermon" data-path="${esc(it.path)}">🎙️ Púlpito</button>
        </div>
      </div>
    `;
  }

  function render() {
    const ov = document.getElementById(OVERLAY_ID);
    if (!ov || !ui.open) return;

    ov.innerHTML = `
      <div class="env-shell">
        <div class="env-header">
          <div class="env-tabs" role="tablist">
            <button type="button" class="env-tab ${ui.activeTab === 'vault' ? 'active' : ''}" data-env-tab="vault" role="tab" aria-selected="${ui.activeTab === 'vault'}">🏛️ Bóveda Pastoral (${ui.notes.length})</button>
            <button type="button" class="env-tab ${ui.activeTab === 'series' ? 'active' : ''}" data-env-tab="series" role="tab" aria-selected="${ui.activeTab === 'series'}">📅 Series y Calendario (${ui.sermons.length})</button>
          </div>
          <div class="env-header-actions">
            <button type="button" class="env-btn" data-env-action="close">✕ Cerrar</button>
          </div>
        </div>
        <div class="env-body">
          ${ui.activeTab === 'vault' ? renderVaultTab() : renderSeriesTab()}
        </div>
      </div>
    `;
  }

  // ============================================================================
  // EVENTOS DELEGADOS
  // ============================================================================
  function bindEvents(ov) {
    ov.addEventListener('click', async (ev) => {
      if (ev.target === ov) { close(); return; }
      const el = ev.target.closest('[data-env-tab], [data-env-action], [data-env-tag], [data-env-strong]');
      if (!el) return;

      if (el.dataset.envTab) {
        ui.activeTab = el.dataset.envTab;
        render();
        if (ui.activeTab === 'vault') await loadVaultData(false);
        else await loadSeriesData(false);
        return;
      }

      if (el.dataset.envTag) {
        ui.vaultFilterTag = ui.vaultFilterTag === el.dataset.envTag ? '' : el.dataset.envTag;
        render();
        return;
      }

      if (el.dataset.envStrong) {
        ui.vaultFilterStrong = ui.vaultFilterStrong === el.dataset.envStrong ? '' : el.dataset.envStrong;
        render();
        return;
      }

      const act = el.dataset.envAction;
      if (act === 'close') { close(); return; }
      if (act === 'new-note') { startNewNote(); return; }
      if (act === 'cancel-note') { ui.editingNote = null; render(); return; }
      if (act === 'save-note') { await saveEditingNote(); return; }
      if (act === 'edit-note') { startEditNote(el.dataset.id); return; }
      if (act === 'pin-note') { await togglePinNote(el.dataset.id); return; }
      if (act === 'del-note') { await removeNote(el.dataset.id, el.dataset.title); return; }
      if (act === 'insert-note') { insertNoteIntoActiveSermon(el.dataset.id); return; }
      if (act === 'refresh-vault') { await loadVaultData(true); toast('🔄 Bóveda actualizada.'); return; }
      if (act === 'import-vault') { await handleImportVaultJson(); return; }
      if (act === 'export-vault') { handleExportVaultJson(); return; }
      if (act === 'clear-vault-chips') { ui.vaultFilterTag = ''; ui.vaultFilterStrong = ''; render(); return; }
      if (act === 'mode-series') { ui.seriesViewMode = 'by_series'; render(); return; }
      if (act === 'mode-timeline') { ui.seriesViewMode = 'timeline'; render(); return; }
      if (act === 'refresh-series') { await loadSeriesData(true); toast('🔄 Índice de series actualizado.'); return; }
      if (act === 'open-sermon') { await openSermonFromManager(el.dataset.path, false); return; }
      if (act === 'podium-sermon') { await openSermonFromManager(el.dataset.path, true); return; }
      if (act === 'new-in-series') { createSermonInSeries(el.dataset.series || ''); return; }
    });

    ov.addEventListener('input', (ev) => {
      const el = ev.target;
      const f = el.dataset.envFilter;
      if (!f) return;
      const caret = el.selectionStart;
      if (f === 'vaultQ') ui.vaultFilterQ = el.value;
      else if (f === 'seriesQ') ui.seriesFilterQ = el.value;
      else return;
      render();
      const refocused = ov.querySelector(`[data-env-filter="${f}"]`);
      if (refocused) {
        refocused.focus();
        try { refocused.setSelectionRange(caret, caret); } catch (e) {}
      }
    });

    ov.addEventListener('change', (ev) => {
      const el = ev.target;
      const f = el.dataset.envFilter;
      if (!f) return;
      if (f === 'vaultCat') ui.vaultFilterCat = el.value;
      else if (f === 'seriesName') ui.seriesFilterName = el.value;
      else if (f === 'seriesStatus') ui.seriesFilterStatus = el.value;
      render();
    });
  }

  global.addEventListener('keydown', (ev) => {
    if (ui.open && ev.key === 'Escape') {
      ev.preventDefault();
      close();
    }
  });

  // ============================================================================
  // API PÚBLICA
  // ============================================================================
  global.EBINotesVault = Object.freeze({
    VERSION,
    open,
    openVault: () => open('vault'),
    openSeries: () => open('series'),
    close,
    isOpen: () => ui.open
  });
})(typeof window !== 'undefined' ? window : globalThis);
