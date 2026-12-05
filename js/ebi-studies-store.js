// ============================================================================
// GESTOR UNIFICADO DE ESTUDIOS EN GITHUB + LIMPIADOR GLOBAL DE MESA
// Por defecto guarda y lee en: fundamentado-ebi/ebi-herramienta · rama main · estudios/
// Configurable desde ⚙️ Configuración -> 💾 Sesión y Data (cualquier repo/rama/carpeta)
//  - En VPS Coolify (server.js): usa /api/estudios y /api/github/* (token seguro en servidor)
//  - En PC local (file://): conecta directo a https://api.github.com (mismo repo!)
// ============================================================================
window.EBIStudiesStore = (function () {
  const GH_LOCAL_CFG_KEY = 'ebi_github_studies_cfg_v1';
  const DEFAULT_CFG = {
    repo: 'fundamentado-ebi/ebi-herramienta',
    branch: 'main',
    folder: 'estudios',
    token: ''
  };

  const MODULE_META = {
    packs:       { icon: '📦', label: 'Paquete Completo (Toda la Mesa)', tab: null },
    pizarra:     { icon: '🎨', label: 'Pizarra Libre', tab: 'mesa-pizarra' },
    markup:      { icon: '🔭', label: 'Markup (7 Lentes)', tab: 'mesa-markup' },
    phrasing:    { icon: '📐', label: 'Fraseo DIALS', tab: 'mesa-herramientas' },
    arcing:      { icon: '🏹', label: 'Arqueo / Arcing', tab: 'mesa-arcing' },
    diagramming: { icon: '🔬', label: 'Diagramming', tab: 'mesa-diagramming' }
  };
  const ALLOWED_MODULES = ['packs', 'markup', 'phrasing', 'arcing', 'diagramming', 'pizarra'];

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

  function updateTopbarStatusBadge() {
    const el = document.getElementById('ebiStudiesModeBadge');
    if (!el) return;
    const shortRepo = `${backend.repo}/${backend.folder}`;
    el.textContent = backend.hasToken ? `🐙 ${shortRepo}` : `🐙 ${shortRepo} (solo lectura)`;
    el.title = backend.hasToken
      ? `Conectado a GitHub (${backend.repo} · rama ${backend.branch} · carpeta ${backend.folder}). Clic para configurar.`
      : `Apuntando a GitHub (${shortRepo}). Configura tu GitHub Token en ⚙️ Configuración → 💾 Sesión y Data para guardar estudios.`;
    el.classList.toggle('is-cloud', backend.hasToken);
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
      const raw = localStorage.getItem('exegesis_pizarra_v3_verses') || localStorage.getItem('pizarraVersesV1') || '[]';
      let arr = [];
      try { arr = JSON.parse(raw); } catch (e) {}
      const firstRef = (Array.isArray(arr) && arr[0] && arr[0].ref) ? arr[0].ref : 'Pizarra Libre';
      return { passageRef: firstRef, data: { verses: arr } };
    }
    const shared = window.EBIWorkspaceBridge?.getShared ? window.EBIWorkspaceBridge.getShared() : null;
    const mk = window.MarkupStudio?.getState ? JSON.parse(JSON.stringify(window.MarkupStudio.getState())) : null;
    const ph = window.PhrasingStudio?.getState ? JSON.parse(JSON.stringify(window.PhrasingStudio.getState())) : null;
    const ar = window.ArcingStudio?.getState ? JSON.parse(JSON.stringify(window.ArcingStudio.getState())) : null;
    const dg = window.DiagrammingStudio?.getState ? JSON.parse(JSON.stringify(window.DiagrammingStudio.getState())) : null;
    const pz = captureModuleSnapshot('pizarra').data;
    const curMod = tabIdToModule(getActiveMesaTabId());
    const curSnap = curMod !== 'packs' ? captureModuleSnapshot(curMod) : null;
    const ref = (curSnap && curSnap.passageRef) || (shared && shared.ref) || (dg && dg.passageRef) || (ar && ar.passageRef) || (ph && ph.passageRef) || (mk && mk.passageRef) || 'Estudio Completo';
    return {
      passageRef: ref,
      data: { sharedPassage: shared, pizarra: pz, markup: mk, phrasing: ph, arcing: ar, diagramming: dg }
    };
  }

  function applyStudySnapshot(study) {
    if (!study || !study.data) return;
    const mod = study.module || 'packs';

    const applySingle = (m, payload) => {
      if (!payload) return;
      if (m === 'markup') {
        try { localStorage.setItem('ebi_markup_studio_v1', JSON.stringify(payload)); } catch (e) {}
        if (window.MarkupStudio?.getState) { Object.assign(window.MarkupStudio.getState(), payload); window.MarkupStudio.render(); }
      } else if (m === 'phrasing') {
        try { localStorage.setItem('ebi_phrasing_studio_v3', JSON.stringify(payload)); } catch (e) {}
        if (window.PhrasingStudio?.getState) { Object.assign(window.PhrasingStudio.getState(), payload); window.PhrasingStudio.render(); }
      } else if (m === 'arcing') {
        try { localStorage.setItem('ebi_arcing_studio_v1', JSON.stringify(payload)); } catch (e) {}
        if (window.ArcingStudio?.getState) {
          Object.assign(window.ArcingStudio.getState(), payload);
          window.ArcingStudio.render();
          if (window.ArcingStudio.redrawArcs) window.ArcingStudio.redrawArcs();
        }
      } else if (m === 'diagramming') {
        try { localStorage.setItem('ebi_diagramming_studio_v1', JSON.stringify(payload)); } catch (e) {}
        if (window.DiagrammingStudio?.getState) { Object.assign(window.DiagrammingStudio.getState(), payload); window.DiagrammingStudio.render(); }
      } else if (m === 'pizarra' && Array.isArray(payload.verses)) {
        try { localStorage.setItem('exegesis_pizarra_v3_verses', JSON.stringify(payload.verses)); } catch (e) {}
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
      toast(`📦 Estudio «${study.title}» restaurado desde GitHub`);
    } else {
      applySingle(mod, study.data);
      const targetTab = MODULE_META[mod] && MODULE_META[mod].tab;
      if (targetTab && typeof window.goToShortcut === 'function') window.goToShortcut('mesaInteractiva', targetTab);
      toast(`${MODULE_META[mod]?.icon || '🐙'} Estudio «${study.title}» cargado desde GitHub`);
    }
  }

  // ==========================================================================
  // CLIENTE DIRECTO A GITHUB API (USADO EN LOCAL file:// SIN SERVIDOR)
  // ==========================================================================
  async function directGhFetch(method, apiPath, token, bodyObj) {
    const headers = { 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (bodyObj) headers['Content-Type'] = 'application/json';
    const resp = await fetch(`https://api.github.com${apiPath}`, {
      method,
      headers,
      body: bodyObj ? JSON.stringify(bodyObj) : undefined,
      cache: 'no-store'
    });
    let data = null;
    try { data = await resp.json(); } catch (e) {}
    return { status: resp.status, ok: resp.ok, data };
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
    for (const m of mods) {
      const r = await directGhFetch('GET', `/repos/${lc.repo}/contents/${encodeGhPath(`${lc.folder}/${m}`)}${q}`, lc.token);
      if (r.status === 200 && Array.isArray(r.data)) {
        r.data.forEach(entry => {
          if (entry.type === 'file' && entry.name.endsWith('.json')) {
            const baseName = entry.name.replace(/\.json$/i, '');
            items.push({
              id: baseName, module: m, title: baseName.replace(/_/g, ' '),
              fileName: entry.name, path: entry.path, sha: entry.sha, htmlUrl: entry.html_url || ''
            });
          }
        });
      }
    }
    if (mod === 'all' || mod === 'packs') {
      const rRoot = await directGhFetch('GET', `/repos/${lc.repo}/contents/${encodeGhPath(lc.folder)}${q}`, lc.token);
      if (rRoot.status === 200 && Array.isArray(rRoot.data)) {
        rRoot.data.forEach(entry => {
          if (entry.type === 'file' && entry.name.endsWith('.json') && !entry.name.startsWith('.')) {
            const baseName = entry.name.replace(/\.json$/i, '');
            items.push({
              id: baseName, module: 'packs', title: baseName.replace(/_/g, ' '),
              fileName: entry.name, path: entry.path, sha: entry.sha, htmlUrl: entry.html_url || ''
            });
          }
        });
      }
    }
    items.sort((a, b) => String(b.fileName).localeCompare(String(a.fileName)));
    return items;
  }

  async function saveStudy(mod, customTitle) {
    await detectBackend();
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

  function importJsonFromDisk() {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.json,application/json';
    inp.onchange = async () => {
      const file = inp.files && inp.files[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (!parsed || !parsed.data) { alert('Archivo JSON no válido.'); return; }
        applyStudySnapshot(parsed);
        closeModal();
      } catch (e) { alert('Error leyendo JSON: ' + e.message); }
    };
    inp.click();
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
    if (!confirm(`¿Limpiar el espacio de trabajo actual en «${labelMap[tabId] || tabId}»?\n(Tus estudios guardados en GitHub NO se borrarán.)`)) return;
    resetSingleModule(tabId);
    toast(`🧹 «${labelMap[tabId] || 'Taller'}» limpiado`);
  }

  function clearEntireMesa() {
    if (!confirm('⚠️ ¿Borrar TODA la Mesa de Trabajo activa (Pizarra, Markup, Fraseo DIALS, Arcing, Diagramming y chat IA) para empezar un pasaje desde cero?\n\n✅ Tus archivos guardados en GitHub permanecerán intactos.')) return;
    ['mesa-pizarra', 'mesa-markup', 'mesa-herramientas', 'mesa-arcing', 'mesa-diagramming', 'mesa-ai'].forEach(resetSingleModule);
    try { localStorage.removeItem('ebi_shared_passage_v1'); } catch (e) {}
    toast('🧹 Toda la Mesa de Trabajo fue reiniciada desde cero');
  }

  function resetSingleModule(tabId) {
    if (tabId === 'mesa-diagramming' && window.DiagrammingStudio?.getState) {
      const s = window.DiagrammingStudio.getState();
      s.nodes = []; s.selectedNodeId = null; s.summaryNote = ''; s.feedback = null;
      try { localStorage.setItem('ebi_diagramming_studio_v1', JSON.stringify(s)); } catch (e) {}
      window.DiagrammingStudio.render();
    } else if (tabId === 'mesa-arcing' && window.ArcingStudio?.getState) {
      const s = window.ArcingStudio.getState();
      s.arcs = []; s.mainSummary = ''; s.application = ''; s.feedback = null;
      try { localStorage.setItem('ebi_arcing_studio_v1', JSON.stringify(s)); } catch (e) {}
      window.ArcingStudio.render();
    } else if (tabId === 'mesa-herramientas' && window.PhrasingStudio?.getState) {
      const s = window.PhrasingStudio.getState();
      s.lines = []; s.wordColors = {}; s.wordNotes = {}; s.savor = { mainIdea: '', head: '', heart: '', hands: '' }; s.feedback = null; s.currentPass = 0;
      try { localStorage.setItem('ebi_phrasing_studio_v3', JSON.stringify(s)); } catch (e) {}
      window.PhrasingStudio.render();
    } else if (tabId === 'mesa-markup' && window.MarkupStudio?.getState) {
      const s = window.MarkupStudio.getState();
      s.marks = {}; s.wordNotes = {}; s.questions = []; s.lensNotes = {}; s.feedback = null; s.currentStep = 0;
      try { localStorage.setItem('ebi_markup_studio_v1', JSON.stringify(s)); } catch (e) {}
      window.MarkupStudio.render();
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
      document.getElementById('btnAiResetChat')?.click();
      const aiInput = document.getElementById('aiInput');
      if (aiInput) aiInput.value = '';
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
            <button type="button" class="st-btn secondary st-sm" onclick="EBIStudiesStore.importJsonFromDisk()">📥 Importar .JSON</button>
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

  document.addEventListener('DOMContentLoaded', () => { detectBackend(); });

  return {
    detectBackend,
    openModal,
    closeModal,
    refreshModalList,
    saveStudy,
    loadStudyByPath,
    deleteStudyByPath,
    importJsonFromDisk,
    saveGithubConfigFromUI,
    testGithubConnectionUI,
    resetDefaultGithubRepoUI,
    renderConfigPanel,
    setFilter: f => { modalState.filterMod = f; refreshModalList(); },
    setSearch: v => { modalState.search = v || ''; renderModal(); },
    clearCurrentTab,
    clearEntireMesa
  };
})();
