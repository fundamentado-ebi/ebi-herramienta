// ============================================================================
// GESTOR UNIFICADO DE ESTUDIOS EN GITHUB + LIMPIADOR GLOBAL DE MESA
// Por defecto guarda y lee en: fundamentado-ebi/ebi-herramienta · rama main · estudios/
// Configurable desde ⚙️ Configuración -> 💾 Sesión y Data (cualquier repo/rama/carpeta)
//  - En VPS Coolify (server.js): usa /api/estudios y /api/github/* (token seguro en servidor)
//  - En PC local (file://): conecta directo a https://api.github.com (mismo repo!)
// ============================================================================
window.EBIStudiesStore = (function () {
  const GH_LOCAL_CFG_KEY = 'ebi_github_studies_cfg_v1';
  const PROVISIONAL_KEY = 'ebi_provisional_snapshots_v1';
  const MAX_PROVISIONAL = 18;
  const DEFAULT_CFG = {
    repo: 'fundamentado-ebi/ebi-herramienta',
    branch: 'main',
    folder: 'estudios',
    token: ''
  };

  const MODULE_META = {
    packs:       { icon: '📦', label: 'Paquete Completo (Toda la Mesa)', tab: null },
    morphology:  { icon: '🎨', label: '1. Morfología (9 Colores)', tab: 'mesa-morfologia' },
    markup:      { icon: '🔭', label: '2. Markup (7 Lentes)', tab: 'mesa-markup' },
    phrasing:    { icon: '📐', label: '3. Fraseo DIALS', tab: 'mesa-herramientas' },
    arcing:      { icon: '🏹', label: '4. Arqueo / Arcing', tab: 'mesa-arcing' },
    diagramming: { icon: '🔬', label: '5. Diagramming', tab: 'mesa-diagramming' },
    compendium:  { icon: '📖', label: '6. Compendio y Bosquejo', tab: 'mesa-compendio' },
    pizarra:     { icon: '🖊️', label: 'Pizarra Libre', tab: 'mesa-pizarra' }
  };
  const ALLOWED_MODULES = ['packs', 'morphology', 'markup', 'phrasing', 'arcing', 'diagramming', 'compendium', 'pizarra'];

  let backend = {
    checked: false,
    isServer: false,
    repo: DEFAULT_CFG.repo,
    branch: DEFAULT_CFG.branch,
    folder: DEFAULT_CFG.folder,
    hasToken: false
  };

  let modalState = {
    open: false,
    filterMod: 'all',
    search: '',
    items: [],
    loading: false,
    error: ''
  };

  let provisionalModalOpen = false;

  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function toast(msg) {
    if (window.EBIWorkspaceBridge && typeof window.EBIWorkspaceBridge.showToast === 'function') {
      window.EBIWorkspaceBridge.showToast(msg);
    }
  }

  function normalizeRepo(raw) {
    const clean = String(raw || '').trim()
      .replace(/^https?:\/\/github\.com\//i, '')
      .replace(/\.git$/i, '')
      .replace(/^\/+|\/+$/g, '');
    const parts = clean.split('/').filter(Boolean);
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : DEFAULT_CFG.repo;
  }

  function sanitizeId(raw) {
    return String(raw || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 80) || ('est_' + Date.now());
  }

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function base64ToUtf8(b64) {
    const bin = atob(String(b64 || '').replace(/\s+/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function encodeGhPath(p) {
    return String(p || '').split('/').filter(Boolean).map(encodeURIComponent).join('/');
  }

  function loadLocalGhCfg() {
    try {
      const raw = localStorage.getItem(GH_LOCAL_CFG_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        return {
          repo: normalizeRepo(p.repo || DEFAULT_CFG.repo),
          branch: String(p.branch || DEFAULT_CFG.branch).trim() || 'main',
          folder: String(p.folder !== undefined ? p.folder : DEFAULT_CFG.folder).trim().replace(/^\/+|\/+$/g, '') || 'estudios',
          token: String(p.token || '').trim()
        };
      }
    } catch (e) {}
    return Object.assign({}, DEFAULT_CFG);
  }

  function saveLocalGhCfg(cfg) {
    try { localStorage.setItem(GH_LOCAL_CFG_KEY, JSON.stringify(cfg)); } catch (e) {}
  }

  // ==========================================================================
  // DETECCIÓN AUTOMÁTICA (COOLIFY SERVER PROXY vs. DIRECTO A GITHUB API)
  // ==========================================================================
  async function detectBackend(force) {
    if (backend.checked && !force) return backend;
    backend.checked = true;
    let foundServer = false;
    if (typeof location !== 'undefined' && /^https?:$/i.test(location.protocol)) {
      try {
        const resp = await fetch('/api/estudios/health', { cache: 'no-store' });
        if (resp.ok) {
          const data = await resp.json();
          if (data && data.ok && data.mode === 'github-server') {
            foundServer = true;
            backend.isServer = true;
            backend.repo = data.repo || DEFAULT_CFG.repo;
            backend.branch = data.branch || DEFAULT_CFG.branch;
            backend.folder = data.folder || DEFAULT_CFG.folder;
            backend.hasToken = Boolean(data.hasToken);
          }
        }
      } catch (e) {}
    }
    if (!foundServer) {
      const lc = loadLocalGhCfg();
      backend.isServer = false;
      backend.repo = lc.repo;
      backend.branch = lc.branch;
      backend.folder = lc.folder;
      backend.hasToken = Boolean(lc.token);
    }
    updateTopbarStatusBadge();
    renderConfigPanel();
    return backend;
  }

  function isAdminAllowed() {
    if (window.EBIAuthGate && typeof window.EBIAuthGate.isAdminUnlocked === 'function') {
      return window.EBIAuthGate.isAdminUnlocked();
    }
    return true;
  }

  function updateTopbarStatusBadge() {
    const el = document.getElementById('ebiStudiesModeBadge');
    const ghGroup = document.getElementById('mesaGithubActionGroup');
    const allowed = isAdminAllowed();
    if (ghGroup) ghGroup.style.display = allowed ? '' : 'none';
    if (!el) return;
    if (!allowed) {
      el.style.display = 'none';
      return;
    }
    el.style.display = '';
    const shortRepo = `${backend.repo || DEFAULT_CFG.repo}/${backend.folder || DEFAULT_CFG.folder}`;
    const ghIco = window.EBIIcons ? window.EBIIcons.svg('github', 13) : '';
    el.innerHTML = backend.hasToken ? `${ghIco} <span>${esc(shortRepo)}</span>` : `${ghIco} <span>${esc(shortRepo)} (solo lectura)</span>`;
    el.title = backend.hasToken
      ? `Conectado a GitHub (${backend.repo} · rama ${backend.branch} · carpeta ${backend.folder}). Clic para configurar.`
      : `Apuntando a GitHub (${shortRepo}). Configura tu GitHub Token en Configuración → Sesión y Data para guardar estudios.`;
    el.classList.toggle('is-cloud', backend.hasToken);
  }

  // ==========================================================================
  // CAPTURA Y RESTAURACIÓN DE ESTADO DE CADA TALLER Y PAQUETE COMPLETO
  // ==========================================================================
  function getActiveMesaTabId() {
    const active = document.querySelector('.mesa-tab-content.active');
    return active ? active.id : 'mesa-morfologia';
  }

  function tabIdToModule(tabId) {
    if (tabId === 'mesa-morfologia') return 'morphology';
    if (tabId === 'mesa-pizarra') return 'pizarra';
    if (tabId === 'mesa-markup') return 'markup';
    if (tabId === 'mesa-herramientas') return 'phrasing';
    if (tabId === 'mesa-arcing') return 'arcing';
    if (tabId === 'mesa-diagramming') return 'diagramming';
    if (tabId === 'mesa-compendio') return 'compendium';
    return 'packs';
  }

  function captureModuleSnapshot(mod) {
    if (mod === 'compendium' && window.CompendiumStudio?.getState) {
      const s = JSON.parse(JSON.stringify(window.CompendiumStudio.getState()));
      return { passageRef: s.passageRef || s.customTitle || 'Compendio', data: s };
    }
    if (mod === 'morphology' && window.MorphologyStudio?.getState) {
      const s = JSON.parse(JSON.stringify(window.MorphologyStudio.getState()));
      return { passageRef: s.passageRef || 'Morfología', data: s };
    }
    if (mod === 'markup' && window.MarkupStudio?.getState) {
      const s = JSON.parse(JSON.stringify(window.MarkupStudio.getState()));
      return { passageRef: s.passageRef || 'Markup', data: s };
    }
    if (mod === 'phrasing' && window.PhrasingStudio?.getState) {
      const s = JSON.parse(JSON.stringify(window.PhrasingStudio.getState()));
      return { passageRef: s.passageRef || 'Fraseo DIALS', data: s };
    }
    if (mod === 'arcing' && window.ArcingStudio?.getState) {
      const s = JSON.parse(JSON.stringify(window.ArcingStudio.getState()));
      return { passageRef: s.passageRef || 'Arcing', data: s };
    }
    if (mod === 'diagramming' && window.DiagrammingStudio?.getState) {
      const s = JSON.parse(JSON.stringify(window.DiagrammingStudio.getState()));
      return { passageRef: s.passageRef || 'Diagramming', data: s };
    }
    if (mod === 'pizarra') {
      let arr = [];
      if (window.EBIPizarraAPI && typeof window.EBIPizarraAPI.getVerses === 'function') {
        arr = window.EBIPizarraAPI.getVerses();
      } else {
        const raw = localStorage.getItem('pizarra_biblica_offline_v1') || localStorage.getItem('exegesis_pizarra_v3_verses') || '[]';
        try { arr = JSON.parse(raw); } catch (e) {}
      }
      const firstRef = (Array.isArray(arr) && arr[0] && arr[0].ref) ? arr[0].ref : 'Pizarra Libre';
      return { passageRef: firstRef, data: { verses: arr } };
    }
    const shared = window.EBIWorkspaceBridge?.getShared ? window.EBIWorkspaceBridge.getShared() : null;
    const mp = window.MorphologyStudio?.getState ? JSON.parse(JSON.stringify(window.MorphologyStudio.getState())) : null;
    const mk = window.MarkupStudio?.getState ? JSON.parse(JSON.stringify(window.MarkupStudio.getState())) : null;
    const ph = window.PhrasingStudio?.getState ? JSON.parse(JSON.stringify(window.PhrasingStudio.getState())) : null;
    const ar = window.ArcingStudio?.getState ? JSON.parse(JSON.stringify(window.ArcingStudio.getState())) : null;
    const dg = window.DiagrammingStudio?.getState ? JSON.parse(JSON.stringify(window.DiagrammingStudio.getState())) : null;
    const cp = window.CompendiumStudio?.getState ? JSON.parse(JSON.stringify(window.CompendiumStudio.getState())) : null;
    const pz = captureModuleSnapshot('pizarra').data;
    const vn = (window.EBIVerseNotes && typeof window.EBIVerseNotes.exportData === 'function') ? window.EBIVerseNotes.exportData() : null;
    const curMod = tabIdToModule(getActiveMesaTabId());
    const curSnap = curMod !== 'packs' ? captureModuleSnapshot(curMod) : null;
    const ref = (curSnap && curSnap.passageRef) || (shared && shared.ref) || (cp && cp.passageRef) || (dg && dg.passageRef) || (ar && ar.passageRef) || (ph && ph.passageRef) || (mk && mk.passageRef) || (mp && mp.passageRef) || 'Estudio Completo';
    return {
      passageRef: ref,
      data: { sharedPassage: shared, morphology: mp, pizarra: pz, markup: mk, phrasing: ph, arcing: ar, diagramming: dg, compendium: cp, verseNotes: vn }
    };
  }

  function applyStudySnapshot(study, sourceLabel) {
    if (!study || !study.data) return;
    const mod = study.module || 'packs';
    const srcTxt = sourceLabel || 'GitHub';

    const applySingle = (m, payload) => {
      if (!payload) return;
      if (m === 'morphology') {
        try { localStorage.setItem('ebi_morphology_studio_v1', JSON.stringify(payload)); } catch (e) {}
        if (window.MorphologyStudio?.getState) {
          Object.assign(window.MorphologyStudio.getState(), { arrows: [] }, payload);
          window.MorphologyStudio.render();
          if (typeof window.MorphologyStudio.warmOriginalMatcher === 'function') window.MorphologyStudio.warmOriginalMatcher();
        }
      } else if (m === 'markup') {
        try { localStorage.setItem('ebi_markup_studio_v1', JSON.stringify(payload)); } catch (e) {}
        if (window.MarkupStudio?.getState) {
          Object.assign(window.MarkupStudio.getState(), { mergeGroups: [], arrows: [] }, payload);
          if (typeof window.MarkupStudio.syncAfterRestore === 'function') window.MarkupStudio.syncAfterRestore();
          else window.MarkupStudio.render();
        }
      } else if (m === 'phrasing') {
        try { localStorage.setItem('biblearc_phrasing_studio_v3', JSON.stringify(payload)); } catch (e) {}
        if (window.PhrasingStudio?.getState) {
          Object.assign(window.PhrasingStudio.getState(), payload);
          window.PhrasingStudio.render();
          if (window.PhrasingStudio.redrawArrows) setTimeout(() => window.PhrasingStudio.redrawArrows(), 60);
        }
      } else if (m === 'arcing') {
        try { localStorage.setItem('ebi_arcing_studio_v1', JSON.stringify(payload)); } catch (e) {}
        if (window.ArcingStudio?.getState) {
          Object.assign(window.ArcingStudio.getState(), payload);
          window.ArcingStudio.render();
          if (window.ArcingStudio.redrawArcs) setTimeout(() => window.ArcingStudio.redrawArcs(), 60);
        }
      } else if (m === 'diagramming') {
        try { localStorage.setItem('ebi_diagramming_studio_v1', JSON.stringify(payload)); } catch (e) {}
        if (window.DiagrammingStudio?.getState) { Object.assign(window.DiagrammingStudio.getState(), payload); window.DiagrammingStudio.render(); }
      } else if (m === 'compendium') {
        const inner = payload.compendium ? payload.compendium : payload;
        try { localStorage.setItem('ebi_compendium_studio_v1', JSON.stringify(inner)); } catch (e) {}
        if (window.CompendiumStudio?.getState) { Object.assign(window.CompendiumStudio.getState(), inner); window.CompendiumStudio.render(); }
      } else if (m === 'pizarra') {
        const arr = Array.isArray(payload) ? payload : (Array.isArray(payload.verses) ? payload.verses : null);
        if (arr) {
          if (window.EBIPizarraAPI && typeof window.EBIPizarraAPI.setVerses === 'function') {
            window.EBIPizarraAPI.setVerses(arr);
          } else {
            try { localStorage.setItem('pizarra_biblica_offline_v1', JSON.stringify(arr)); } catch (e) {}
          }
        }
      }
    };

    if (mod === 'packs') {
      const d = study.data;
      if (d.sharedPassage && window.EBIWorkspaceBridge) window.EBIWorkspaceBridge.saveShared(d.sharedPassage);
      applySingle('morphology', d.morphology);
      applySingle('markup', d.markup);
      applySingle('phrasing', d.phrasing);
      applySingle('arcing', d.arcing);
      applySingle('diagramming', d.diagramming);
      applySingle('compendium', d.compendium);
      applySingle('pizarra', d.pizarra);
      if (window.EBIVerseNotes && typeof window.EBIVerseNotes.importData === 'function') {
        window.EBIVerseNotes.importData(d.verseNotes || {});
      }
      if (window.CompendiumStudio?.render) window.CompendiumStudio.render();
      toast(`📦 Estudio «${study.title || study.passageRef || 'Completo'}» restaurado desde ${srcTxt}`);
    } else {
      applySingle(mod, study.data);
      const targetTab = MODULE_META[mod] && MODULE_META[mod].tab;
      if (targetTab && typeof window.goToShortcut === 'function') window.goToShortcut('mesaInteractiva', targetTab);
      toast(`${MODULE_META[mod]?.icon || '📂'} Estudio «${study.title || study.passageRef || MODULE_META[mod]?.label || mod}» cargado desde ${srcTxt}`);
    }
  }

  // ==========================================================================
  // CLIENTE DIRECTO A GITHUB API (USADO EN LOCAL file:// SIN SERVIDOR)
  // ==========================================================================
  async function directGhFetch(method, apiPath, token, bodyObj) {
    const headers = { 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (bodyObj) headers['Content-Type'] = 'application/json';
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 20000) : null;
    try {
      const resp = await fetch(`https://api.github.com${apiPath}`, {
        method,
        headers,
        body: bodyObj ? JSON.stringify(bodyObj) : undefined,
        cache: 'no-store',
        signal: ctrl ? ctrl.signal : undefined
      });
      let data = null;
      try { data = await resp.json(); } catch (e) {}
      return { status: resp.status, ok: resp.ok, data };
    } catch (err) {
      if (err && err.name === 'AbortError') {
        throw new Error('Tiempo de espera agotado conectando con GitHub (20 s).');
      }
      throw err;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  // ==========================================================================
  // OPERACIONES CRUD EN GITHUB (VÍA SERVIDOR COOLIFY O DIRECTO EN LOCAL)
  // ==========================================================================
  async function listStudies(moduleFilter) {
    await detectBackend();
    const mod = moduleFilter || 'all';
    if (backend.isServer) {
      const resp = await fetch(`/api/estudios?module=${encodeURIComponent(mod)}`, { cache: 'no-store' });
      const json = await resp.json();
      if (!resp.ok || !json.ok) throw new Error(json.error || `HTTP ${resp.status}`);
      return json.items || [];
    }
    const lc = loadLocalGhCfg();
    const mods = mod === 'all' ? ALLOWED_MODULES : (ALLOWED_MODULES.includes(mod) ? [mod] : []);
    const items = [];
    const q = `?ref=${encodeURIComponent(lc.branch)}`;
    const tasks = mods.map(m =>
      directGhFetch('GET', `/repos/${lc.repo}/contents/${encodeGhPath(`${lc.folder}/${m}`)}${q}`, lc.token)
        .then(r => ({ m, r }))
        .catch(() => ({ m, r: { status: 0, data: null } }))
    );
    if (mod === 'all' || mod === 'packs') {
      tasks.push(
        directGhFetch('GET', `/repos/${lc.repo}/contents/${encodeGhPath(lc.folder)}${q}`, lc.token)
          .then(r => ({ m: '__root__', r }))
          .catch(() => ({ m: '__root__', r: { status: 0, data: null } }))
      );
    }
    const results = await Promise.all(tasks);
    results.forEach(({ m, r }) => {
      if (r.status === 200 && Array.isArray(r.data)) {
        const isRoot = m === '__root__';
        r.data.forEach(entry => {
          if (entry.type === 'file' && entry.name.endsWith('.json') && (!isRoot || !entry.name.startsWith('.'))) {
            const baseName = entry.name.replace(/\.json$/i, '');
            items.push({
              id: baseName, module: isRoot ? 'packs' : m, title: baseName.replace(/_/g, ' '),
              fileName: entry.name, path: entry.path, sha: entry.sha, htmlUrl: entry.html_url || ''
            });
          }
        });
      }
    });
    items.sort((a, b) => String(b.fileName).localeCompare(String(a.fileName)));
    return items;
  }

  async function saveStudy(mod, customTitle) {
    if (!isAdminAllowed()) {
      if (window.EBIAuthGate && typeof window.EBIAuthGate.openAdminUnlockModal === 'function') {
        window.EBIAuthGate.openAdminUnlockModal(() => saveStudy(mod, customTitle));
      } else {
        alert('El guardado en GitHub es exclusivo del Administrador. Usa «💻 Guardar en PC (.json)».');
      }
      return null;
    }
    await detectBackend(true);
    if (!backend.hasToken) {
      if (confirm(`Para guardar estudios en GitHub (${backend.repo}/${backend.folder}) necesitas configurar tu GitHub Token.\n\n¿Ir ahora a «⚙️ Configuración → 💾 Sesión y Data» para ingresarlo?`)) {
        closeModal();
        if (typeof window.goToShortcut === 'function') window.goToShortcut('configGeneral', 'config-session');
      }
      return null;
    }

    const targetMod = MODULE_META[mod] ? mod : 'packs';
    const snap = captureModuleSnapshot(targetMod);
    const defaultName = `${snap.passageRef}`;
    const title = customTitle || prompt(`Nombre del estudio para guardar en GitHub (${backend.repo}/${backend.folder}/${targetMod}/):`, defaultName);
    if (!title || !title.trim()) return null;

    const slug = sanitizeId(`${title.trim()}_${new Date().toISOString().slice(0, 10)}`);
    const record = {
      id: slug,
      module: targetMod,
      title: title.trim(),
      passageRef: snap.passageRef,
      savedAt: new Date().toLocaleString(),
      updatedAt: Date.now(),
      data: snap.data
    };

    toast('⏳ Guardando estudio en GitHub…');

    if (backend.isServer) {
      const resp = await fetch('/api/estudios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(record)
      });
      const json = await resp.json();
      if (!resp.ok || !json.ok) {
        alert('⚠️ Error guardando en GitHub: ' + (json.error || resp.status));
        return null;
      }
      toast(`🐙 Guardado en GitHub: ${json.path}`);
      if (modalState.open) await refreshModalList();
      return json;
    }

    // Modo directo desde navegador (file://)
    const lc = loadLocalGhCfg();
    const targetPath = `${lc.folder}/${targetMod}/${slug}.json`;
    let existingSha;
    const cur = await directGhFetch('GET', `/repos/${lc.repo}/contents/${encodeGhPath(targetPath)}?ref=${encodeURIComponent(lc.branch)}`, lc.token);
    if (cur.status === 200 && cur.data && cur.data.sha) existingSha = cur.data.sha;

    const putBody = {
      message: `Guardar estudio (${targetMod}): ${record.title} [skip ci]`,
      content: utf8ToBase64(JSON.stringify(record, null, 2)),
      branch: lc.branch
    };
    if (existingSha) putBody.sha = existingSha;

    const putRes = await directGhFetch('PUT', `/repos/${lc.repo}/contents/${encodeGhPath(targetPath)}`, lc.token, putBody);
    if (putRes.status !== 200 && putRes.status !== 201) {
      alert('⚠️ GitHub rechazó el guardado: ' + ((putRes.data && putRes.data.message) || `HTTP ${putRes.status}`));
      return null;
    }
    toast(`🐙 Guardado en GitHub: ${targetPath}`);
    if (modalState.open) await refreshModalList();
    return putRes.data;
  }

  async function loadStudyByPath(mod, id, filePath) {
    await detectBackend();
    toast('⏳ Cargando estudio desde GitHub…');
    if (backend.isServer) {
      const q = filePath ? `path=${encodeURIComponent(filePath)}` : `module=${encodeURIComponent(mod)}&id=${encodeURIComponent(id)}`;
      const resp = await fetch(`/api/estudios/item?${q}`, { cache: 'no-store' });
      const json = await resp.json();
      if (!resp.ok || !json.ok) { alert('⚠️ No se pudo abrir desde GitHub: ' + (json.error || resp.status)); return; }
      applyStudySnapshot(json.study);
      closeModal();
      return;
    }
    const lc = loadLocalGhCfg();
    const targetPath = filePath || `${lc.folder}/${mod}/${id}.json`;
    const r = await directGhFetch('GET', `/repos/${lc.repo}/contents/${encodeGhPath(targetPath)}?ref=${encodeURIComponent(lc.branch)}`, lc.token);
    if (r.status !== 200 || !r.data || !r.data.content) {
      alert('⚠️ No se encontró el estudio en GitHub: ' + ((r.data && r.data.message) || r.status));
      return;
    }
    const study = JSON.parse(base64ToUtf8(r.data.content));
    applyStudySnapshot(study);
    closeModal();
  }

  async function deleteStudyByPath(mod, id, filePath) {
    if (!confirm('¿Eliminar definitivamente este archivo de tu repositorio de GitHub?')) return;
    await detectBackend();
    if (!backend.hasToken) { alert('Configura tu GitHub Token en ⚙️ Configuración → 💾 Sesión y Data para eliminar archivos.'); return; }

    if (backend.isServer) {
      const q = filePath ? `path=${encodeURIComponent(filePath)}` : `module=${encodeURIComponent(mod)}&id=${encodeURIComponent(id)}`;
      const resp = await fetch(`/api/estudios?${q}`, { method: 'DELETE' });
      const json = await resp.json();
      if (!resp.ok || !json.ok) { alert('⚠️ Error eliminando en GitHub: ' + (json.error || resp.status)); return; }
      toast('🗑️ Archivo eliminado de GitHub');
      await refreshModalList();
      return;
    }

    const lc = loadLocalGhCfg();
    const targetPath = filePath || `${lc.folder}/${mod}/${id}.json`;
    const cur = await directGhFetch('GET', `/repos/${lc.repo}/contents/${encodeGhPath(targetPath)}?ref=${encodeURIComponent(lc.branch)}`, lc.token);
    if (cur.status !== 200 || !cur.data || !cur.data.sha) { alert('No se encontró el archivo en GitHub.'); return; }
    const delRes = await directGhFetch('DELETE', `/repos/${lc.repo}/contents/${encodeGhPath(targetPath)}`, lc.token, {
      message: `Eliminar estudio: ${targetPath} [skip ci]`,
      sha: cur.data.sha,
      branch: lc.branch
    });
    if (delRes.status !== 200) { alert('⚠️ GitHub rechazó el borrado: ' + ((delRes.data && delRes.data.message) || delRes.status)); return; }
    toast('🗑️ Archivo eliminado de GitHub');
    await refreshModalList();
  }

  // ==========================================================================
  // GUARDADO Y CARGA DIRECTA EN DISCO LOCAL (PC .JSON) + EXPORTAR ACTIVO
  // ==========================================================================
  function exportPackToDisk(mod) {
    const targetMod = MODULE_META[mod] ? mod : 'packs';
    const snap = captureModuleSnapshot(targetMod);
    const defaultName = snap.passageRef || 'Estudio_EBI';
    const title = prompt(
      `Nombre para guardar tu estudio en tu PC (.json)\n(Incluye Morfología + Markup + Fraseo + Arcing + Diagramming + Compendio/Bosquejo + Pizarra):`,
      defaultName
    );
    if (!title || !title.trim()) return null;

    const cleanTitle = title.trim();
    const dateStr = new Date().toISOString().slice(0, 10);
    const slug = sanitizeId(`${cleanTitle}_${dateStr}`);
    const record = {
      schema: 'ebi-study-pack-v1',
      id: slug,
      module: targetMod,
      title: cleanTitle,
      passageRef: snap.passageRef,
      savedAt: new Date().toLocaleString(),
      updatedAt: Date.now(),
      data: snap.data
    };

    const blob = new Blob([JSON.stringify(record, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Estudio_${slug}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`💻 Guardado en tu PC: Estudio_${slug}.json`);
    return record;
  }

  function detectLocalStudyPayload(parsed, fileName) {
    if (!parsed) return null;
    const baseTitle = String(fileName || 'Estudio Local').replace(/\.json$/i, '').replace(/^Estudio_/i, '').replace(/_/g, ' ');

    // 1. Formato estándar EBIStudiesStore (packs o módulo individual)
    if (parsed.data && typeof parsed.data === 'object') {
      return {
        module: MODULE_META[parsed.module] ? parsed.module : 'packs',
        title: parsed.title || parsed.passageRef || baseTitle,
        passageRef: parsed.passageRef || baseTitle,
        data: parsed.data
      };
    }
    // 2. Sesión cruda de Pizarra (array de versículos)
    if (Array.isArray(parsed)) {
      const ref = (parsed[0] && parsed[0].ref) ? parsed[0].ref : baseTitle;
      return { module: 'pizarra', title: ref, passageRef: ref, data: { verses: parsed } };
    }
    if (typeof parsed !== 'object') return null;

    // 3. Paquete completo sin envoltorio `data`
    if (parsed.morphology || parsed.markup || parsed.phrasing || parsed.arcing || parsed.diagramming || parsed.compendium || parsed.pizarra) {
      if (parsed.schema === 'ebi-compendium-v1' && parsed.compendium) {
        return { module: 'compendium', title: parsed.passageRef || baseTitle, passageRef: parsed.passageRef || baseTitle, data: parsed.compendium };
      }
      return { module: 'packs', title: parsed.title || baseTitle, passageRef: baseTitle, data: parsed };
    }
    // 4. Exportación individual de cualquiera de los talleres
    if ('paraphrase' in parsed && 'outline' in parsed && 'myBibleNotes' in parsed) {
      return { module: 'compendium', title: parsed.passageRef || parsed.customTitle || baseTitle, passageRef: parsed.passageRef || baseTitle, data: parsed };
    }
    if (parsed.wordColors && !Array.isArray(parsed.lines) && Array.isArray(parsed.verses)) {
      return { module: 'morphology', title: parsed.passageRef || baseTitle, passageRef: parsed.passageRef || baseTitle, data: parsed };
    }
    if (Array.isArray(parsed.propositions) && Array.isArray(parsed.arcs)) {
      return { module: 'arcing', title: parsed.passageRef || baseTitle, passageRef: parsed.passageRef || baseTitle, data: parsed };
    }
    if (Array.isArray(parsed.nodes) && ('paletteGroup' in parsed || 'showGrid' in parsed || 'passageRef' in parsed)) {
      return { module: 'diagramming', title: parsed.passageRef || baseTitle, passageRef: parsed.passageRef || baseTitle, data: parsed };
    }
    if (Array.isArray(parsed.lines) && ('wordColors' in parsed || 'currentPass' in parsed)) {
      return { module: 'phrasing', title: parsed.passageRef || baseTitle, passageRef: parsed.passageRef || baseTitle, data: parsed };
    }
    if (parsed.marks && (parsed.lensNotes || Array.isArray(parsed.verses))) {
      return { module: 'markup', title: parsed.passageRef || baseTitle, passageRef: parsed.passageRef || baseTitle, data: parsed };
    }
    if (Array.isArray(parsed.verses)) {
      return { module: 'pizarra', title: baseTitle, passageRef: baseTitle, data: { verses: parsed.verses } };
    }
    return null;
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
        const normalized = detectLocalStudyPayload(parsed, file.name);
        if (!normalized) {
          alert('Archivo JSON no reconocido como un estudio válido de la Herramienta EBI.');
          return;
        }
        applyStudySnapshot(normalized, 'tu PC');
        closeModal();
      } catch (e) { alert('Error leyendo JSON: ' + e.message); }
    };
    inp.click();
  }

  function triggerActiveModuleExport(evt) {
    if (evt && typeof evt.stopPropagation === 'function') evt.stopPropagation();
    const tabId = getActiveMesaTabId();
    if (tabId === 'mesa-morfologia' && window.MorphologyStudio?.toggleExportMenu) {
      window.MorphologyStudio.toggleExportMenu();
      document.getElementById('morphologyGuidedStudioMount')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else if (tabId === 'mesa-markup' && window.MarkupStudio?.toggleExportMenu) {
      window.MarkupStudio.toggleExportMenu();
      document.getElementById('markupGuidedStudioMount')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else if (tabId === 'mesa-herramientas' && window.PhrasingStudio?.toggleExportMenu) {
      window.PhrasingStudio.toggleExportMenu();
      document.getElementById('phrasingGuidedStudioMount')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else if (tabId === 'mesa-arcing' && window.ArcingStudio?.toggleExportMenu) {
      window.ArcingStudio.toggleExportMenu();
      document.getElementById('arcingGuidedStudioMount')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else if (tabId === 'mesa-diagramming' && window.DiagrammingStudio?.toggleExportMenu) {
      window.DiagrammingStudio.toggleExportMenu();
      document.getElementById('diagrammingStudioMount')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else if (tabId === 'mesa-compendio' && window.CompendiumStudio?.toggleExportMenu) {
      window.CompendiumStudio.toggleExportMenu();
      document.getElementById('compendiumStudioMount')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else if (tabId === 'mesa-pizarra') {
      if (window.EBIPizarraAPI?.exportSessionJson) window.EBIPizarraAPI.exportSessionJson();
      else exportPackToDisk('pizarra');
    } else if (tabId === 'mesa-ai') {
      const btnCopy = document.getElementById('btnAiCopyPrompt');
      if (btnCopy) btnCopy.click();
    } else {
      exportPackToDisk('packs');
    }
  }

  // ==========================================================================
  // PANEL DE CONFIGURACIÓN GITHUB EN ⚙️ CONFIGURACIÓN -> 💾 SESIÓN Y DATA
  // ==========================================================================
  async function saveGithubConfigFromUI(evt) {
    if (evt) evt.preventDefault();
    const repo = normalizeRepo(document.getElementById('cfgGhRepo')?.value || DEFAULT_CFG.repo);
    const branch = (document.getElementById('cfgGhBranch')?.value || 'main').trim() || 'main';
    const folder = (document.getElementById('cfgGhFolder')?.value || 'estudios').trim().replace(/^\/+|\/+$/g, '') || 'estudios';
    const token = (document.getElementById('cfgGhToken')?.value || '').trim();
    const fb = document.getElementById('cfgGhFeedback');

    const showFb = (ok, msg) => {
      if (!fb) return;
      fb.style.display = 'block';
      fb.style.color = ok ? '#15803d' : '#dc2626';
      fb.style.background = ok ? 'rgba(22,163,74,0.12)' : 'rgba(220,38,38,0.12)';
      fb.textContent = msg;
    };

    try {
      if (backend.isServer) {
        const resp = await fetch('/api/github/config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ repo, branch, folder, token })
        });
        const json = await resp.json();
        if (!resp.ok || !json.ok) throw new Error(json.error || `HTTP ${resp.status}`);
        backend.repo = json.repo; backend.branch = json.branch; backend.folder = json.folder; backend.hasToken = Boolean(json.hasToken);
      } else {
        const prev = loadLocalGhCfg();
        const next = { repo, branch, folder, token: token || prev.token };
        saveLocalGhCfg(next);
        backend.repo = next.repo; backend.branch = next.branch; backend.folder = next.folder; backend.hasToken = Boolean(next.token);
      }
      updateTopbarStatusBadge();
      renderConfigPanel();
      const postFb = document.getElementById('cfgGhFeedback');
      if (postFb) {
        postFb.style.display = 'block';
        postFb.style.color = '#15803d';
        postFb.style.background = 'rgba(22,163,74,0.12)';
        postFb.textContent = `✅ Guardado: ${backend.repo} (rama ${backend.branch}, carpeta ${backend.folder}/).`;
      }
    } catch (e) {
      showFb(false, '⚠️ ' + e.message);
    }
  }

  async function testGithubConnectionUI() {
    const repo = normalizeRepo(document.getElementById('cfgGhRepo')?.value || backend.repo);
    const token = (document.getElementById('cfgGhToken')?.value || '').trim();
    const fb = document.getElementById('cfgGhFeedback');
    if (fb) { fb.style.display = 'block'; fb.style.color = '#0369a1'; fb.style.background = 'rgba(2,132,199,0.1)'; fb.textContent = '⏳ Probando conexión con GitHub…'; }
    try {
      let info;
      if (backend.isServer) {
        const resp = await fetch('/api/github/test', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ repo, token })
        });
        info = await resp.json();
        if (!resp.ok || !info.ok) throw new Error(info.error || `HTTP ${resp.status}`);
      } else {
        const lc = loadLocalGhCfg();
        const useTok = token || lc.token;
        const r = await directGhFetch('GET', `/repos/${repo}`, useTok);
        if (r.status !== 200) throw new Error((r.data && r.data.message) || `HTTP ${r.status}`);
        info = { fullName: r.data.full_name, private: r.data.private, defaultBranch: r.data.default_branch, canWrite: Boolean((r.data.permissions && r.data.permissions.push) || useTok) };
      }
      if (fb) {
        fb.style.color = '#15803d';
        fb.style.background = 'rgba(22,163,74,0.12)';
        fb.textContent = `✅ Conectado a ${info.fullName} (${info.private ? 'Privado' : 'Público'} · rama ${info.defaultBranch}) — ${info.canWrite ? 'Con permiso de escritura listo para guardar.' : 'Solo lectura (agrega tu GitHub Token para guardar).'} `;
      }
    } catch (e) {
      if (fb) {
        fb.style.color = '#dc2626';
        fb.style.background = 'rgba(220,38,38,0.12)';
        fb.textContent = '⚠️ No se pudo conectar: ' + e.message;
      }
    }
  }

  function resetDefaultGithubRepoUI() {
    const r = document.getElementById('cfgGhRepo');
    const b = document.getElementById('cfgGhBranch');
    const f = document.getElementById('cfgGhFolder');
    if (r) r.value = DEFAULT_CFG.repo;
    if (b) b.value = DEFAULT_CFG.branch;
    if (f) f.value = DEFAULT_CFG.folder;
  }

  function renderConfigPanel() {
    const mount = document.getElementById('configGithubStudiesMount');
    if (!mount) return;

    if (!isAdminAllowed()) {
      mount.innerHTML = `
        <div class="ebi-admin-gate-box">
          <div class="ebi-admin-gate-icon">🐙</div>
          <h3>Repositorio de GitHub Reservado al Administrador</h3>
          <p>
            El almacenamiento en GitHub está vinculado a la cuenta privada del Administrador.<br>
            Puedes guardar y abrir todos tus estudios libremente en tu computadora usando <strong>💻 Guardar en PC (.json)</strong> y <strong>📂 Cargar desde PC (.json)</strong> en la barra superior de la Mesa de Trabajo.
          </p>
          <button type="button" class="st-btn primary" onclick="if(window.EBIAuthGate) EBIAuthGate.openAdminUnlockModal()">🔓 Desbloquear como Administrador</button>
        </div>
      `;
      return;
    }

    mount.innerHTML = `
      <div class="config-panel-card glass-card" style="grid-column: 1 / -1;">
        <div class="config-panel-header">
          <div class="config-panel-icon-box" style="background:linear-gradient(135deg,#111827,#374151);color:#fff;">🐙</div>
          <div class="config-panel-header-text">
            <h3 class="config-panel-title">Almacenamiento de Estudios en GitHub (Carpeta <code>estudios/</code>)</h3>
            <p class="config-panel-desc">
              Todos tus estudios se guardan y se abren directamente en tu repositorio de GitHub para que nunca se pierdan y puedas acceder desde cualquier PC.
              Por defecto apunta a <code>fundamentado-ebi/ebi-herramienta/estudios</code>, pero puedes cambiar a otro repositorio cuando desees.
            </p>
          </div>
        </div>

        <div style="margin:10px 0 14px;display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <span style="padding:4px 10px;border-radius:999px;font-size:0.78rem;font-weight:800;background:${backend.hasToken ? 'rgba(22,163,74,0.15)' : 'rgba(234,179,8,0.18)'};color:${backend.hasToken ? '#15803d' : '#a16207'};">
            ${backend.hasToken ? '✅ Token GitHub configurado (Lectura y Escritura)' : '⚠️ Falta GitHub Token (Solo lectura — agrega el token para guardar)'}
          </span>
          <span style="font-size:0.78rem;opacity:0.78;">Destino actual: <code>${esc(backend.repo)}/${esc(backend.folder)}</code> (rama <code>${esc(backend.branch)}</code>)</span>
        </div>

        <form onsubmit="EBIStudiesStore.saveGithubConfigFromUI(event)" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;align-items:end;">
          <div>
            <label class="st-lbl" for="cfgGhRepo">Repositorio GitHub (usuario/repo)</label>
            <input type="text" id="cfgGhRepo" class="st-input" value="${esc(backend.repo)}" placeholder="fundamentado-ebi/ebi-herramienta" required />
          </div>
          <div>
            <label class="st-lbl" for="cfgGhBranch">Rama (Branch)</label>
            <input type="text" id="cfgGhBranch" class="st-input" value="${esc(backend.branch)}" placeholder="main" required />
          </div>
          <div>
            <label class="st-lbl" for="cfgGhFolder">Carpeta destino</label>
            <input type="text" id="cfgGhFolder" class="st-input" value="${esc(backend.folder)}" placeholder="estudios" required />
          </div>
          <div>
            <label class="st-lbl" for="cfgGhToken">GitHub Token (PAT · Contents Read/Write)</label>
            <input type="password" id="cfgGhToken" class="st-input" value="" placeholder="${backend.hasToken ? '•••••••• (guardado — escribe solo para cambiarlo)' : 'github_pat_… o ghp_…'}" autocomplete="off" />
          </div>
          <div style="grid-column:1 / -1;display:flex;gap:8px;flex-wrap:wrap;margin-top:2px;">
            <button type="submit" class="st-btn primary st-sm">💾 Guardar configuración GitHub</button>
            <button type="button" class="st-btn secondary st-sm" onclick="EBIStudiesStore.testGithubConnectionUI()">🧪 Probar conexión</button>
            <button type="button" class="st-btn secondary st-sm" onclick="EBIStudiesStore.resetDefaultGithubRepoUI()">↩️ Restaurar predeterminado</button>
            <button type="button" class="st-btn secondary st-sm" onclick="EBIStudiesStore.openModal('all')">📂 Ver estudios en GitHub</button>
          </div>
        </form>

        <div id="cfgGhFeedback" style="display:none;margin-top:12px;padding:10px 12px;border-radius:8px;font-size:0.84rem;font-weight:700;"></div>

        <details style="margin-top:14px;font-size:0.8rem;opacity:0.88;">
          <summary style="cursor:pointer;font-weight:700;">❓ ¿Cómo crear el Token de GitHub en 30 segundos?</summary>
          <ol style="margin:8px 0 0 18px;line-height:1.55;">
            <li>Entra a GitHub → tu foto de perfil → <strong>Settings</strong> → <strong>Developer settings</strong> → <strong>Personal access tokens</strong> → <strong>Fine-grained tokens</strong> → <strong>Generate new token</strong>.</li>
            <li>En <em>Repository access</em> elige <strong>Only select repositories</strong> → selecciona <code>fundamentado-ebi/ebi-herramienta</code> (o el repo que prefieras).</li>
            <li>En <em>Permissions → Repository permissions → Contents</em> selecciona <strong>Read and write</strong>, genera el token y pégalo arriba (o en Coolify como variable de entorno <code>GITHUB_TOKEN</code>).</li>
          </ol>
        </details>
      </div>
    `;
  }

  // ==========================================================================
  // LIMPIADOR GLOBAL DE MESA DE TRABAJO (MÓDULO ACTUAL O TODA LA MESA)
  // ==========================================================================
  // ==========================================================================
  // GUARDADO PROVISIONAL EN NAVEGADOR + RESPALDO AUTOMÁTICO PRE-BORRADO
  // ==========================================================================
  function loadProvisionalList() {
    try {
      const raw = localStorage.getItem(PROVISIONAL_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }

  function persistProvisionalList(list) {
    let cur = list.slice(0, MAX_PROVISIONAL);
    while (cur.length > 0) {
      try {
        localStorage.setItem(PROVISIONAL_KEY, JSON.stringify(cur));
        updateProvisionalBadge();
        return true;
      } catch (e) {
        const autoIdx = cur.map(x => x.kind !== 'manual').lastIndexOf(true);
        if (autoIdx > 0) cur.splice(autoIdx, 1);
        else if (cur.length > 1) cur.pop();
        else {
          try {
            if (cur[0]?.data?.pizarra?.verses) {
              cur[0].data.pizarra.verses = cur[0].data.pizarra.verses.map(v => Object.assign({}, v, { drawData: null }));
            }
            localStorage.setItem(PROVISIONAL_KEY, JSON.stringify(cur));
            updateProvisionalBadge();
            return true;
          } catch (e2) {
            if (isQuotaError(e2) || isQuotaError(e)) {
              toast('⚠️ Memoria local del navegador llena: exporta tu estudio a PC (.json) o elimina avances antiguos en «🕒 Recuperar».');
            }
            return false;
          }
        }
      }
    }
    try { localStorage.setItem(PROVISIONAL_KEY, '[]'); } catch (e) {}
    updateProvisionalBadge();
    return false;
  }

  function isQuotaError(err) {
    if (!err) return false;
    return err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED' || err.code === 22 || err.code === 1014;
  }

  function summarizePackData(d) {
    if (!d) return '';
    const parts = [];
    if (d.morphology && d.morphology.wordColors && Object.keys(d.morphology.wordColors).length) {
      parts.push(`Morfología (${Object.keys(d.morphology.wordColors).length})`);
    }
    if (d.markup && ((d.markup.marks && Object.keys(d.markup.marks).length) || (d.markup.findings && d.markup.findings.length))) {
      parts.push(`Markup (${(d.markup.findings && d.markup.findings.length) || Object.keys(d.markup.marks || {}).length})`);
    }
    if (d.phrasing && Array.isArray(d.phrasing.lines) && d.phrasing.lines.length) {
      parts.push(`DIALS (${d.phrasing.lines.length} lín.)`);
    }
    if (d.arcing && Array.isArray(d.arcing.arcs) && d.arcing.arcs.length) {
      parts.push(`Arcing (${d.arcing.arcs.length} arcos)`);
    }
    if (d.diagramming && Array.isArray(d.diagramming.nodes) && d.diagramming.nodes.length) {
      parts.push(`Diagram (${d.diagramming.nodes.length})`);
    }
    if (d.compendium && (d.compendium.paraphrase || (d.compendium.outline && d.compendium.outline.length) || d.compendium.myBibleNotes)) {
      parts.push('Compendio');
    }
    if (d.pizarra && Array.isArray(d.pizarra.verses) && d.pizarra.verses.length) {
      parts.push(`Pizarra (${d.pizarra.verses.length})`);
    }
    if (d.verseNotes && d.verseNotes.notes && Object.keys(d.verseNotes.notes).length) {
      parts.push(`Notas Versos (${Object.keys(d.verseNotes.notes).length})`);
    }
    return parts.join(' · ') || 'Borrador activo';
  }

  function hasAnyActiveWork(d) {
    if (!d) return false;
    return Boolean(
      (d.morphology && ((d.morphology.wordColors && Object.keys(d.morphology.wordColors).length) || (d.morphology.summaryNote && d.morphology.summaryNote.trim()))) ||
      (d.markup && ((d.markup.marks && Object.keys(d.markup.marks).length) || (d.markup.findings && d.markup.findings.length) || (d.markup.questions && d.markup.questions.length))) ||
      (d.phrasing && Array.isArray(d.phrasing.lines) && d.phrasing.lines.length > 0 && d.phrasing.rawText) ||
      (d.arcing && Array.isArray(d.arcing.propositions) && d.arcing.propositions.length > 0 && d.arcing.rawText) ||
      (d.diagramming && Array.isArray(d.diagramming.nodes) && d.diagramming.nodes.length > 0) ||
      (d.compendium && (d.compendium.paraphrase || d.compendium.myBibleNotes || (d.compendium.outline && d.compendium.outline.length))) ||
      (d.pizarra && Array.isArray(d.pizarra.verses) && d.pizarra.verses.length > 0) ||
      (d.verseNotes && d.verseNotes.notes && Object.keys(d.verseNotes.notes).length > 0)
    );
  }

  function createProvisionalSnapshot(kind, customLabel) {
    const snap = captureModuleSnapshot('packs');
    if (kind !== 'manual' && !hasAnyActiveWork(snap.data)) return null;
    const now = new Date();
    const rec = {
      id: 'prov_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      kind: kind || 'manual',
      title: String(customLabel || snap.passageRef || 'Avance de estudio').trim(),
      passageRef: snap.passageRef || 'Estudio activo',
      savedAt: now.toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }),
      ts: Date.now(),
      summary: summarizePackData(snap.data),
      module: 'packs',
      data: snap.data
    };
    const list = loadProvisionalList();
    if (kind === 'auto') {
      const prevAutoIdx = list.findIndex(x => x && x.kind === 'auto');
      if (prevAutoIdx !== -1) list.splice(prevAutoIdx, 1);
    }
    list.unshift(rec);
    const saved = persistProvisionalList(list);
    return saved ? rec : null;
  }

  function saveAutoProvisionalSnapshot() {
    const snap = captureModuleSnapshot('packs');
    if (!hasAnyActiveWork(snap.data)) {
      return { ok: true, skipped: true, rec: null };
    }
    const rec = createProvisionalSnapshot('auto', `Respaldo automático (${snap.passageRef || 'Mesa activa'})`);
    if (rec && provisionalModalOpen) renderProvisionalModal();
    return { ok: Boolean(rec), skipped: false, rec };
  }

  function saveProvisionalSnapshot(askCustomName) {
    let customLabel = '';
    if (askCustomName) {
      const snap = captureModuleSnapshot('packs');
      const ans = prompt('Etiqueta opcional para este punto de avance en tu navegador:', snap.passageRef || 'Avance de estudio');
      if (ans === null) return null;
      customLabel = ans.trim();
    }
    const rec = createProvisionalSnapshot('manual', customLabel);
    if (rec) {
      const total = loadProvisionalList().length;
      toast(`📌 Avance provisional guardado en tu navegador (#${total}) — «${rec.title}»`);
      if (provisionalModalOpen) renderProvisionalModal();
    }
    return rec;
  }

  function restoreProvisionalSnapshot(id) {
    const list = loadProvisionalList();
    const rec = list.find(x => x.id === id);
    if (!rec || !rec.data) return;
    if (!confirm(`¿Restaurar el avance «${rec.title}» (${rec.savedAt})?\n\n🛡️ Tu estado actual también se guardará antes en el historial por si deseas volver.`)) return;
    createProvisionalSnapshot('pre-restore', `Antes de restaurar (${rec.passageRef})`);
    applyStudySnapshot({ module: 'packs', title: rec.title, passageRef: rec.passageRef, data: rec.data }, 'Avances en navegador');
    closeProvisionalModal();
  }

  function downloadProvisionalJson(id) {
    const rec = loadProvisionalList().find(x => x.id === id);
    if (!rec) return;
    const slug = sanitizeId(rec.title || rec.passageRef || 'avance');
    const payload = {
      schema: 'ebi-study-pack-v1',
      id: slug,
      module: 'packs',
      title: rec.title,
      passageRef: rec.passageRef,
      savedAt: rec.savedAt,
      updatedAt: rec.ts,
      data: rec.data
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Avance_${slug}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`💻 Avance descargado: Avance_${slug}.json`);
  }

  function deleteProvisionalSnapshot(id) {
    const next = loadProvisionalList().filter(x => x.id !== id);
    persistProvisionalList(next);
    renderProvisionalModal();
  }

  function updateProvisionalBadge() {
    const btn = document.getElementById('ebiProvisionalCountBtn');
    if (!btn) return;
    const cnt = loadProvisionalList().length;
    const span = btn.querySelector('.ebi-prov-cnt');
    if (span) span.textContent = cnt > 0 ? ` (${cnt})` : '';
    btn.classList.toggle('has-items', cnt > 0);
  }

  function openProvisionalModal() {
    provisionalModalOpen = true;
    renderProvisionalModal();
  }

  function closeProvisionalModal() {
    provisionalModalOpen = false;
    const el = document.getElementById('ebiProvisionalModalRoot');
    if (el) el.innerHTML = '';
  }

  function renderProvisionalModal() {
    if (!provisionalModalOpen) return;
    let root = document.getElementById('ebiProvisionalModalRoot');
    if (!root) {
      root = document.createElement('div');
      root.id = 'ebiProvisionalModalRoot';
      document.body.appendChild(root);
    }
    const list = loadProvisionalList();
    const kindMeta = {
      manual: { icon: '📌', badge: 'Avance manual', cls: 'manual' },
      auto: { icon: '⏱️', badge: 'Respaldo automático', cls: 'safety' },
      'pre-clear-module': { icon: '🛡️', badge: 'Auto pre-borrado', cls: 'safety' },
      'pre-clear-all': { icon: '🛡️', badge: 'Auto pre-borrado', cls: 'safety' },
      'pre-restore': { icon: '🔄', badge: 'Auto pre-restaurar', cls: 'safety' }
    };

    root.innerHTML = `
      <div class="st-modal-backdrop" style="z-index:10060;" onclick="if(event.target===this) EBIStudiesStore.closeProvisionalModal();">
        <div class="st-modal" style="max-width:740px;width:94vw;max-height:85vh;display:flex;flex-direction:column;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;">
            <div>
              <h3 style="margin:0;">🕒 Avances Provisionales y Recuperación (Este Navegador)</h3>
              <div style="font-size:0.79rem;opacity:0.84;margin-top:3px;">
                Guarda puntos de avance mientras estudias. Además, cada vez que pulsas <strong>Borrar módulo</strong> o <strong>Borrar toda la Mesa</strong>, se crea un respaldo automático aquí por si fue un accidente.
              </div>
            </div>
            <button type="button" class="st-btn secondary st-xs" onclick="EBIStudiesStore.closeProvisionalModal()">✕ Cerrar</button>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;padding:10px;border-radius:10px;background:var(--fs-surface-alt,#f8fafc);border:1px solid var(--fs-border,#cbd5e1);">
            <button type="button" class="st-btn primary st-sm" onclick="EBIStudiesStore.saveProvisionalSnapshot(false)">📌 Guardar avance ahora</button>
            <button type="button" class="st-btn secondary st-sm" onclick="EBIStudiesStore.saveProvisionalSnapshot(true)">🏷️ Guardar avance con nombre…</button>
            <button type="button" class="st-btn secondary st-sm" onclick="EBIStudiesStore.exportPackToDisk('packs')">💻 Exportar todo a PC (.json)</button>
          </div>

          <div style="flex:1;overflow-y:auto;border:1px solid var(--fs-border,#cbd5e1);border-radius:10px;min-height:170px;">
            ${list.length === 0 ? `
              <div style="padding:28px;text-align:center;opacity:0.78;font-size:0.86rem;">
                Aún no tienes avances provisionales guardados en este navegador.<br>
                Pulsa <strong>📌 Guardar avance ahora</strong> para crear tu primer punto de recuperación.
              </div>
            ` : list.map(it => {
              const km = kindMeta[it.kind] || kindMeta.manual;
              return `
                <div class="ebi-prov-row">
                  <div style="min-width:0;flex:1;">
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                      <strong>${km.icon} ${esc(it.title)}</strong>
                      <span class="ebi-prov-pill ${km.cls}">${km.badge}</span>
                      <span style="font-size:0.74rem;opacity:0.72;">${esc(it.savedAt)}</span>
                    </div>
                    <div style="font-size:0.76rem;opacity:0.8;margin-top:3px;">${esc(it.summary)}</div>
                  </div>
                  <div style="display:flex;gap:5px;flex-shrink:0;flex-wrap:wrap;">
                    <button type="button" class="st-btn primary st-xs" onclick="EBIStudiesStore.restoreProvisionalSnapshot('${esc(it.id)}')">↩️ Restaurar</button>
                    <button type="button" class="st-btn secondary st-xs" onclick="EBIStudiesStore.downloadProvisionalJson('${esc(it.id)}')" title="Descargar este avance a tu PC como .json">💻 .json</button>
                    <button type="button" class="st-btn secondary st-xs mesa-danger-btn" onclick="EBIStudiesStore.deleteProvisionalSnapshot('${esc(it.id)}')" title="Eliminar este punto del historial">🗑️</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;
  }

  function clearCurrentTab(explicitTabId) {
    const tabId = explicitTabId || getActiveMesaTabId();
    const labelMap = {
      'mesa-morfologia': '1. Morfología (9 Colores)',
      'mesa-markup': '2. Estudio Markup (7 Lentes)',
      'mesa-herramientas': '3. Fraseo DIALS',
      'mesa-arcing': '4. Arqueo / Arcing',
      'mesa-diagramming': '5. Diagramming',
      'mesa-compendio': '6. Compendio y Bosquejo',
      'mesa-ai': '7. Asistente Exegético IA',
      'mesa-pizarra': 'Pizarra Libre'
    };
    if (!confirm(`¿Borrar únicamente el módulo «${labelMap[tabId] || tabId}»?\n\n🛡️ Se guardará un respaldo automático en «🕒 Recuperar» por si deseas recuperarlo.\n✅ Los demás módulos y tus estudios guardados en GitHub / PC NO se borrarán.`)) return;
    createProvisionalSnapshot('pre-clear-module', `Antes de borrar: ${labelMap[tabId] || tabId}`);
    resetSingleModule(tabId);
    toast(`🧹 Módulo «${labelMap[tabId] || 'Taller'}» borrado — respaldo guardado en «🕒 Recuperar»`);
  }

  function clearEntireMesa() {
    if (!confirm('⚠️ ¿Borrar TODA la Mesa de Trabajo activa (Morfología, Markup, Fraseo DIALS, Arcing, Diagramming, Compendio, Asistente IA y Pizarra) para empezar un pasaje desde cero?\n\n🛡️ Se guardará un respaldo automático en «🕒 Recuperar» por si fue un accidente.\n✅ Tus archivos guardados en GitHub y en tu PC permanecerán intactos.')) return;
    createProvisionalSnapshot('pre-clear-all', 'Antes de borrar TODA la Mesa');
    ['mesa-morfologia', 'mesa-markup', 'mesa-herramientas', 'mesa-arcing', 'mesa-diagramming', 'mesa-compendio', 'mesa-ai', 'mesa-pizarra'].forEach(resetSingleModule);
    if (window.EBIVerseNotes && typeof window.EBIVerseNotes.clearAll === 'function') window.EBIVerseNotes.clearAll();
    try {
      localStorage.removeItem('ebi_shared_passage_v1');
      localStorage.removeItem('activeBibleRef');
      localStorage.removeItem('exegesisWorkspace');
      localStorage.removeItem('exegesisWorkSpaceV2');
      localStorage.removeItem('workspaceAutoSave');
    } catch (e) {}
    const badge = document.getElementById('activePassageBadge');
    const badgeLabel = document.getElementById('activePassageLabel');
    if (badgeLabel) badgeLabel.textContent = '—';
    if (badge) badge.style.display = 'none';
    const legacyWs = document.querySelector('.interactive-workspace');
    if (legacyWs) legacyWs.innerHTML = '';
    if (typeof window.syncSavorSummaryBox === 'function') window.syncSavorSummaryBox('', null);
    toast('🗑️ Mesa borrada — respaldo automático guardado en «🕒 Recuperar» por si deseas volver');
  }

  function resetSingleModule(tabId) {
    if (tabId === 'mesa-morfologia') {
      if (window.MorphologyStudio && typeof window.MorphologyStudio.resetModule === 'function') {
        window.MorphologyStudio.resetModule();
      } else if (window.MorphologyStudio?.getState) {
        const s = window.MorphologyStudio.getState();
        s.passageRef = 'Sin pasaje cargado'; s.rawText = ''; s.verses = []; s.bibleMeta = null;
        s.wordColors = {}; s.wordNotes = {}; s.manualNotes = []; s.summaryNote = '';
        try { localStorage.setItem('ebi_morphology_studio_v1', JSON.stringify(s)); } catch (e) {}
        window.MorphologyStudio.render();
      }
    } else if (tabId === 'mesa-compendio') {
      if (window.CompendiumStudio && typeof window.CompendiumStudio.resetModule === 'function') {
        window.CompendiumStudio.resetModule();
      } else {
        try { localStorage.removeItem('ebi_compendium_studio_v1'); } catch (e) {}
      }
    } else if (tabId === 'mesa-diagramming') {
      if (window.DiagrammingStudio && typeof window.DiagrammingStudio.resetModule === 'function') {
        window.DiagrammingStudio.resetModule();
      } else if (window.DiagrammingStudio?.getState) {
        const s = window.DiagrammingStudio.getState();
        s.passageRef = 'Sin pasaje cargado'; s.rawText = ''; s.bibleMeta = null;
        s.nodes = []; s.selectedNodeId = null; s.summaryNote = ''; s.feedback = null; s.currentStep = 0;
        try { localStorage.setItem('ebi_diagramming_studio_v1', JSON.stringify(s)); } catch (e) {}
        window.DiagrammingStudio.render();
      }
    } else if (tabId === 'mesa-arcing') {
      if (window.ArcingStudio && typeof window.ArcingStudio.resetModule === 'function') {
        window.ArcingStudio.resetModule();
      } else if (window.ArcingStudio?.getState) {
        const s = window.ArcingStudio.getState();
        s.passageRef = 'Sin pasaje cargado'; s.rawText = ''; s.bibleMeta = null;
        s.propositions = []; s.arcs = []; s.selectedArcId = null; s.selectedPropId = null;
        s.mainSummary = ''; s.application = ''; s.feedback = null; s.tutorChat = []; s.currentStep = 0;
        try { localStorage.setItem('ebi_arcing_studio_v1', JSON.stringify(s)); } catch (e) {}
        window.ArcingStudio.render();
      }
    } else if (tabId === 'mesa-herramientas') {
      if (window.PhrasingStudio && typeof window.PhrasingStudio.resetModule === 'function') {
        window.PhrasingStudio.resetModule();
      } else if (window.PhrasingStudio?.getState) {
        const s = window.PhrasingStudio.getState();
        s.passageRef = 'Sin pasaje cargado'; s.rawText = ''; s.verses = []; s.bibleMeta = null;
        s.lines = []; s.wordColors = {}; s.wordNotes = {}; s.selectedLineId = null;
        s.savor = { mainIdea: '', head: '', heart: '', hands: '' }; s.feedback = null; s.tutorChat = []; s.currentPass = 0;
        try { localStorage.setItem('biblearc_phrasing_studio_v3', JSON.stringify(s)); } catch (e) {}
        window.PhrasingStudio.render();
      }
      try {
        localStorage.removeItem('exegesisWorkspace');
        localStorage.removeItem('exegesisWorkSpaceV2');
        localStorage.removeItem('workspaceAutoSave');
      } catch (e) {}
      if (typeof window.syncSavorSummaryBox === 'function') window.syncSavorSummaryBox('', null);
    } else if (tabId === 'mesa-markup') {
      if (window.MarkupStudio && typeof window.MarkupStudio.resetModule === 'function') {
        window.MarkupStudio.resetModule();
      } else if (window.MarkupStudio?.getState) {
        const s = window.MarkupStudio.getState();
        s.passageRef = 'Sin pasaje cargado'; s.rawText = ''; s.verses = []; s.bibleMeta = null;
        s.marks = {}; s.wordNotes = {}; s.questions = []; s.selectedToken = null;
        s.lensNotes = { attention: '', questions: '', topics: '', commands: '', context: '', transitions: '', theology: '' };
        s.feedback = null; s.tutorChat = []; s.currentStep = 0;
        try { localStorage.setItem('ebi_markup_studio_v1', JSON.stringify(s)); } catch (e) {}
        window.MarkupStudio.render();
      }
    } else if (tabId === 'mesa-pizarra') {
      if (window.EBIPizarraAPI && typeof window.EBIPizarraAPI.clearAll === 'function') {
        window.EBIPizarraAPI.clearAll();
      } else {
        try {
          localStorage.removeItem('pizarra_biblica_offline_v1');
          localStorage.removeItem('exegesis_pizarra_v3_verses');
          const listEl = document.getElementById('pzVerseList');
          const cntEl = document.getElementById('pzVerseCount');
          const badgeEl = document.getElementById('pzNavBadgeCount');
          if (listEl) listEl.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:36px 20px;opacity:0.75;">Pizarra limpia. Usa la barra superior <strong>📖 PASAJE</strong> o <strong>⚙️ Cargar Textos y Biblias</strong> para añadir versículos.</div>';
          if (cntEl) cntEl.textContent = '0';
          if (badgeEl) badgeEl.textContent = '0';
        } catch (e) {}
      }
    } else if (tabId === 'mesa-ai') {
      if (typeof window.EBIResetAiSession === 'function') {
        window.EBIResetAiSession(true);
      } else {
        const aiInput = document.getElementById('aiInput');
        if (aiInput) aiInput.value = '';
      }
    }
  }

  // ==========================================================================
  // MODAL UNIFICADO DE ESTUDIOS EN GITHUB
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
    if (!isAdminAllowed()) {
      if (window.EBIAuthGate && typeof window.EBIAuthGate.openAdminUnlockModal === 'function') {
        window.EBIAuthGate.openAdminUnlockModal(() => openModal(defaultFilter));
      } else {
        alert('El acceso a GitHub es exclusivo del Administrador. Usa «📂 Cargar desde PC (.json)».');
      }
      return;
    }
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
    const filtered = (modalState.items || []).filter(it => !q || (it.title || '').toLowerCase().includes(q) || (it.fileName || '').toLowerCase().includes(q));
    const curMod = tabIdToModule(getActiveMesaTabId());
    const curMeta = MODULE_META[curMod] || MODULE_META.packs;

    root.innerHTML = `
      <div class="st-modal-backdrop" style="z-index:10050;" onclick="if(event.target===this) EBIStudiesStore.closeModal();">
        <div class="st-modal" style="max-width:780px;width:94vw;max-height:86vh;display:flex;flex-direction:column;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;">
            <div>
              <h3 style="margin:0;">🐙 Estudios en GitHub (<code>${esc(backend.repo)}/${esc(backend.folder)}</code>)</h3>
              <div style="font-size:0.78rem;opacity:0.85;margin-top:3px;">
                Rama: <code>${esc(backend.branch)}</code> · ${backend.hasToken ? '✅ Listo para guardar y abrir desde cualquier PC' : '⚠️ Configura tu GitHub Token en ⚙️ Configuración para guardar'}
              </div>
            </div>
            <button type="button" class="st-btn secondary st-xs" onclick="EBIStudiesStore.closeModal()">✕ Cerrar</button>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;padding:10px;border-radius:10px;background:var(--fs-surface-alt,#f8fafc);border:1px solid var(--fs-border,#cbd5e1);">
            <button type="button" class="st-btn primary st-sm" onclick="EBIStudiesStore.saveStudy('packs')">💾 Guardar Pasaje Completo en GitHub</button>
            ${curMod !== 'packs' ? `<button type="button" class="st-btn secondary st-sm" onclick="EBIStudiesStore.saveStudy('${curMod}')">${curMeta.icon} Guardar solo ${esc(curMeta.label)}</button>` : ''}
            <button type="button" class="st-btn secondary st-sm" onclick="EBIStudiesStore.exportPackToDisk('packs')">💻 Guardar en PC (.json)</button>
            <button type="button" class="st-btn secondary st-sm" onclick="EBIStudiesStore.importJsonFromDisk()">📂 Cargar desde PC (.json)</button>
            <button type="button" class="st-btn secondary st-sm" onclick="EBIStudiesStore.closeModal(); if(window.goToShortcut) window.goToShortcut('configGeneral','config-session');">⚙️ Configurar Repo / Token</button>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:10px;">
            <select class="st-input" style="width:auto;" onchange="EBIStudiesStore.setFilter(this.value)">
              <option value="all" ${modalState.filterMod === 'all' ? 'selected' : ''}>Todos los módulos</option>
              ${Object.keys(MODULE_META).map(k => `<option value="${k}" ${modalState.filterMod === k ? 'selected' : ''}>${MODULE_META[k].icon} ${MODULE_META[k].label}</option>`).join('')}
            </select>
            <input type="text" class="st-input" style="flex:1;min-width:180px;" value="${esc(modalState.search)}"
              placeholder="🔎 Buscar estudio guardado en GitHub..." oninput="EBIStudiesStore.setSearch(this.value)" />
            <button type="button" class="st-btn secondary st-sm" onclick="EBIStudiesStore.refreshModalList()">🔄 Actualizar</button>
          </div>

          <div style="overflow-y:auto;flex:1;min-height:180px;">
            ${modalState.loading ? '<div style="padding:20px;text-align:center;opacity:0.75;">⏳ Consultando GitHub…</div>' : ''}
            ${modalState.error ? `<div style="padding:12px;color:#dc2626;font-size:0.84rem;">⚠️ ${esc(modalState.error)}</div>` : ''}
            ${!modalState.loading && !filtered.length ? `<div style="padding:26px;text-align:center;opacity:0.78;font-size:0.86rem;">No hay archivos <code>.json</code> en <code>${esc(backend.repo)}/${esc(backend.folder)}</code> para este filtro todavía. Pulsa <strong>💾 Guardar Pasaje Completo en GitHub</strong> para crear el primero.</div>` : ''}
            ${!modalState.loading ? filtered.map(it => {
              const mm = MODULE_META[it.module] || MODULE_META.packs;
              return `
                <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px;border:1px solid var(--fs-border,#cbd5e1);border-radius:10px;margin-bottom:7px;background:var(--fs-surface,#fff);">
                  <div>
                    <div style="font-weight:800;font-size:0.88rem;">${mm.icon} ${esc(it.title)}</div>
                    <div style="font-size:0.74rem;opacity:0.75;margin-top:2px;">
                      <span>${esc(mm.label)}</span> · <code>${esc(it.path || it.fileName)}</code>
                    </div>
                  </div>
                  <div style="display:flex;gap:5px;flex-wrap:wrap;flex-shrink:0;">
                    <button type="button" class="st-btn primary st-xs" onclick="EBIStudiesStore.loadStudyByPath('${esc(it.module)}','${esc(it.id)}','${esc(it.path || '')}')">📂 Abrir</button>
                    ${it.htmlUrl ? `<a class="st-btn secondary st-xs" style="text-decoration:none;" href="${esc(it.htmlUrl)}" target="_blank" rel="noopener" title="Ver en GitHub">🐙</a>` : ''}
                    <button type="button" class="st-btn secondary st-xs" style="color:#dc2626;" onclick="EBIStudiesStore.deleteStudyByPath('${esc(it.module)}','${esc(it.id)}','${esc(it.path || '')}')" title="Eliminar de GitHub">🗑️</button>
                  </div>
                </div>
              `;
            }).join('') : ''}
          </div>
        </div>
      </div>
    `;
  }

  document.addEventListener('DOMContentLoaded', () => { detectBackend(); updateProvisionalBadge(); });

  return {
    detectBackend,
    updateTopbarStatusBadge,
    openModal,
    closeModal,
    refreshModalList,
    saveStudy,
    loadStudyByPath,
    deleteStudyByPath,
    exportPackToDisk,
    importJsonFromDisk,
    triggerActiveModuleExport,
    saveGithubConfigFromUI,
    testGithubConnectionUI,
    resetDefaultGithubRepoUI,
    renderConfigPanel,
    setFilter: f => { modalState.filterMod = f; refreshModalList(); },
    setSearch: v => { modalState.search = v || ''; renderModal(); },
    saveProvisionalSnapshot,
    saveAutoProvisionalSnapshot,
    openProvisionalModal,
    closeProvisionalModal,
    restoreProvisionalSnapshot,
    downloadProvisionalJson,
    deleteProvisionalSnapshot,
    updateProvisionalBadge,
    clearCurrentTab,
    clearEntireMesa
  };
})();
