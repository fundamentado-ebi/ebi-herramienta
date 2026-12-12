/* ============================================================================
   EBI EXÉGESIS — VERSÍCULOS INTERACTIVOS, MENÚ CONTEXTUAL Y NOTAS COMPARTIDAS
   (v23.10)
   ----------------------------------------------------------------------------
   • Clic izquierdo sobre cualquier píldora de versículo (v.15, v.16…) en
     1. Morfología, 2. Markup, 3. Fraseo DIALS, 4. Arqueo / Arcing y
     5. Diagramming:
       - Resalta la píldora activa y, SOLO si el panel lateral «📖 Biblia»
         está abierto, selecciona, centra y resalta ese versículo en la Biblia
         (manteniendo tu versión de lectura).
   • Clic derecho sobre cualquier píldora de versículo (v.15, v.16…):
       - Abre el menú contextual completo del versículo:
         1) 📝 Agregar / editar nota del versículo (compartida entre módulos)
         2) 📚 Comparar versiones (LBLA · RVR1960 · NVI · NTV…)
         3) 🏛️ Ver Interlineal del versículo (TAGNT+ / TAHOT+)
         4) ↳ Enviar versículo al Cuaderno / Notas (sin duplicar)
         5) 📋 Copiar versículo con cita
         6) 📖 Abrir en panel Biblia (si estaba cerrado)
         7) 🎤 Enviar como bloque a Sermón (si tiene acceso)
         8) 🗑️ Eliminar nota del versículo (si ya existe nota)
   • Persistencia en archivos de estudio vía EBIStudiesStore (GitHub / PC .json
     y avances provisionales), con 0 escrituras en localStorage aquí.
   Exposición global: window.EBIVerseNotes
   ============================================================================ */
