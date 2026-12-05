// ============================================================================
// GESTOR UNIFICADO DE ESTUDIOS (./estudios/) + LIMPIADOR GLOBAL DE MESA
// Funciona en modo híbrido automático:
//   1. En VPS / Coolify (https://ebi.fundamentados.org) o `node server.js`:
//      Lee y guarda archivos JSON directamente en ./estudios/ vía /api/estudios
//      (accesible desde cualquier PC, tablet o celular).
//   2. En local sin servidor (file://):
//      Usa localStorage + vinculación opcional a tu carpeta local ./estudios/
//      (File System Access API en Chrome/Edge) + Importar/Exportar JSON.
// ============================================================================
window.EBIStudiesStore = (function () {
  const LOCAL_INDEX_KEY = 'ebi_unified_studies_local_v1';
  const PIN_STORAGE_KEY = 'ebi_server_studies_pin';

  const MODULE_META = {
    packs:       { icon: '📦', label: 'Paquete Completo (Toda la Mesa)', tab: null },
    pizarra:     { icon: '🎨', label: 'Pizarra Libre', tab: 'mesa-pizarra' },
    markup:      { icon: '🔭', label: 'Markup (7 Lentes)', tab: 'mesa-markup' },
    phrasing:    { icon: '📐', label: 'Fraseo DIALS', tab: 'mesa-herramientas' },
    arcing:      { icon: '🏹', label: 'Arqueo / Arcing', tab: 'mesa-arcing' },
    diagramming: { icon: '🔬', label: 'Diagramming', tab: 'mesa-diagramming' }
  };

  let backend = {
    checked: false,
    isServer: false,
    authRequired: false,
    localDirHandle: null // FileSystemDirectoryHandle opcional en Chrome/Edge local
  };

  let modalState = {
    open: false,
    filterMod: 'all',
    search: '',
    items: [],
    loading: false,
    error: ''
  };

  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function toast(msg) {
    if (window.EBIWorkspaceBridge && typeof window.EBIWorkspaceBridge.showToast === 'function') {
      window.EBIWorkspaceBridge.showToast(msg);
    }
  }

  function getPin() {
    try { return (localStorage.getItem(PIN_STORAGE_KEY) || '').trim(); } catch (e) { return ''; }
  }

  function setPin(val) {
    try {
      const clean = String(val || '').trim();
      if (clean) localStorage.setItem(PIN_STORAGE_KEY, clean);
      else localStorage.removeItem(PIN_STORAGE_KEY);
    } catch (e) {}
  }

  function promptForPin(reason) {
    const cur = getPin();
    const entered = prompt(reason || 'Ingresa el PIN de ./estudios/ configurado en tu servidor Coolify (EBI_STUDIES_PIN):', cur);
    if (entered === null) return null;
    setPin(entered);
    return entered.trim();
  }

  // Detectar si estamos corriendo bajo server.js (VPS Coolify o localhost:3000)
  async function detectBackend() {
    if (backend.checked) return backend;
    backend.checked = true;
    if (typeof location !== 'undefined' && /^https?:$/i.test(location.protocol)) {
      try {
        const resp = await fetch('/api/estudios/health', { cache: 'no-store' });
        if (resp.ok) {
          const data = await resp.json();
          if (data && data.ok && data.mode === 'server') {
            backend.isServer = true;
            backend.authRequired = !!data.authRequired;
          }
        }
      } catch (e) {}
    }
    updateTopbarStatusBadge();
    return backend;
  }

  function updateTopbarStatusBadge() {
    const el = document.getElementById('ebiStudiesModeBadge');
    if (!el) return;
    if (backend.isServer) {
      el.textContent = backend.authRequired ? '☁️ ./estudios/ (VPS 🔐)' : '☁️ ./estudios/ (VPS)';
      el.title = 'Conectado a la carpeta ./estudios/ del servidor: tus estudios se sincronizan entre todos tus dispositivos.';
      el.classList.add('is-cloud');
    } else if (backend.localDirHandle) {
      el.textContent = '📁 ./estudios/ (Carpeta PC)';
      el.title = 'Vinculado a tu carpeta local ./estudios/ en este equipo.';
      el.classList.add('is-cloud');
    } else {
      el.textContent = '💻 Estudios Locales';
      el.title = 'Modo local offline (localStorage). Al subir a ebi.fundamentados.org se conectará automáticamente a ./estudios/ del servidor.';
      el.classList.remove('is-cloud');
    }
  }

  // ==========================================================================
  // CAPTURA Y RESTAURACIÓN DE ESTADO DE CADA TALLER Y PAQUETE COMPLETO
  // ==========================================================================
  function getActiveMesaTabId() {
    const active = document.querySelector('.mesa-tab-content.active');
    return active ? active.id : 'mesa-pizarra';
  }

  function tabIdToModule(tabId) {
    if (tabId === 'mesa-pizarra') return 'pizarra';
    if (tabId === 'mesa-markup') return 'markup';
    if (tabId === 'mesa-herramientas') return 'phrasing';
    if (tabId === 'mesa-arcing') return 'arcing';
    if (tabId === 'mesa-diagramming') return 'diagramming';
    return 'packs';
  }

  function captureModuleSnapshot(mod) {
    if (mod === 'markup' && window.MarkupStudio && window.MarkupStudio.getState) {
      const s = JSON.parse(JSON.stringify(window.MarkupStudio.getState()));
      return { passageRef: s.passageRef || 'Markup', data: s };
    }
    if (mod === 'phrasing' && window.PhrasingStudio && window.PhrasingStudio.getState) {
      const s = JSON.parse(JSON.stringify(window.PhrasingStudio.getState()));
      return { passageRef: s.passageRef || 'Fraseo DIALS', data: s };
    }
    if (mod === 'arcing' && window.ArcingStudio && window.ArcingStudio.getState) {
      const s = JSON.parse(JSON.stringify(window.ArcingStudio.getState()));
      return { passageRef: s.passageRef || 'Arcing', data: s };
    }
    if (mod === 'diagramming' && window.DiagrammingStudio && window.DiagrammingStudio.getState) {
      const s = JSON.parse(JSON.stringify(window.DiagrammingStudio.getState()));
      return { passageRef: s.passageRef || 'Diagramming', data: s };
    }
    if (mod === 'pizarra') {
      const raw = localStorage.getItem('exegesis_pizarra_v3_verses') || localStorage.getItem('pizarraVersesV1') || '[]';
      let arr = [];
      try { arr = JSON.parse(raw); } catch (e) {}
      const firstRef = (Array.isArray(arr) && arr[0] && arr[0].ref) ? arr[0].ref : 'Pizarra Libre';
      return { passageRef: firstRef, data: { verses: arr } };
    }
    // Paquete completo de TODA la Mesa de Trabajo
    const shared = (window.EBIWorkspaceBridge && window.EBIWorkspaceBridge.getShared && window.EBIWorkspaceBridge.getShared()) || null;
    const mk = window.MarkupStudio?.getState ? JSON.parse(JSON.stringify(window.MarkupStudio.getState())) : null;
    const ph = window.PhrasingStudio?.getState ? JSON.parse(JSON.stringify(window.PhrasingStudio.getState())) : null;
    const ar = window.ArcingStudio?.getState ? JSON.parse(JSON.stringify(window.ArcingStudio.getState())) : null;
    const dg = window.DiagrammingStudio?.getState ? JSON.parse(JSON.stringify(window.DiagrammingStudio.getState())) : null;
    const pz = captureModuleSnapshot('pizarra').data;
    const activeTab = getActiveMesaTabId();
    const activeSnap = tabIdToModule(activeTab) !== 'packs' ? captureModuleSnapshot(tabIdToModule(activeTab)) : null;
    const ref = (activeSnap && activeSnap.passageRef) || (shared && shared.ref) || (dg && dg.passageRef) || (ar && ar.passageRef) || (ph && ph.passageRef) || (mk && mk.passageRef) || 'Estudio Completo';
    return {
      passageRef: ref,
      data: {
        sharedPassage: shared,
        pizarra: pz,
        markup: mk,
        phrasing: ph,
        arcing: ar,
        diagramming: dg
      }
    };
  }

  function applyStudySnapshot(study) {
    if (!study || !study.data) return;
    const mod = study.module || 'packs';

    const applySingle = (m, payload) => {
      if (!payload) return;
      if (m === 'markup') {
        try { localStorage.setItem('ebi_markup_studio_v1', JSON.stringify(payload)); } catch (e) {}
        if (window.MarkupStudio && window.MarkupStudio.getState) {
          Object.assign(window.MarkupStudio.getState(), payload);
          window.MarkupStudio.render();
        }
      } else if (m === 'phrasing') {
        try { localStorage.setItem('ebi_phrasing_studio_v3', JSON.stringify(payload)); } catch (e) {}
        if (window.PhrasingStudio && window.PhrasingStudio.getState) {
          Object.assign(window.PhrasingStudio.getState(), payload);
          window.PhrasingStudio.render();
        }
      } else if (m === 'arcing') {
        try { localStorage.setItem('ebi_arcing_studio_v1', JSON.stringify(payload)); } catch (e) {}
        if (window.ArcingStudio && window.ArcingStudio.getState) {
          Object.assign(window.ArcingStudio.getState(), payload);
          window.ArcingStudio.render();
          if (window.ArcingStudio.redrawArcs) window.ArcingStudio.redrawArcs();
        }
      } else if (m === 'diagramming') {
        try { localStorage.setItem('ebi_diagramming_studio_v1', JSON.stringify(payload)); } catch (e) {}
        if (window.DiagrammingStudio && window.DiagrammingStudio.getState) {
          Object.assign(window.DiagrammingStudio.getState(), payload);
          window.DiagrammingStudio.render();
        }
      } else if (m === 'pizarra' && Array.isArray(payload.verses)) {
        try {
          localStorage.setItem('exegesis_pizarra_v3_verses', JSON.stringify(payload.verses));
        } catch (e) {}
      }
    };

    if (mod === 'packs') {
      const d = study.data;
      if (d.sharedPassage && window.EBIWorkspaceBridge) window.EBIWorkspaceBridge.saveShared(d.sharedPassage);
      applySingle('markup', d.markup);
      applySingle('phrasing', d.phrasing);
      applySingle('arcing', d.arcing);
      applySingle('diagramming', d.diagramming);
      applySingle('pizarra', d.pizarra);
      toast(`📦 Paquete completo «${study.title}» restaurado en toda la Mesa`);
    } else {
      applySingle(mod, study.data);
      const targetTab = MODULE_META[mod] && MODULE_META[mod].tab;
      if (targetTab && typeof window.goToShortcut === 'function') {
        window.goToShortcut('mesaInteractiva', targetTab);
      }
      toast(`${MODULE_META[mod]?.icon || '📂'} Estudio «${study.title}» cargado`);
    }
  }

  // ==========================================================================
  // OPERACIONES DE ALMACENAMIENTO HÍBRIDO (SERVIDOR VPS / CARPETA PC / LOCAL)
  // ==========================================================================
  function getLocalList() {
    try { return JSON.parse(localStorage.getItem(LOCAL_INDEX_KEY) || '[]') || []; } catch (e) { return []; }
  }
  function setLocalList(arr) {
    try { localStorage.setItem(LOCAL_INDEX_KEY, JSON.stringify(arr)); } catch (e) {}
  }

  async function listStudies(moduleFilter) {
    await detectBackend();
    const mod = moduleFilter || 'all';
    if (backend.isServer) {
      const resp = await fetch(`/api/estudios?module=${encodeURIComponent(mod)}`, { cache: 'no-store' });
      const json = await resp.json();
      if (!resp.ok || !json.ok) throw new Error(json.error || 'Error leyendo ./estudios/');
      return json.items || [];
    }
    if (backend.localDirHandle) {
      const items = [];
      for await (const entry of backend.localDirHandle.values()) {
        if (entry.kind === 'file' && entry.name.endsWith('.json')) {
          try {
            const f = await entry.getFile();
            const parsed = JSON.parse(await f.text());
            if (mod === 'all' || parsed.module === mod) {
              items.push({
                id: parsed.id || entry.name.replace(/\.json$/i, ''),
                module: parsed.module || 'packs',
                title: parsed.title || parsed.passageRef || entry.name,
                passageRef: parsed.passageRef || '',
                savedAt: parsed.savedAt || new Date(f.lastModified).toLocaleString(),
                updatedAt: parsed.updatedAt || f.lastModified,
                fileName: entry.name
              });
            }
          } catch (e) {}
        }
      }
      items.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      return items;
    }
    const local = getLocalList();
    return mod === 'all' ? local : local.filter(x => x.module === mod);
  }

  async function saveStudy(mod, customTitle) {
    await detectBackend();
    const targetMod = MODULE_META[mod] ? mod : 'packs';
    const snap = captureModuleSnapshot(targetMod);
    const defaultName = `${snap.passageRef} (${MODULE_META[targetMod].label.split(' ')[0]})`;
    const title = customTitle || prompt(`Nombre para guardar en ./estudios/${targetMod}/:`, defaultName);
    if (!title || !title.trim()) return null;

    const record = {
      id: `${targetMod}_${Date.now().toString(36)}`,
      module: targetMod,
      title: title.trim(),
      passageRef: snap.passageRef,
      savedAt: new Date().toLocaleString(),
      updatedAt: Date.now(),
      data: snap.data
    };

    if (backend.isServer) {
      const doPost = async (pin) => {
        const headers = { 'Content-Type': 'application/json' };
        if (pin) headers['X-EBI-PIN'] = pin;
        return fetch('/api/estudios', { method: 'POST', headers, body: JSON.stringify(record) });
      };
      let resp = await doPost(getPin());
      if (resp.status === 401) {
        const pin = promptForPin('Este servidor protege ./estudios/ con PIN. Ingrésalo para guardar:');
        if (pin === null) return null;
        resp = await doPost(pin);
      }
      const json = await resp.json();
      if (!resp.ok || !json.ok) {
        alert('Error guardando en ./estudios/: ' + (json.error || resp.status));
        return null;
      }
      toast(`☁️ Guardado en ./estudios/${targetMod}/${json.fileName}`);
      if (modalState.open) await refreshModalList();
      return json;
    }

    if (backend.localDirHandle) {
      const safeName = title.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 60) + '_' + Date.now().toString(36) + '.json';
      const fh = await backend.localDirHandle.getFileHandle(safeName, { create: true });
      const w = await fh.createWritable();
      await w.write(JSON.stringify(record, null, 2));
      await w.close();
      toast(`📁 Guardado en tu carpeta ./estudios/${safeName}`);
      if (modalState.open) await refreshModalList();
      return record;
    }

    const list = getLocalList();
    list.unshift(record);
    setLocalList(list.slice(0, 60));
    toast(`💾 Guardado localmente («${record.title}»)`);
    if (modalState.open) await refreshModalList();
    return record;
  }

  async function loadStudyById(mod, id, fileName) {
    await detectBackend();
    if (backend.isServer) {
      const resp = await fetch(`/api/estudios/item?module=${encodeURIComponent(mod)}&id=${encodeURIComponent(id)}`, { cache: 'no-store' });
      const json = await resp.json();
      if (!resp.ok || !json.ok) { alert('No se pudo cargar: ' + (json.error || resp.status)); return; }
      applyStudySnapshot(json.study);
      closeModal();
      return;
    }
    if (backend.localDirHandle && fileName) {
      const fh = await backend.localDirHandle.getFileHandle(fileName);
      const f = await fh.getFile();
      const study = JSON.parse(await f.text());
      applyStudySnapshot(study);
      closeModal();
      return;
    }
    const found = getLocalList().find(x => x.id === id);
    if (!found) { alert('Estudio no encontrado.'); return; }
    applyStudySnapshot(found);
    closeModal();
  }

  async function deleteStudyById(mod, id, fileName) {
    if (!confirm('¿Eliminar definitivamente este estudio guardado?')) return;
    await detectBackend();
    if (backend.isServer) {
      const doDel = async (pin) => {
        const headers = {};
        if (pin) headers['X-EBI-PIN'] = pin;
        return fetch(`/api/estudios?module=${encodeURIComponent(mod)}&id=${encodeURIComponent(id)}`, { method: 'DELETE', headers });
      };
      let resp = await doDel(getPin());
      if (resp.status === 401) {
        const pin = promptForPin('Ingresa el PIN de ./estudios/ para eliminar:');
        if (pin === null) return;
        resp = await doDel(pin);
      }
      if (!resp.ok) { alert('No se pudo eliminar (verifica el PIN).'); return; }
      toast('🗑️ Estudio eliminado de ./estudios/');
      await refreshModalList();
      return;
    }
    if (backend.localDirHandle && fileName) {
      await backend.localDirHandle.removeEntry(fileName);
      toast('🗑️ Archivo eliminado de tu carpeta ./estudios/');
      await refreshModalList();
      return;
    }
    setLocalList(getLocalList().filter(x => x.id !== id));
    toast('🗑️ Estudio eliminado');
    await refreshModalList();
  }

  async function downloadStudyJson(mod, id, fileName) {
    await detectBackend();
    let study = null;
    if (backend.isServer) {
      const resp = await fetch(`/api/estudios/item?module=${encodeURIComponent(mod)}&id=${encodeURIComponent(id)}`);
      const json = await resp.json();
      study = json.study;
    } else if (backend.localDirHandle && fileName) {
      const fh = await backend.localDirHandle.getFileHandle(fileName);
      study = JSON.parse(await (await fh.getFile()).text());
    } else {
      study = getLocalList().find(x => x.id === id);
    }
    if (!study) return;
    const blob = new Blob([JSON.stringify(study, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(study.title || 'estudio').replace(/[^a-zA-Z0-9_-]+/g, '_')}.json`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function importJsonFromDisk() {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.json,application/json';
    inp.onchange = async () => {
      const file = inp.files && inp.files[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (!parsed || !parsed.data) {
          alert('El archivo JSON no tiene el formato de un estudio de ./estudios/.');
          return;
        }
        applyStudySnapshot(parsed);
        closeModal();
      } catch (e) {
        alert('Error al leer el archivo JSON: ' + e.message);
      }
    };
    inp.click();
  }

  async function linkLocalEstudiosFolder() {
    if (typeof window.showDirectoryPicker !== 'function') {
      alert('Tu navegador no soporta vincular carpetas locales directamente (usa Chrome o Edge, o despliega en tu VPS Coolify).');
      return;
    }
    try {
      const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
      backend.localDirHandle = handle;
      updateTopbarStatusBadge();
      toast('📁 Carpeta local vinculada: ' + handle.name);
      await refreshModalList();
    } catch (e) {}
  }

  // ==========================================================================
  // LIMPIADOR GLOBAL DE MESA DE TRABAJO (PESTAÑA ACTUAL O TODA LA MESA)
  // ==========================================================================
  function clearCurrentTab() {
    const tabId = getActiveMesaTabId();
    const labelMap = {
      'mesa-pizarra': 'Pizarra Libre',
      'mesa-markup': 'Estudio Markup (7 Lentes)',
      'mesa-herramientas': 'Fraseo DIALS',
      'mesa-arcing': 'Arqueo / Arcing',
      'mesa-diagramming': 'Diagramming',
      'mesa-ai': 'Asistente Exegético IA'
    };
    if (!confirm(`¿Limpiar el espacio de trabajo actual en «${labelMap[tabId] || tabId}»?\n(Tus estudios guardados en ./estudios/ NO se borrarán.)`)) return;
    resetSingleModule(tabId);
    toast(`🧹 «${labelMap[tabId] || 'Taller'}» limpiado`);
  }

  function clearEntireMesa() {
    if (!confirm('⚠️ ¿Borrar TODA la Mesa de Trabajo activa (Pizarra, Markup, Fraseo DIALS, Arcing, Diagramming y chat IA) para empezar un pasaje desde cero?\n\n✅ Tus archivos guardados en ./estudios/ permanecerán intactos.')) return;
    ['mesa-pizarra', 'mesa-markup', 'mesa-herramientas', 'mesa-arcing', 'mesa-diagramming', 'mesa-ai'].forEach(resetSingleModule);
    try { localStorage.removeItem('ebi_shared_passage_v1'); } catch (e) {}
    toast('🧹 Toda la Mesa de Trabajo fue reiniciada desde cero');
  }

  function resetSingleModule(tabId) {
    if (tabId === 'mesa-diagramming') {
      if (window.DiagrammingStudio && window.DiagrammingStudio.getState) {
        const s = window.DiagrammingStudio.getState();
        s.nodes = []; s.selectedNodeId = null; s.summaryNote = ''; s.feedback = null;
        try { localStorage.setItem('ebi_diagramming_studio_v1', JSON.stringify(s)); } catch (e) {}
        window.DiagrammingStudio.render();
      }
    } else if (tabId === 'mesa-arcing') {
      if (window.ArcingStudio && window.ArcingStudio.getState) {
        const s = window.ArcingStudio.getState();
        s.arcs = []; s.mainSummary = ''; s.application = ''; s.feedback = null;
        try { localStorage.setItem('ebi_arcing_studio_v1', JSON.stringify(s)); } catch (e) {}
        window.ArcingStudio.render();
      }
    } else if (tabId === 'mesa-herramientas') {
      if (window.PhrasingStudio && window.PhrasingStudio.getState) {
        const s = window.PhrasingStudio.getState();
        s.lines = []; s.wordColors = {}; s.wordNotes = {}; s.savor = { mainIdea: '', head: '', heart: '', hands: '' }; s.feedback = null; s.currentPass = 0;
        try { localStorage.setItem('ebi_phrasing_studio_v3', JSON.stringify(s)); } catch (e) {}
        window.PhrasingStudio.render();
      }
    } else if (tabId === 'mesa-markup') {
      if (window.MarkupStudio && window.MarkupStudio.getState) {
        const s = window.MarkupStudio.getState();
        s.marks = {}; s.wordNotes = {}; s.questions = []; s.lensNotes = {}; s.feedback = null; s.currentStep = 0;
        try { localStorage.setItem('ebi_markup_studio_v1', JSON.stringify(s)); } catch (e) {}
        window.MarkupStudio.render();
      }
    } else if (tabId === 'mesa-pizarra') {
      try {
        localStorage.removeItem('exegesis_pizarra_v3_verses');
        const listEl = document.getElementById('pzVerseList');
        const cntEl = document.getElementById('pzVerseCount');
        const badgeEl = document.getElementById('pzNavBadgeCount');
        if (listEl) listEl.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:36px 20px;opacity:0.75;">Pizarra limpia. Usa <strong>⚙️ Cargar Textos y Biblias</strong> para añadir nuevos versículos.</div>';
        if (cntEl) cntEl.textContent = '0';
        if (badgeEl) badgeEl.textContent = '0';
      } catch (e) {}
    } else if (tabId === 'mesa-ai') {
      const btnReset = document.getElementById('btnAiResetChat');
      if (btnReset) btnReset.click();
      const aiInput = document.getElementById('aiInput');
      if (aiInput) aiInput.value = '';
    }
  }

  // ==========================================================================
  // MODAL UNIFICADO DE ./estudios/
  // ==========================================================================
  function ensureModalRoot() {
    let el = document.getElementById('ebiStudiesModalRoot');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ebiStudiesModalRoot';
      document.body.appendChild(el);
    }
    return el;
  }

  async function openModal(defaultFilter) {
    modalState.open = true;
    if (defaultFilter) modalState.filterMod = defaultFilter;
    renderModal();
    await refreshModalList();
  }

  function closeModal() {
    modalState.open = false;
    const el = document.getElementById('ebiStudiesModalRoot');
    if (el) el.innerHTML = '';
  }

  async function refreshModalList() {
    modalState.loading = true;
    modalState.error = '';
    renderModal();
    try {
      modalState.items = await listStudies(modalState.filterMod);
    } catch (e) {
      modalState.error = e.message;
      modalState.items = [];
    } finally {
      modalState.loading = false;
      renderModal();
    }
  }

  function renderModal() {
    if (!modalState.open) return;
    const root = ensureModalRoot();
    const q = (modalState.search || '').trim().toLowerCase();
    const filtered = (modalState.items || []).filter(it => !q || (it.title || '').toLowerCase().includes(q) || (it.passageRef || '').toLowerCase().includes(q));
    const curMod = tabIdToModule(getActiveMesaTabId());
    const curMeta = MODULE_META[curMod] || MODULE_META.packs;

    const statusDesc = backend.isServer
      ? `☁️ <strong>Conectado al VPS (<code>./estudios/</code>)</strong> — Todo lo que guardes aquí estará disponible desde cualquier PC o dispositivo en <code>ebi.fundamentados.org</code>.`
      : (backend.localDirHandle
        ? `📁 <strong>Carpeta local vinculada (<code>${esc(backend.localDirHandle.name)}</code>)</strong> — Guardando y leyendo archivos JSON reales en tu disco.`
        : `💻 <strong>Modo Local (sin servidor)</strong> — Guardando en este navegador. En Coolify (<code>ebi.fundamentados.org</code>) se sincroniza automáticamente a <code>./estudios/</code>, o puedes vincular tu carpeta local ahora.`);

    root.innerHTML = `
      <div class="st-modal-backdrop" style="z-index:10050;" onclick="if(event.target===this) EBIStudiesStore.closeModal();">
        <div class="st-modal" style="max-width:760px;width:94vw;max-height:86vh;display:flex;flex-direction:column;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;">
            <div>
              <h3 style="margin:0;">📂 Biblioteca de Estudios (<code>./estudios/</code>)</h3>
              <div style="font-size:0.78rem;opacity:0.85;margin-top:3px;">${statusDesc}</div>
            </div>
            <button type="button" class="st-btn secondary st-xs" onclick="EBIStudiesStore.closeModal()">✕ Cerrar</button>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;padding:10px;border-radius:10px;background:var(--fs-surface-alt,#f8fafc);border:1px solid var(--fs-border,#cbd5e1);">
            <button type="button" class="st-btn primary st-sm" onclick="EBIStudiesStore.saveStudy('packs')">💾 Guardar Paquete Completo (Toda la Mesa)</button>
            ${curMod !== 'packs' ? `<button type="button" class="st-btn secondary st-sm" onclick="EBIStudiesStore.saveStudy('${curMod}')">${curMeta.icon} Guardar solo ${esc(curMeta.label)}</button>` : ''}
            <button type="button" class="st-btn secondary st-sm" onclick="EBIStudiesStore.importJsonFromDisk()">📥 Importar .JSON</button>
            ${!backend.isServer ? `<button type="button" class="st-btn secondary st-sm" onclick="EBIStudiesStore.linkLocalEstudiosFolder()">📁 Vincular carpeta ./estudios/</button>` : ''}
            ${backend.isServer && backend.authRequired ? `<button type="button" class="st-btn secondary st-sm" onclick="EBIStudiesStore.configurePin()">🔐 PIN Servidor</button>` : ''}
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:10px;">
            <select class="st-input" style="width:auto;" onchange="EBIStudiesStore.setFilter(this.value)">
              <option value="all" ${modalState.filterMod === 'all' ? 'selected' : ''}>Todos los módulos</option>
              ${Object.keys(MODULE_META).map(k => `<option value="${k}" ${modalState.filterMod === k ? 'selected' : ''}>${MODULE_META[k].icon} ${MODULE_META[k].label}</option>`).join('')}
            </select>
            <input type="text" class="st-input" style="flex:1;min-width:180px;" value="${esc(modalState.search)}"
              placeholder="🔎 Buscar por pasaje o título..." oninput="EBIStudiesStore.setSearch(this.value)" />
            <button type="button" class="st-btn secondary st-sm" onclick="EBIStudiesStore.refreshModalList()">🔄 Actualizar</button>
          </div>

          <div style="overflow-y:auto;flex:1;min-height:180px;">
            ${modalState.loading ? '<div style="padding:20px;text-align:center;opacity:0.75;">⏳ Cargando ./estudios/…</div>' : ''}
            ${modalState.error ? `<div style="padding:12px;color:#dc2626;font-size:0.84rem;">⚠️ ${esc(modalState.error)}</div>` : ''}
            ${!modalState.loading && !filtered.length ? '<div style="padding:26px;text-align:center;opacity:0.75;font-size:0.86rem;">No hay estudios guardados en este filtro aún. Usa <strong>💾 Guardar Paquete Completo</strong> para almacenar tu análisis actual.</div>' : ''}
            ${!modalState.loading ? filtered.map(it => {
              const mm = MODULE_META[it.module] || MODULE_META.packs;
              return `
                <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px;border:1px solid var(--fs-border,#cbd5e1);border-radius:10px;margin-bottom:7px;background:var(--fs-surface,#fff);">
                  <div>
                    <div style="font-weight:800;font-size:0.88rem;">${mm.icon} ${esc(it.title)}</div>
                    <div style="font-size:0.74rem;opacity:0.75;margin-top:2px;">
                      <span>${esc(mm.label)}</span>
                      ${it.passageRef ? ` · <strong>${esc(it.passageRef)}</strong>` : ''}
                      · <span>${esc(it.savedAt || '')}</span>
                    </div>
                  </div>
                  <div style="display:flex;gap:5px;flex-wrap:wrap;flex-shrink:0;">
                    <button type="button" class="st-btn primary st-xs" onclick="EBIStudiesStore.loadStudyById('${esc(it.module)}','${esc(it.id)}','${esc(it.fileName || '')}')">📂 Abrir</button>
                    <button type="button" class="st-btn secondary st-xs" onclick="EBIStudiesStore.downloadStudyJson('${esc(it.module)}','${esc(it.id)}','${esc(it.fileName || '')}')" title="Descargar archivo JSON">⬇</button>
                    <button type="button" class="st-btn secondary st-xs" style="color:#dc2626;" onclick="EBIStudiesStore.deleteStudyById('${esc(it.module)}','${esc(it.id)}','${esc(it.fileName || '')}')" title="Eliminar">🗑️</button>
                  </div>
                </div>
              `;
            }).join('') : ''}
          </div>
        </div>
      </div>
    `;
  }

  document.addEventListener('DOMContentLoaded', () => { detectBackend(); });

  return {
    detectBackend,
    openModal,
    closeModal,
    refreshModalList,
    saveStudy,
    loadStudyById,
    deleteStudyById,
    downloadStudyJson,
    importJsonFromDisk,
    linkLocalEstudiosFolder,
    configurePin: () => { promptForPin(); },
    setFilter: f => { modalState.filterMod = f; refreshModalList(); },
    setSearch: v => { modalState.search = v || ''; renderModal(); },
    clearCurrentTab,
    clearEntireMesa
  };
})();