(function (global) {
  'use strict';

  const VERSION = '23.10';
  const MODAL_ID = 'ebiVerseNoteModal';
  const CTX_ID = 'ebiVerseCtxMenu';

  const MOUNT_META = {
    morphologyGuidedStudioMount: { studioId: 'morphology', label: '1. Morfología',   api: () => global.MorphologyStudio },
    markupGuidedStudioMount:     { studioId: 'markup',     label: '2. Markup',       api: () => global.MarkupStudio },
    phrasingGuidedStudioMount:   { studioId: 'phrasing',   label: '3. Fraseo DIALS', api: () => global.PhrasingStudio },
    arcingGuidedStudioMount:     { studioId: 'arcing',     label: '4. Arcing',       api: () => global.ArcingStudio },
    diagrammingStudioMount:      { studioId: 'diagramming',label: '5. Diagramming',  api: () => global.DiagrammingStudio }
  };

  // Mapa en memoria de notas compartidas: key -> { key, bookName, chapter, verse, ref, note, verseText, sourceModule, inNotebook, updatedAt }
  let notesMap = {};
  let activeModal = null;
  let activeCtx = null;
  let activeVerseKey = '';
  let refreshTimer = null;

  function esc(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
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

  function normBook(name) {
    return String(name || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .trim();
  }

  function parseRefHeader(refStr) {
    const clean = String(refStr || '').replace(/\([^)]*\)/g, '').trim();
    const m = clean.match(/^([1-3]?\s*[a-zA-ZáéíóúÁÉÍÓÚñÑ\.]+)\s+(\d+)/);
    if (!m) return { bookName: '', chapter: 0 };
    return { bookName: m[1].trim(), chapter: parseInt(m[2], 10) || 1 };
  }

  function resolvePassageContext(studioId) {
    let st = null;
    if (studioId === 'morphology' && global.MorphologyStudio?.getState) st = global.MorphologyStudio.getState();
    else if (studioId === 'markup' && global.MarkupStudio?.getState) st = global.MarkupStudio.getState();
    else if (studioId === 'phrasing' && global.PhrasingStudio?.getState) st = global.PhrasingStudio.getState();
    else if (studioId === 'arcing' && global.ArcingStudio?.getState) st = global.ArcingStudio.getState();
    else if (studioId === 'diagramming' && global.DiagrammingStudio?.getState) st = global.DiagrammingStudio.getState();

    const bm = (st && st.bibleMeta && typeof st.bibleMeta === 'object') ? st.bibleMeta : null;
    const passageRef = (st && st.passageRef) ? String(st.passageRef).trim() : '';

    let bookName = (bm && bm.bookName) ? String(bm.bookName).trim() : '';
    let chapter = (bm && bm.chapter) ? (parseInt(bm.chapter, 10) || 1) : 0;
    let version = (bm && bm.version) ? String(bm.version).trim() : '';

    if (!bookName && passageRef) {
      const parsed = parseRefHeader(passageRef);
      bookName = parsed.bookName;
      chapter = parsed.chapter;
    }

    if (!bookName) {
      const bookEl = document.getElementById('bibleBook');
      const chEl = document.getElementById('bibleChapter');
      if (bookEl && bookEl.value) bookName = String(bookEl.value).split('|')[0].trim();
      if (chEl && chEl.value) chapter = parseInt(chEl.value, 10) || 1;
    }

    if (!version) {
      const verEl = document.getElementById('phrasingBibleVersion');
      version = (verEl && verEl.value) ? String(verEl.value).trim() : 'LBLA';
    }

    return { bookName, chapter: chapter || 1, version, passageRef, state: st };
  }

  function buildKey(bookName, chapter, verse, fallbackRef) {
    const vClean = String(verse || '').replace(/^v\.?\s*/i, '').trim();
    const bNorm = normBook(bookName);
    if (bNorm && chapter) {
      return `${bNorm}|${Number(chapter) || 1}|${vClean}`;
    }
    const fNorm = normBook(fallbackRef || 'pasaje');
    return `${fNorm || 'pasaje'}|0|${vClean}`;
  }

  function buildDisplayRef(bookName, chapter, verse, fallbackRef) {
    const vClean = String(verse || '').replace(/^v\.?\s*/i, '').trim();
    if (bookName && chapter) return `${bookName} ${chapter}:${vClean}`;
    if (fallbackRef) return `${fallbackRef} · v.${vClean}`;
    return `Versículo ${vClean}`;
  }

  function getNote(bookName, chapter, verse, fallbackRef) {
    const key = buildKey(bookName, chapter, verse, fallbackRef);
    return notesMap[key] || null;
  }

  function getNoteForStudioVerse(studioId, verse) {
    const ctx = resolvePassageContext(studioId);
    return getNote(ctx.bookName, ctx.chapter, verse, ctx.passageRef);
  }

  function listNotesForPassage(bookName, chapter, fallbackRef) {
    const bNorm = normBook(bookName);
    const chNum = Number(chapter) || 0;
    return Object.values(notesMap)
      .filter(rec => {
        if (!rec || !rec.note || !rec.note.trim()) return false;
        if (bNorm && chNum) {
          return normBook(rec.bookName) === bNorm && Number(rec.chapter) === chNum;
        }
        return !fallbackRef || rec.key.startsWith(`${normBook(fallbackRef)}|`);
      })
      .sort((a, b) => (parseInt(a.verse, 10) || 0) - (parseInt(b.verse, 10) || 0));
  }

  function getAllNotes() {
    return Object.values(notesMap)
      .filter(rec => rec && rec.note && rec.note.trim())
      .sort((a, b) => {
        const cmpBook = String(a.bookName || '').localeCompare(String(b.bookName || ''), 'es');
        if (cmpBook !== 0) return cmpBook;
        if ((Number(a.chapter) || 0) !== (Number(b.chapter) || 0)) return (Number(a.chapter) || 0) - (Number(b.chapter) || 0);
        return (parseInt(a.verse, 10) || 0) - (parseInt(b.verse, 10) || 0);
      });
  }

  function setNoteRecord(rec) {
    if (!rec || !rec.key) return null;
    const cleanNote = String(rec.note || '').trim();
    if (!cleanNote) {
      delete notesMap[rec.key];
    } else {
      notesMap[rec.key] = {
        key: rec.key,
        bookName: String(rec.bookName || '').trim(),
        chapter: Number(rec.chapter) || 1,
        verse: String(rec.verse || '').replace(/^v\.?\s*/i, '').trim(),
        ref: String(rec.ref || buildDisplayRef(rec.bookName, rec.chapter, rec.verse)).trim(),
        note: cleanNote,
        verseText: String(rec.verseText || '').trim(),
        sourceModule: String(rec.sourceModule || '').trim(),
        inNotebook: Boolean(rec.inNotebook),
        updatedAt: new Date().toISOString()
      };
    }
    notifyChanged();
    return notesMap[rec.key] || null;
  }

  function deleteNoteByKey(key) {
    if (!key || !notesMap[key]) return;
    delete notesMap[key];
    notifyChanged();
  }

  function clearAll() {
    notesMap = {};
    activeVerseKey = '';
    closeContextMenu();
    closeModal();
    notifyChanged();
  }

  function exportData() {
    return {
      schemaVersion: 'ebi-verse-notes-v1',
      notes: JSON.parse(JSON.stringify(notesMap))
    };
  }

  function importData(payload) {
    const src = (payload && payload.notes && typeof payload.notes === 'object')
      ? payload.notes
      : ((payload && typeof payload === 'object') ? payload : {});
    const clean = {};
    Object.entries(src).forEach(([k, v]) => {
      if (!v || typeof v !== 'object' || !String(v.note || '').trim()) return;
      const key = String(v.key || k);
      clean[key] = {
        key,
        bookName: String(v.bookName || '').trim(),
        chapter: Number(v.chapter) || 1,
        verse: String(v.verse || '').replace(/^v\.?\s*/i, '').trim(),
        ref: String(v.ref || buildDisplayRef(v.bookName, v.chapter, v.verse)).trim(),
        note: String(v.note || '').trim(),
        verseText: String(v.verseText || '').trim(),
        sourceModule: String(v.sourceModule || '').trim(),
        inNotebook: Boolean(v.inNotebook),
        updatedAt: v.updatedAt || new Date().toISOString()
      };
    });
    notesMap = clean;
    notifyChanged();
  }

  function notifyChanged() {
    scheduleRefreshBadges();
    if (global.EBISideRailPro && typeof global.EBISideRailPro.onDeskStateChange === 'function') {
      try { global.EBISideRailPro.onDeskStateChange(); } catch (e) {}
    }
  }

  function syncOpenBibleToVerse(bookName, chapter, verse) {
    if (!bookName || !chapter || !verse) return false;
    if (global.EBISideRailPro && typeof global.EBISideRailPro.syncVerseIfBibleOpen === 'function') {
      try {
        return Boolean(global.EBISideRailPro.syncVerseIfBibleOpen(bookName, chapter, verse));
      } catch (e) {}
    }
    return false;
  }

  function resolveVerseTextFromContext(ctx, verse) {
    const vClean = String(verse || '').replace(/^v\.?\s*/i, '').trim();
    const st = ctx && ctx.state;
    if (st && Array.isArray(st.verses)) {
      const hit = st.verses.find(x => String(x.verse) === vClean);
      if (hit && hit.text) return String(hit.text).trim();
    }
    if (st && Array.isArray(st.lines)) {
      const parts = st.lines.filter(l => String(l.verse) === vClean).map(l => String(l.text || '').trim()).filter(Boolean);
      if (parts.length) return parts.join(' ');
    }
    if (st && Array.isArray(st.propositions)) {
      const parts = st.propositions.filter(p => String(p.verse) === vClean).map(p => String(p.text || '').trim()).filter(Boolean);
      if (parts.length) return parts.join(' ');
    }
    return '';
  }

  function detectModuleLabel(studioId) {
    if (studioId === 'morphology') return '1. Morfología';
    if (studioId === 'markup') {
      let lensPart = '';
      try {
        const ms = global.MarkupStudio?.getState?.();
        if (ms && ms.currentStep >= 1 && ms.currentStep <= 7) lensPart = ` · Lente ${ms.currentStep}`;
      } catch (e) {}
      return `2. Markup${lensPart}`;
    }
    if (studioId === 'phrasing') return '3. Fraseo DIALS';
    if (studioId === 'arcing') return '4. Arcing';
    if (studioId === 'diagramming') return '5. Diagramming';
    return 'Mesa de Trabajo';
  }

  function buildTargetInfo(info) {
    const opts = info || {};
    const studioId = opts.studioId || '';
    const vClean = String(opts.verse || '').replace(/^v\.?\s*/i, '').trim();
    if (!vClean) return null;

    const ctx = resolvePassageContext(studioId);
    const bookName = opts.bookName || ctx.bookName || '';
    const chapter = Number(opts.chapter || ctx.chapter) || 1;
    const version = opts.version || ctx.version || 'LBLA';
    const key = buildKey(bookName, chapter, vClean, ctx.passageRef);
    const ref = buildDisplayRef(bookName, chapter, vClean, ctx.passageRef);
    const existing = notesMap[key] || null;
    const verseText = String(opts.verseText || '').trim() || (existing && existing.verseText) || resolveVerseTextFromContext(ctx, vClean);

    return {
      key,
      bookName,
      chapter,
      version,
      verse: vClean,
      ref,
      verseText,
      studioId,
      sourceModule: detectModuleLabel(studioId),
      existing
    };
  }

  // ============================================================================
  // CLIC IZQUIERDO: SINCRONIZA EN BIBLIA SOLO SI EL PANEL BIBLIA ESTÁ ABIERTO
  // ============================================================================
  function onVerseClick(ev, info) {
    if (ev) {
      ev.preventDefault();
      ev.stopPropagation();
    }
    closeContextMenu();
    const t = buildTargetInfo(info);
    if (!t) return;

    activeVerseKey = t.key;
    syncOpenBibleToVerse(t.bookName, t.chapter, t.verse);
    refreshAllBadges();
  }

  // ============================================================================
  // CLIC DERECHO: MENÚ CONTEXTUAL COMPLETO DEL VERSÍCULO
  // ============================================================================
  function closeContextMenu() {
    activeCtx = null;
    const el = document.getElementById(CTX_ID);
    if (el && el.parentElement) el.parentElement.removeChild(el);
  }

  function canSendToSermon() {
    if (!global.SermonStudio || typeof global.SermonStudio.addBlock !== 'function') return false;
    if (global.EBIAccessControl && typeof global.EBIAccessControl.canAccessModule === 'function') {
      return Boolean(global.EBIAccessControl.canAccessModule('mesa-sermon'));
    }
    return true;
  }

  function onVerseContextMenu(ev, info) {
    if (ev) {
      ev.preventDefault();
      ev.stopPropagation();
    }
    const t = buildTargetInfo(info);
    if (!t) return;

    activeVerseKey = t.key;
    refreshAllBadges();

    activeCtx = {
      target: t,
      x: ev ? ev.clientX : Math.round(window.innerWidth / 2),
      y: ev ? ev.clientY : 120
    };
    renderContextMenu();
  }

  function renderContextMenu() {
    if (!activeCtx) return;
    const t = activeCtx.target;
    const existing = notesMap[t.key] || null;
    const hasNote = Boolean(existing && existing.note);
    const bibleOpen = Boolean(global.EBISideRailPro && typeof global.EBISideRailPro.isBibleOpen === 'function' && global.EBISideRailPro.isBibleOpen());
    const hasQuickStudy = Boolean(global.EBISideRailPro && typeof global.EBISideRailPro.openVerseQuickStudy === 'function');
    const allowSermon = canSendToSermon();

    let menu = document.getElementById(CTX_ID);
    if (!menu) {
      menu = document.createElement('div');
      menu.id = CTX_ID;
      menu.className = 'evn-ctx-menu';
      menu.setAttribute('role', 'menu');
      document.body.appendChild(menu);
    }

    menu.innerHTML = `
      <div class="evn-ctx-head">
        <div class="evn-ctx-head-top">
          <span>📖 ${esc(t.ref)}</span>
          ${hasNote ? '<span class="evn-ctx-note-chip">📝 Con nota</span>' : ''}
        </div>
        ${hasNote ? `<div class="evn-ctx-preview" title="${esc(existing.note)}">${esc(existing.note)}</div>` : ''}
      </div>

      <button type="button" class="evn-ctx-item is-primary" role="menuitem" data-evn-ctx-act="note">
        <span>📝</span><span>${hasNote ? 'Ver / editar nota del versículo' : 'Agregar nota al versículo'}</span>
      </button>

      ${(hasQuickStudy && t.bookName) ? `
        <button type="button" class="evn-ctx-item" role="menuitem" data-evn-ctx-act="versions">
          <span>📚</span><span>Comparar versiones (LBLA · RVR1960 · NVI…)</span>
        </button>
        <button type="button" class="evn-ctx-item" role="menuitem" data-evn-ctx-act="interlinear">
          <span>🏛️</span><span>Ver Interlineal del versículo</span>
        </button>
      ` : ''}

      <div class="evn-ctx-sep"></div>

      <button type="button" class="evn-ctx-item" role="menuitem" data-evn-ctx-act="to-notebook">
        <span>↳</span><span>Enviar versículo al Cuaderno / Notas</span>
      </button>
      <button type="button" class="evn-ctx-item" role="menuitem" data-evn-ctx-act="copy-verse">
        <span>📋</span><span>Copiar versículo con cita</span>
      </button>

      ${(!bibleOpen && t.bookName) ? `
        <button type="button" class="evn-ctx-item" role="menuitem" data-evn-ctx-act="open-bible">
          <span>📖</span><span>Abrir este versículo en panel Biblia</span>
        </button>
      ` : ''}

      ${allowSermon ? `
        <button type="button" class="evn-ctx-item" role="menuitem" data-evn-ctx-act="to-sermon">
          <span>🎤</span><span>Enviar como bloque a Sermón</span>
        </button>
      ` : ''}

      ${hasNote ? `
        <div class="evn-ctx-sep"></div>
        <button type="button" class="evn-ctx-item danger" role="menuitem" data-evn-ctx-act="delete-note">
          <span>🗑️</span><span>Eliminar nota del versículo</span>
        </button>
      ` : ''}
    `;

    // Posicionar dentro de los márgenes visibles de la ventana
    menu.style.left = '0px';
    menu.style.top = '0px';
    const rect = menu.getBoundingClientRect();
    const pad = 10;
    const left = Math.max(pad, Math.min(window.innerWidth - rect.width - pad, activeCtx.x));
    const top = Math.max(pad, Math.min(window.innerHeight - rect.height - pad, activeCtx.y));
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;

    menu.onclick = (ev) => {
      ev.stopPropagation();
      const btn = ev.target.closest('[data-evn-ctx-act]');
      if (!btn || !activeCtx) return;
      const act = btn.dataset.evnCtxAct;
      const ctxSnap = activeCtx;
      const target = ctxSnap.target;
      closeContextMenu();

      if (act === 'note') {
        openVerseNoteModal(target);
      } else if (act === 'versions') {
        if (global.EBISideRailPro && typeof global.EBISideRailPro.openVerseQuickStudy === 'function') {
          global.EBISideRailPro.openVerseQuickStudy(ev, target.bookName, target.chapter, target.verse, 'versions', target.version);
        }
      } else if (act === 'interlinear') {
        if (global.EBISideRailPro && typeof global.EBISideRailPro.openVerseQuickStudy === 'function') {
          global.EBISideRailPro.openVerseQuickStudy(ev, target.bookName, target.chapter, target.verse, 'interlinear', target.version);
        }
      } else if (act === 'to-notebook') {
        sendVerseToNotebook(target);
      } else if (act === 'copy-verse') {
        copyVerseWithRef(target);
      } else if (act === 'open-bible') {
        if (global.EBISideRailPro && typeof global.EBISideRailPro.jumpToVerseInReader === 'function') {
          global.EBISideRailPro.jumpToVerseInReader(target.bookName, target.chapter, target.verse);
          toast(`📖 Mostrando ${target.ref} en el Lector Bíblico.`);
        }
      } else if (act === 'to-sermon') {
        sendVerseToSermon(target);
      } else if (act === 'delete-note') {
        deleteNoteByKey(target.key);
        toast(`🗑️ Nota de ${target.ref} eliminada.`);
      }
    };
  }

  function sendVerseToNotebook(target) {
    if (!target) return;
    const existing = notesMap[target.key] || null;
    const notePart = (existing && existing.note) ? ` — Nota: ${existing.note}` : '';
    const line = target.verseText
      ? `• [${target.ref} (${target.version})] «${target.verseText}»${notePart}`
      : `• [${target.ref}]${notePart}`;

    if (global.EBISideRailPro && typeof global.EBISideRailPro.appendLineToActiveNotes === 'function') {
      global.EBISideRailPro.appendLineToActiveNotes(line);
      toast(`↳ ${target.ref} enviado a tu Cuaderno sin duplicar.`);
    } else if (target.studioId === 'morphology' && global.MorphologyStudio?.appendLineToNotebook) {
      global.MorphologyStudio.appendLineToNotebook(line);
      toast(`↳ ${target.ref} enviado al Cuaderno.`);
    } else if (target.studioId === 'markup' && global.MarkupStudio?.appendLineToNotebook) {
      global.MarkupStudio.appendLineToNotebook(line);
      toast(`↳ ${target.ref} enviado al Cuaderno.`);
    }
  }

  function copyVerseWithRef(target) {
    if (!target) return;
    const existing = notesMap[target.key] || null;
    const base = target.verseText
      ? `${target.ref} (${target.version}): «${target.verseText}»`
      : `${target.ref} (${target.version})`;
    const payload = (existing && existing.note) ? `${base}\nNota: ${existing.note}` : base;

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(payload).then(
        () => toast(`📋 Copiado: ${target.ref}`),
        () => toast('⚠️ No se pudo copiar al portapapeles.')
      );
    } else {
      toast('⚠️ Portapapeles no disponible en este navegador.');
    }
  }

  function sendVerseToSermon(target) {
    if (!target || !canSendToSermon()) return;
    const existing = notesMap[target.key] || null;
    const content = existing && existing.note
      ? (target.verseText ? `${target.verseText}\n\nNota exegética: ${existing.note}` : existing.note)
      : (target.verseText || `[${target.ref}]`);

    global.SermonStudio.addBlock('scripture', undefined, {
      title: `${target.ref} (${target.version})`,
      content,
      source: { module: target.studioId || 'versiculo', ref: target.ref }
    });
    toast(`🎤 Bloque creado en 7. Sermón con ${target.ref}.`);
  }

  // ============================================================================
  // MODAL DE ANOTACIÓN COMPARTIDA DEL VERSÍCULO
  // ============================================================================
  function openVerseNoteModal(targetOrInfo) {
    const t = (targetOrInfo && targetOrInfo.key) ? targetOrInfo : buildTargetInfo(targetOrInfo);
    if (!t) return;
    const existing = notesMap[t.key] || null;
    const syncedBible = syncOpenBibleToVerse(t.bookName, t.chapter, t.verse);

    activeModal = {
      key: t.key,
      bookName: t.bookName,
      chapter: t.chapter,
      version: t.version || 'LBLA',
      verse: t.verse,
      ref: t.ref,
      verseText: t.verseText || (existing && existing.verseText) || '',
      studioId: t.studioId,
      sourceModule: t.sourceModule || detectModuleLabel(t.studioId),
      existingSource: existing ? existing.sourceModule : '',
      note: existing ? existing.note : '',
      inNotebook: existing ? Boolean(existing.inNotebook) : false,
      syncedBible
    };

    renderModal();
  }

  function closeModal() {
    activeModal = null;
    const el = document.getElementById(MODAL_ID);
    if (el && el.parentElement) el.parentElement.removeChild(el);
  }

  function saveFromModal(andSendToNotebook) {
    if (!activeModal) return;
    const ta = document.getElementById('evnNoteTextarea');
    const txt = ta ? ta.value.trim() : '';

    if (!txt && !andSendToNotebook) {
      deleteNoteByKey(activeModal.key);
      closeModal();
      toast(`🗑️ Nota de ${activeModal.ref} eliminada.`);
      return;
    }

    if (andSendToNotebook && !txt) {
      toast('⚠️ Escribe primero una anotación antes de enviarla al Cuaderno.');
      if (ta) ta.focus();
      return;
    }

    const saved = setNoteRecord({
      key: activeModal.key,
      bookName: activeModal.bookName,
      chapter: activeModal.chapter,
      verse: activeModal.verse,
      ref: activeModal.ref,
      note: txt,
      verseText: activeModal.verseText,
      sourceModule: activeModal.sourceModule,
      inNotebook: activeModal.inNotebook || Boolean(andSendToNotebook)
    });

    if (andSendToNotebook && saved) {
      sendNoteToNotebook(saved);
    } else {
      toast(`💾 Anotación guardada en ${activeModal.ref} (compartida en todos los módulos).`);
    }
    closeModal();
  }

  function sendNoteToNotebook(rec) {
    if (!rec || !rec.note) return;
    const line = `• [${rec.ref}] ${rec.note}`;
    let sent = false;

    if (global.EBISideRailPro && typeof global.EBISideRailPro.appendLineToActiveNotes === 'function') {
      try {
        global.EBISideRailPro.appendLineToActiveNotes(line);
        sent = true;
      } catch (e) {}
    }

    if (!sent) {
      if (activeModal && activeModal.studioId === 'morphology' && global.MorphologyStudio?.appendLineToNotebook) {
        global.MorphologyStudio.appendLineToNotebook(line);
        sent = true;
      } else if (activeModal && activeModal.studioId === 'markup' && global.MarkupStudio?.appendLineToNotebook) {
        global.MarkupStudio.appendLineToNotebook(line);
        sent = true;
      }
    }

    rec.inNotebook = true;
    if (notesMap[rec.key]) notesMap[rec.key].inNotebook = true;
    notifyChanged();
    toast(`↳ Nota de ${rec.ref} enviada a tu Cuaderno sin duplicar.`);
  }

  async function sendModalNoteToVault() {
    if (!activeModal) return;
    const ta = document.getElementById('evnNoteTextarea');
    const txt = ta ? ta.value.trim() : '';
    if (!txt) {
      toast('⚠️ Escribe primero una anotación antes de guardarla en la Bóveda.');
      return;
    }
    setNoteRecord({
      key: activeModal.key,
      bookName: activeModal.bookName,
      chapter: activeModal.chapter,
      verse: activeModal.verse,
      ref: activeModal.ref,
      note: txt,
      verseText: activeModal.verseText,
      sourceModule: activeModal.sourceModule,
      inNotebook: activeModal.inNotebook
    });

    if (global.EBISermonStore && typeof global.EBISermonStore.saveVaultNote === 'function') {
      const res = await global.EBISermonStore.saveVaultNote({
        category: 'exegesis',
        title: `Nota de versículo · ${activeModal.ref}`,
        body: activeModal.verseText ? `«${activeModal.verseText}»\n\n${txt}` : txt,
        refs: [activeModal.ref],
        tags: ['versiculo']
      });
      if (res && res.ok) {
        toast(res.savedLocally
          ? `🏛️ Nota de ${activeModal.ref} guardada en Bóveda local.`
          : `🏛️ Nota de ${activeModal.ref} sincronizada en tu Bóveda Pastoral (GitHub).`);
      } else {
        toast('❌ ' + ((res && res.error) || 'No se pudo guardar en la Bóveda.'));
      }
    }
  }

  function openVerseInBibleFromModal() {
    if (!activeModal || !activeModal.bookName) return;
    if (global.EBISideRailPro && typeof global.EBISideRailPro.jumpToVerseInReader === 'function') {
      global.EBISideRailPro.jumpToVerseInReader(activeModal.bookName, activeModal.chapter, activeModal.verse);
      activeModal.syncedBible = true;
      renderModal();
      toast(`📖 Mostrando ${activeModal.ref} en el Lector Bíblico.`);
    }
  }

  function renderModal() {
    if (!activeModal) return;
    const m = activeModal;
    let backdrop = document.getElementById(MODAL_ID);
    if (!backdrop) {
      backdrop = document.createElement('div');
      backdrop.id = MODAL_ID;
      backdrop.className = 'evn-backdrop';
      backdrop.setAttribute('role', 'dialog');
      backdrop.setAttribute('aria-modal', 'true');
      backdrop.setAttribute('aria-label', `Nota de versículo ${m.ref}`);
      document.body.appendChild(backdrop);
    }

    const hasExisting = Boolean(notesMap[m.key]);
    const hasVault = Boolean(global.EBISermonStore && typeof global.EBISermonStore.saveVaultNote === 'function');
    const bibleOpen = Boolean(global.EBISideRailPro && typeof global.EBISideRailPro.isBibleOpen === 'function' && global.EBISideRailPro.isBibleOpen());

    backdrop.innerHTML = `
      <div class="evn-modal">
        <div class="evn-head">
          <div class="evn-title-grp">
            <span class="evn-ref-title">📖 ${esc(m.ref)}</span>
            <span class="evn-badge shared" title="Esta nota es compartida y visible desde Morfología, Markup, Fraseo DIALS, Arcing, Notas y Sermón">🔗 Compartida</span>
            ${m.syncedBible ? '<span class="evn-badge bible-sync">✓ Sincronizada en Biblia</span>' : ''}
            ${m.existingSource ? `<span class="evn-badge">Desde ${esc(m.existingSource)}</span>` : ''}
          </div>
          <button type="button" class="evn-btn" data-evn-act="close" title="Cerrar (Esc)">✕</button>
        </div>

        <div class="evn-body">
          ${m.verseText ? `<div class="evn-verse-quote"><strong>v.${esc(m.verse)}</strong> ${esc(m.verseText)}</div>` : ''}
          <div class="evn-label">
            <span>Anotación del versículo completo</span>
            <span style="font-size:0.7rem;font-weight:600;text-transform:none;">Ctrl+Enter para guardar</span>
          </div>
          <textarea id="evnNoteTextarea" class="evn-textarea" data-ebi-no-rich="1" data-no-rich-notes="1"
            placeholder="Escribe aquí tu observación, idea central, vínculo contextual o aplicación para todo el versículo ${esc(m.verse)}…">${esc(m.note)}</textarea>
        </div>

        <div class="evn-foot">
          <div class="evn-btn-grp">
            ${hasExisting ? '<button type="button" class="evn-btn danger" data-evn-act="delete" title="Eliminar nota de este versículo">🗑️ Eliminar</button>' : ''}
            ${(!bibleOpen && m.bookName) ? '<button type="button" class="evn-btn" data-evn-act="open-bible" title="Abrir este versículo en el Lector Bíblico lateral">📖 Ver en Biblia</button>' : ''}
            ${hasVault ? '<button type="button" class="evn-btn" data-evn-act="to-vault" title="Guardar también en tu Bóveda Pastoral">🏛️ A Bóveda</button>' : ''}
          </div>
          <div class="evn-btn-grp">
            <button type="button" class="evn-btn success" data-evn-act="save-notebook" title="Guardar nota y enviarla al Cuaderno / Notas sin duplicar">${m.inNotebook ? '✓ Enviar otra vez al Cuaderno' : '↳ Guardar y enviar al Cuaderno'}</button>
            <button type="button" class="evn-btn primary" data-evn-act="save">💾 Guardar</button>
          </div>
        </div>
      </div>
    `;

    backdrop.onclick = (ev) => {
      if (ev.target === backdrop) { closeModal(); return; }
      const btn = ev.target.closest('[data-evn-act]');
      if (!btn) return;
      const act = btn.dataset.evnAct;
      if (act === 'close') closeModal();
      else if (act === 'save') saveFromModal(false);
      else if (act === 'save-notebook') saveFromModal(true);
      else if (act === 'open-bible') openVerseInBibleFromModal();
      else if (act === 'to-vault') sendModalNoteToVault();
      else if (act === 'delete') {
        deleteNoteByKey(activeModal.key);
        toast(`🗑️ Nota de ${activeModal.ref} eliminada.`);
        closeModal();
      }
    };

    const ta = document.getElementById('evnNoteTextarea');
    if (ta) {
      ta.focus();
      try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (e) {}
      ta.onkeydown = (ev) => {
        if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') {
          ev.preventDefault();
          saveFromModal(false);
        }
      };
    }
  }

  // ============================================================================
  // DECORACIÓN AUTOMÁTICA DE PÍLDORAS EN TODOS LOS TALLERES
  // ============================================================================
  function refreshBadgesInMount(mountId) {
    const mount = document.getElementById(mountId);
    const meta = MOUNT_META[mountId];
    if (!mount || !meta) return;

    const ctx = resolvePassageContext(meta.studioId);
    const pills = mount.querySelectorAll('.st-v-tag, .mk-v-num');

    pills.forEach(el => {
      let vNum = el.dataset.ebiVerse || '';
      if (!vNum) {
        const rawTxt = String(el.textContent || '').trim();
        const m = rawTxt.match(/^v\.?\s*(\d{1,3})$/i);
        if (!m) return;
        vNum = m[1];
        el.dataset.ebiVerse = vNum;
      }
      el.dataset.ebiStudio = meta.studioId;
      el.classList.add('ebi-v-pill');

      const key = buildKey(ctx.bookName, ctx.chapter, vNum, ctx.passageRef);
      const rec = notesMap[key] || null;
      const hasNote = Boolean(rec && rec.note);

      el.classList.toggle('has-vnote', hasNote);
      el.classList.toggle('is-active-verse', Boolean(activeVerseKey && activeVerseKey === key));

      let dot = el.querySelector('.ebi-vn-dot');
      if (hasNote && !dot) {
        dot = document.createElement('span');
        dot.className = 'ebi-vn-dot';
        dot.setAttribute('aria-hidden', 'true');
        el.appendChild(dot);
      } else if (!hasNote && dot) {
        dot.remove();
      }

      const refLbl = buildDisplayRef(ctx.bookName, ctx.chapter, vNum, ctx.passageRef);
      el.title = hasNote
        ? `📝 ${refLbl} · Con nota · Clic izq.: sincronizar Biblia | Clic der.: nota, versiones e interlineal`
        : `📖 ${refLbl} · Clic izq.: sincronizar Biblia | Clic der.: nota, versiones e interlineal`;
    });
  }

  function refreshAllBadges() {
    Object.keys(MOUNT_META).forEach(refreshBadgesInMount);
  }

  const dirtyBadgeMounts = new Set();

  function scheduleRefreshBadges(mountId) {
    if (mountId) dirtyBadgeMounts.add(mountId);
    else dirtyBadgeMounts.clear();
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      if (dirtyBadgeMounts.size > 0) {
        const list = Array.from(dirtyBadgeMounts);
        dirtyBadgeMounts.clear();
        list.forEach(refreshBadgesInMount);
      } else {
        refreshAllBadges();
      }
    }, 40);
  }

  function installObserversAndDelegation() {
    Object.keys(MOUNT_META).forEach(mountId => {
      const mount = document.getElementById(mountId);
      if (!mount || mount.dataset.evnBound === '1') return;
      mount.dataset.evnBound = '1';

      // Clic izquierdo delegado para Fraseo DIALS, Arcing y Diagramming (y respaldo)
      mount.addEventListener('click', (ev) => {
        const pill = ev.target.closest('.ebi-v-pill, .st-v-tag');
        if (!pill) return;
        if (pill.getAttribute('onclick') && pill.getAttribute('onclick').includes('EBIVerseNotes')) return;
        const vNum = pill.dataset.ebiVerse || (String(pill.textContent || '').trim().match(/^v\.?\s*(\d{1,3})$/i) || [])[1] || '';
        if (!vNum) return;
        const meta = MOUNT_META[mountId];
        onVerseClick(ev, { studioId: meta.studioId, verse: vNum });
      }, true);

      // Clic derecho delegado para abrir el menú contextual en todos los talleres
      mount.addEventListener('contextmenu', (ev) => {
        const pill = ev.target.closest('.ebi-v-pill, .st-v-tag');
        if (!pill) return;
        if (pill.getAttribute('oncontextmenu') && pill.getAttribute('oncontextmenu').includes('EBIVerseNotes')) return;
        const vNum = pill.dataset.ebiVerse || (String(pill.textContent || '').trim().match(/^v\.?\s*(\d{1,3})$/i) || [])[1] || '';
        if (!vNum) return;
        const meta = MOUNT_META[mountId];
        onVerseContextMenu(ev, { studioId: meta.studioId, verse: vNum });
      }, true);

      if (typeof MutationObserver !== 'undefined') {
        const obs = new MutationObserver(() => scheduleRefreshBadges(mountId));
        obs.observe(mount, { childList: true, subtree: true });
      }
    });

    document.addEventListener('click', (ev) => {
      if (activeCtx && !ev.target.closest(`#${CTX_ID}`)) {
        closeContextMenu();
      }
    });

    global.addEventListener('resize', () => {
      if (activeCtx) closeContextMenu();
    });

    global.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        if (activeCtx) {
          ev.preventDefault();
          closeContextMenu();
        } else if (activeModal) {
          ev.preventDefault();
          closeModal();
        }
      }
    });

    refreshAllBadges();
  }

  function init() {
    installObserversAndDelegation();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => setTimeout(init, 120));
    } else {
      setTimeout(init, 120);
    }
  }

  // ============================================================================
  // API PÚBLICA
  // ============================================================================
  global.EBIVerseNotes = Object.freeze({
    VERSION,
    buildKey,
    buildDisplayRef,
    getNote,
    getNoteForStudioVerse,
    listNotesForPassage,
    getAllNotes,
    setNoteRecord,
    deleteNoteByKey,
    clearAll,
    exportData,
    importData,
    onVerseClick,
    onVerseContextMenu,
    openVerseNoteModal,
    closeContextMenu,
    closeModal,
    refreshAllBadges
  });
})(typeof window !== 'undefined' ? window : globalThis);
