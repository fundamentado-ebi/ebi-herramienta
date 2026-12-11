/* ============================================================================
   EBI EXÉGESIS — CONTROL DE PERMISOS Y VISIBILIDAD POR ROL (v23.5)
   ----------------------------------------------------------------------------
   Permite al Administrador decidir desde Configuración -> Acceso y Contraseña
   qué módulos de la Mesa de Trabajo y qué funciones automáticas (auto-colorear,
   autocompletar, revisión offline, asistencia IA, Tutor) ven TODOS los usuarios
   y cuáles aparecen SOLO AL ADMINISTRADOR.
   - Persistencia en servidor Coolify: GET/PUT /api/config/features (.features.json)
   - Respaldo/portabilidad: Exportar / Importar .json (0 escrituras en localStorage)
   - Valores por defecto: IA (7), Pizarra Libre y Sermón (8) = Solo Administrador.
   Exposición global: window.EBIAccessControl
   ============================================================================ */
(function (global) {
  'use strict';

  const VERSION = '23.6';
  const HIDDEN_CLASS = 'eac-hidden-by-policy';
  const CARD_ID = 'ebiAccessControlCard';

  const MODULE_DEFS = [
    { id: 'mesa-morfologia',   label: '1. Morfología (9 Colores)',     shortMatch: /\b1\b.*morf|^morf/i,     defaultScope: 'all',   desc: 'Análisis morfológico y 9 colores gramaticales' },
    { id: 'mesa-markup',       label: '2. Estudio Markup (7 Lentes)',  shortMatch: /\b2\b.*mark|^mark/i,     defaultScope: 'all',   desc: 'Observación con los 7 Lentes de Biblearc' },
    { id: 'mesa-herramientas', label: '3. Fraseo DIALS',               shortMatch: /\b3\b.*dial|fraseo/i,    defaultScope: 'all',   desc: 'Fraseo estructural, 9 frases y 27 relaciones' },
    { id: 'mesa-arcing',       label: '4. Arqueo / Arcing',            shortMatch: /\b4\b.*arc|^arcing/i,    defaultScope: 'all',   desc: 'Arcos curvos lógicos y 18 relaciones' },
    { id: 'mesa-diagramming',  label: '5. Diagramming (Gramática)',    shortMatch: /\b5\b.*diag|^diag/i,     defaultScope: 'all',   desc: 'Diagramación sintáctica Reed-Kellogg' },
    { id: 'mesa-compendio',    label: '6. Compendio y Bosquejo',       shortMatch: /\b6\b.*comp|^comp/i,     defaultScope: 'all',   desc: 'Síntesis maestro, My Bible, Savor y PDF' },
    { id: 'mesa-ai',           label: '7. Asistente Exegético IA',     shortMatch: /\b7\b.*\bia\b|^ia$/i,    defaultScope: 'admin', desc: 'Chat exegético Gemini y auditoría IA' },
    { id: 'mesa-pizarra',      label: 'Pizarra Libre (Biblias/PDF)',   shortMatch: /\bp\b.*pizarra|^pizarra/i, defaultScope: 'admin', desc: 'Pizarra interactiva Look at the Book' },
    { id: 'mesa-sermon',       label: '8. Sermón y Púlpito',           shortMatch: /\b8\b.*serm|^serm/i,     defaultScope: 'admin', desc: 'Constructor de sermón, Púlpito, Bóveda y Series' }
  ];

  const AUTOMATION_DEFS = [
    { id: 'morf_auto',     group: '1. Morfología',   mountId: 'morphologyGuidedStudioMount', kind: 'auto',   defaultScope: 'all',   label: 'Auto-colorear / Motor Offline',        desc: 'Botones de auto-coloreado gramatical y detección offline' },
    { id: 'morf_ai',       group: '1. Morfología',   mountId: 'morphologyGuidedStudioMount', kind: 'ai',     defaultScope: 'admin', label: 'Revisión / Asistencia IA',             desc: 'Botones de revisión, sugerencias o análisis IA en Morfología' },
    { id: 'markup_auto',   group: '2. Markup',       mountId: 'markupGuidedStudioMount',     kind: 'auto',   defaultScope: 'all',   label: 'Auto-marcar / Revisión Offline',       desc: 'Autocompletar 7 Lentes y verificador offline' },
    { id: 'markup_ai',     group: '2. Markup',       mountId: 'markupGuidedStudioMount',     kind: 'ai',     defaultScope: 'admin', label: 'Revisión / Asistencia IA',             desc: 'Botones de análisis o pistas IA en Markup' },
    { id: 'fraseo_auto',   group: '3. Fraseo DIALS', mountId: 'phrasingGuidedStudioMount',   kind: 'auto',   defaultScope: 'all',   label: 'Auto-frasear / Autocompletar Offline', desc: 'Segmentación automática, autocompletar y revisor offline DIALS' },
    { id: 'fraseo_ai',     group: '3. Fraseo DIALS', mountId: 'phrasingGuidedStudioMount',   kind: 'ai',     defaultScope: 'admin', label: 'Asistencia / Evaluación IA',           desc: 'Botones de evaluación o pistas con IA en Fraseo' },
    { id: 'arcing_auto',   group: '4. Arcing',       mountId: 'arcingGuidedStudioMount',     kind: 'auto',   defaultScope: 'all',   label: 'Auto-arquear / Revisión Offline',      desc: 'Detección automática de proposiciones/arcos y revisor offline' },
    { id: 'arcing_ai',     group: '4. Arcing',       mountId: 'arcingGuidedStudioMount',     kind: 'ai',     defaultScope: 'admin', label: 'Asistencia / Evaluación IA',           desc: 'Botones de análisis o evaluación con IA en Arcing' },
    { id: 'diag_auto',     group: '5. Diagramming',  mountId: 'diagrammingStudioMount',      kind: 'auto',   defaultScope: 'all',   label: 'Auto-diagramar / Sugerencias Offline', desc: 'Autocompletar diagrama y análisis sintáctico automático' },
    { id: 'diag_ai',       group: '5. Diagramming',  mountId: 'diagrammingStudioMount',      kind: 'ai',     defaultScope: 'admin', label: 'Asistencia / Evaluación IA',           desc: 'Botones de ayuda o evaluación con IA en Diagramming' },
    { id: 'comp_auto',     group: '6. Compendio',    mountId: 'compendiumStudioMount',       kind: 'auto',   defaultScope: 'all',   label: 'Auto-generar / Compilar Síntesis',     desc: 'Autocompletar compendio desde los módulos previos' },
    { id: 'comp_ai',       group: '6. Compendio',    mountId: 'compendiumStudioMount',       kind: 'ai',     defaultScope: 'admin', label: 'Enviar Compendio a IA',                desc: 'Botón para enviar el compendio al Asistente IA' },
    { id: 'comp_sermon',   group: '6. Compendio',    mountId: 'compendiumStudioMount',       kind: 'sermon', defaultScope: 'admin', label: 'Puente «Llevar a Sermón»',             desc: 'Barra puente en Compendio hacia 8. Sermón y Púlpito' },
    { id: 'rail_tutor',    group: 'Panel Lateral',   mountId: 'ebiRightRail',                kind: 'tutor',  defaultScope: 'admin', label: 'Pestaña Tutor (Revisor Offline / IA)', desc: 'Acceso al panel lateral derecho de Tutor y Pistas' },
    { id: 'config_ai_tab', group: 'Configuración',   mountId: 'configGeneral',               kind: 'cfg_ai', defaultScope: 'admin', label: 'Pestaña IA y APIs en Configuración',   desc: 'Configuración de claves API Gemini en Configuración' }
  ];

  // Patrones quirúrgicos (v23.6) para detectar botones de automatización (Completar Verbos/Sustantivos/..., Auto-colorear, Autocompletar, Revisor Offline) e IA sin tocar controles manuales
  const AUTO_BTN_RE = /(?:\bauto[\s-]*(?:color\w*|marc\w*|fras\w*|complet\w*|arqu\w*|diag\w*|gener\w*|analiz\w*|detect\w*|etiquet\w*|sangr\w*|conect\w*|divid\w*|llen\w*|suger\w*|resolv\w*|clasif\w*|pobl\w*|compil\w*|dials\b|lentes\b|todo\b)|\bcompletar(?:\s+(?:verbos|sustantivos|pronombres|determinantes|preposiciones|genitivos|adjetivos|adverbios|secundarios|todo|pasaje|lente\w*|frases?|dials|arcos?|diagrama\w*|compendio|bosquejo|relaci[oó]n\w*|categor[ií]a\w*|autom[aá]tic\w*|restantes?|faltantes?))?\b|\bpre[\s-]*(?:marcar|llenar|colorear|frasear|arquear|diagramar)\w*|\b(?:llenar|generar|compilar|marcar|colorear|detectar|analizar|sugerir|frasear|arquear|diagramar)\s+autom[aá]tic\w*|\b(?:motor|revis\w*|verific\w*|diagn[oó]st\w*|evalu\w*|suger\w*|asistent\w*|tutor)\s+(?:morfol[oó]g\w*\s+)?offline\b|\brevisor\s+(?:morfol[oó]g\w*|de\s+markup|dials|de\s+fraseo|de\s+arcing|sint[aá]ctic\w*|gramatical)\b|\b(?:autoColor|autoMark|autoPhrase|autoComplete|autoArc|autoDiagram|autoGenerate|autoFill|completeCategory|completeActive|fillCategory|runOfflineReview|checkOffline|offlineReview|offlineCheck)\w*)/i;
  const AI_BTN_RE = /(?:\b(?:con|por|v[ií]a|de|a)\s+ia\b|\bia\b.{0,24}(?:revis\w*|analiz\w*|evalu\w*|pista\w*|suger\w*|asist\w*|audit\w*|enviar|gener\w*|tutor)|\b(?:revis\w*|analiz\w*|evalu\w*|pista\w*|suger\w*|asist\w*|audit\w*|enviar|gener\w*|tutor)\s+(?:con\s+|por\s+|a\s+)?ia\b|\bgemini\b|sendCompendiumToAiAssistant|auditWithAi|evaluateWithAi|askAi|aiReview|aiHint|runAi)/i;
  const SAFE_EXCLUDE_RE = /\b(guardar|exportar|importar|descargar|pdf|png|svg|json|imprimir|limpiar|borrar|eliminar|deshacer|rehacer|cargar\s+pasaje|cargar\s+a\s+|copiar|cerrar|cancelar|ayuda|curso|lecci[oó]n|tutorial|zoom|solo\s+texto|ver\s+todos|lienzo|opciones)\b/i;

  function buildDefaultPolicy() {
    const modules = {};
    MODULE_DEFS.forEach(m => { modules[m.id] = m.defaultScope; });
    const automations = {};
    AUTOMATION_DEFS.forEach(a => { automations[a.id] = a.defaultScope; });
    return {
      schemaVersion: 'ebi-features-v1',
      modules,
      automations,
      updatedAt: null
    };
  }

  const state = {
    initialized: false,
    isServer: false,
    serverIsAdmin: null,   // boolean | null
    previewAsStandard: false,
    policy: buildDefaultPolicy(),
    dirty: false,
    saving: false,
    statusMsg: '',
    applyTimer: null,
    lastAdminSnapshot: null
  };

  function isFileProtocol() {
    try { return !global.location || global.location.protocol === 'file:'; }
    catch (e) { return true; }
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

  function normalizePolicy(raw) {
    const def = buildDefaultPolicy();
    const src = (raw && typeof raw === 'object') ? raw : {};
    const srcM = (src.modules && typeof src.modules === 'object') ? src.modules : {};
    const srcA = (src.automations && typeof src.automations === 'object') ? src.automations : {};
    Object.keys(def.modules).forEach(k => {
      const v = String(srcM[k] || '').toLowerCase().trim();
      if (v === 'all' || v === 'admin') def.modules[k] = v;
    });
    Object.keys(def.automations).forEach(k => {
      const v = String(srcA[k] || '').toLowerCase().trim();
      if (v === 'all' || v === 'admin') def.automations[k] = v;
    });
    def.updatedAt = src.updatedAt || null;
    return def;
  }

  // ============================================================================
  // DETECCIÓN DE ROL ADMINISTRADOR
  // ============================================================================
  function isRealAdmin() {
    if (isFileProtocol()) return true;
    try {
      const gate = global.EBIAuthGate;
      if (gate) {
        if (typeof gate.isAdminUnlocked === 'function') return Boolean(gate.isAdminUnlocked());
        if (typeof gate.isAdmin === 'function') return Boolean(gate.isAdmin());
        if (typeof gate.getState === 'function') {
          const gs = gate.getState();
          if (gs && typeof gs.adminUnlocked === 'boolean') return gs.adminUnlocked;
          if (gs && typeof gs.adminAuthenticated === 'boolean') return gs.adminAuthenticated;
          if (gs && typeof gs.isAdmin === 'boolean') return gs.isAdmin;
        }
      }
      const pill = document.getElementById('btnAdminSessionToggle');
      if (pill) {
        if (pill.classList.contains('ebi-admin-pill-active')) return true;
        if (pill.classList.contains('ebi-admin-pill-locked')) return false;
      }
      const banner = document.getElementById('ebiConfigAdminBanner');
      if (banner && banner.querySelector('.ebi-config-admin-banner.unlocked')) return true;
      if (banner && banner.querySelector('.ebi-config-admin-banner.locked')) return false;
    } catch (e) {}
    return Boolean(state.serverIsAdmin);
  }

  function isEffectiveAdmin() {
    if (state.previewAsStandard) return false;
    return isRealAdmin();
  }

  function canAccessModule(tabId) {
    if (!tabId) return true;
    const scope = (state.policy.modules && state.policy.modules[tabId]) || 'all';
    if (scope === 'all') return true;
    return isEffectiveAdmin();
  }

  function canUseAutomation(featureId) {
    if (!featureId) return true;
    if (featureId === 'comp_ai' && !canAccessModule('mesa-ai')) return false;
    if (featureId === 'comp_sermon' && !canAccessModule('mesa-sermon')) return false;
    const scope = (state.policy.automations && state.policy.automations[featureId]) || 'all';
    if (scope === 'all') return true;
    return isEffectiveAdmin();
  }

  function getFirstAllowedModule() {
    const found = MODULE_DEFS.find(m => canAccessModule(m.id));
    return found ? found.id : 'mesa-morfologia';
  }

  // ============================================================================
  // COMUNICACIÓN CON SERVIDOR COOLIFY (/api/config/features)
  // ============================================================================
  async function loadPolicyFromServer() {
    if (isFileProtocol()) {
      state.isServer = false;
      applyPolicy();
      renderConfigCard();
      return;
    }
    try {
      const res = await fetch('/api/config/features', { credentials: 'same-origin' });
      if (!res.ok) {
        applyPolicy();
        renderConfigCard();
        return;
      }
      const data = await res.json();
      if (data && data.ok && data.policy) {
        state.isServer = true;
        state.serverIsAdmin = Boolean(data.isAdmin);
        state.policy = normalizePolicy(data.policy);
        state.dirty = false;
        applyPolicy();
        renderConfigCard();
      }
    } catch (e) {
      applyPolicy();
      renderConfigCard();
    }
  }

  async function savePolicyToServer() {
    if (state.saving) return;
    if (!isRealAdmin()) {
      toast('🔒 Solo el Administrador puede guardar los permisos.');
      return;
    }
    if (isFileProtocol() || !state.isServer) {
      state.dirty = false;
      applyPolicy();
      renderConfigCard();
      toast('💾 Permisos aplicados en sesión local (usa «⬇️ Exportar .json» para guardar respaldo).');
      return;
    }
    state.saving = true;
    renderConfigCard();
    try {
      const res = await fetch('/api/config/features', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ policy: state.policy })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data && data.ok) {
        state.policy = normalizePolicy(data.policy);
        state.dirty = false;
        state.statusMsg = 'Guardado en Coolify (.features.json)';
        applyPolicy();
        toast('✅ Permisos de módulos y funciones guardados en el servidor.');
      } else {
        toast('❌ ' + ((data && data.error) || 'No se pudieron guardar los permisos.'));
      }
    } catch (e) {
      toast('❌ Error de red guardando permisos: ' + e.message);
    } finally {
      state.saving = false;
      renderConfigCard();
    }
  }

  async function resetPolicyOnServer() {
    if (!isRealAdmin()) return;
    state.policy = buildDefaultPolicy();
    state.dirty = true;
    applyPolicy();
    renderConfigCard();
    if (state.isServer && !isFileProtocol()) {
      await savePolicyToServer();
    } else {
      state.dirty = false;
      renderConfigCard();
      toast('↺ Permisos restablecidos a valores predeterminados.');
    }
  }

  function exportPolicyJson() {
    const payload = JSON.stringify(state.policy, null, 2);
    const blob = new Blob([payload], { type: 'application/json; charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ebi_permisos_roles_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { try { document.body.removeChild(a); URL.revokeObjectURL(url); } catch (e) {} }, 250);
    toast('⬇️ Archivo de permisos exportado (.json).');
  }

  function importPolicyJson() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.style.display = 'none';
    input.onchange = () => {
      const f = input.files && input.files[0];
      try { document.body.removeChild(input); } catch (e) {}
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || '{}'));
          state.policy = normalizePolicy(parsed.policy || parsed);
          state.dirty = true;
          applyPolicy();
          renderConfigCard();
          toast('📂 Permisos cargados. Pulsa «💾 Guardar Permisos» para fijarlos en el servidor.');
        } catch (err) {
          toast('❌ Archivo JSON de permisos inválido.');
        }
      };
      reader.readAsText(f, 'utf-8');
    };
    document.body.appendChild(input);
    input.click();
  }

  // ============================================================================
  // APLICACIÓN VISUAL Y FUNCIONAL DE LA POLÍTICA EN TODA LA APP
  // ============================================================================
  function setHidden(el, shouldHide) {
    if (!el || !el.classList) return;
    el.classList.toggle(HIDDEN_CLASS, Boolean(shouldHide));
  }

  function detectModuleIdFromDockTile(tile) {
    const direct = tile.dataset.tab || tile.dataset.mod || tile.getAttribute('data-tab-id') || '';
    if (direct && state.policy.modules[direct] !== undefined) return direct;
    if (tile.dataset.esmDock === '1') return 'mesa-sermon';
    const txt = (tile.textContent || '').replace(/\s+/g, ' ').trim();
    const titleAttr = (tile.getAttribute('title') || '') + ' ' + Array.from(tile.querySelectorAll('button')).map(b => b.getAttribute('title') || '').join(' ');
    const combined = `${txt} ${titleAttr}`;
    for (let i = 0; i < MODULE_DEFS.length; i++) {
      const m = MODULE_DEFS[i];
      if (combined.includes(m.id) || m.shortMatch.test(txt)) return m.id;
    }
    return '';
  }

  function applyModulesVisibility() {
    // 1. Center Dock tiles
    const dock = document.getElementById('ebiCenterDock');
    if (dock) {
      dock.querySelectorAll('.ebi-dock-tile').forEach(tile => {
        const modId = detectModuleIdFromDockTile(tile);
        if (modId) setHidden(tile, !canAccessModule(modId));
      });
    }

    // 2. Pestañas horizontales, Sidebar, Accesos Directos, Header shortcuts
    MODULE_DEFS.forEach(m => {
      const blocked = !canAccessModule(m.id);

      document.querySelectorAll(`.mesa-tab-btn[onclick*="${m.id}"]`).forEach(el => setHidden(el, blocked));
      document.querySelectorAll(`.sidebar-sub-btn[data-subtab="${m.id}"]`).forEach(el => setHidden(el, blocked));
      document.querySelectorAll(`.quick-jump-item[onclick*="${m.id}"]`).forEach(el => setHidden(el, blocked));
      document.querySelectorAll(`.header .shortcut-btn[onclick*="${m.id}"]`).forEach(el => setHidden(el, blocked));

      // Opciones en selectores "Enviar a..."
      document.querySelectorAll(`select option[value="${m.id}"]`).forEach(opt => {
        opt.hidden = blocked;
        opt.disabled = blocked;
      });
    });

    // 3. Botones de envío desde Pizarra a talleres
    const pizarraMap = {
      pzBtnBoardToMarkup:   'mesa-markup',
      pzBtnBoardToPhrasing: 'mesa-herramientas',
      pzBtnBoardToArcing:   'mesa-arcing',
      pzBtnBoardToDiagram:  'mesa-diagramming',
      pzBtnBoardToAI:       'mesa-ai'
    };
    Object.keys(pizarraMap).forEach(btnId => {
      const el = document.getElementById(btnId);
      if (el) setHidden(el, !canAccessModule(pizarraMap[btnId]));
    });

    // 4. Botón "✨ Auditar con IA" dentro de Sermón
    document.querySelectorAll('[data-action="audit-sermon-ai"]').forEach(el => {
      setHidden(el, !canAccessModule('mesa-ai'));
    });

    // 5. Si un módulo restringido está actualmente visible en los paneles de la Mesa, evacuarlo al primer módulo permitido
    const fallbackId = getFirstAllowedModule();
    ['ebiPaneBodyLeft', 'ebiPaneBodyRight'].forEach((bodyId, idx) => {
      const body = document.getElementById(bodyId);
      if (!body) return;
      const visiblePanel = Array.from(body.children).find(ch => ch.classList && ch.classList.contains('mesa-tab-content') && ch.id);
      if (visiblePanel && !canAccessModule(visiblePanel.id)) {
        const slot = idx === 1 ? 'right' : 'left';
        if (visiblePanel.id === 'mesa-sermon' && global.SermonStudio && typeof global.SermonStudio.park === 'function') {
          global.SermonStudio.park();
        }
        if (global.EBIBiblearcDesk && typeof global.EBIBiblearcDesk.openModule === 'function') {
          try { global.EBIBiblearcDesk.openModule(fallbackId, slot); } catch (e) {}
        }
      }
    });
  }

  function applyAutoAiRulesToContainer(container, allowAuto, allowAi) {
    if (!container) return;
    container.querySelectorAll('button, a.st-btn, [role="button"]').forEach(btn => {
      if (btn.closest('.esm-comp-bridge')) return;
      const visibleText = String(btn.textContent || '').replace(/\s+/g, ' ').trim();
      const label = `${visibleText} ${btn.getAttribute('title') || ''} ${btn.getAttribute('aria-label') || ''} ${btn.getAttribute('onclick') || ''} ${btn.dataset.action || ''} ${btn.id || ''}`.replace(/\s+/g, ' ').trim();
      if (!label) return;

      const isAiBtn = AI_BTN_RE.test(label);
      const isAutoBtn = !isAiBtn && AUTO_BTN_RE.test(label) && !SAFE_EXCLUDE_RE.test(visibleText);

      if (isAiBtn) {
        setHidden(btn, !allowAi);
      } else if (isAutoBtn) {
        setHidden(btn, !allowAuto);
      } else if (btn.classList.contains(HIDDEN_CLASS) && !btn.dataset.eacManual) {
        btn.classList.remove(HIDDEN_CLASS);
      }
    });
  }

  function detectPortaledMountIdFromRefPanel(refPanel) {
    if (!refPanel) return '';
    const badge = refPanel.querySelector('.ebi-portal-mod-badge');
    const txt = badge ? String(badge.textContent || '').trim() : '';
    if (!txt) return '';
    if (/morf/i.test(txt)) return 'morphologyGuidedStudioMount';
    if (/mark/i.test(txt)) return 'markupGuidedStudioMount';
    if (/fraseo|dials/i.test(txt)) return 'phrasingGuidedStudioMount';
    if (/arc/i.test(txt)) return 'arcingGuidedStudioMount';
    if (/diag/i.test(txt)) return 'diagrammingStudioMount';
    if (/comp/i.test(txt)) return 'compendiumStudioMount';
    return '';
  }

  function isTutorPanelCurrentlyOpen() {
    const rail = document.getElementById('ebiRightRail');
    if (rail && rail.querySelector('.rail-tutor.active')) return true;
    const refPanel = document.getElementById('ebiRefPanel');
    if (!refPanel || global.getComputedStyle(refPanel).display === 'none') return false;
    const ctxTitle = refPanel.querySelector('.ebi-ref-ctx-title');
    if (ctxTitle && /^\s*tutor\s*$/i.test(String(ctxTitle.textContent || ''))) return true;
    return false;
  }

  function applyAutomationsVisibility() {
    // 1. Botones dentro de los 6 talleres de estudio
    const mountRules = {};
    AUTOMATION_DEFS.forEach(def => {
      if (def.kind === 'auto' || def.kind === 'ai') {
        if (!mountRules[def.mountId]) mountRules[def.mountId] = {};
        mountRules[def.mountId][def.kind] = def.id;
      }
    });

    Object.keys(mountRules).forEach(mountId => {
      const mount = document.getElementById(mountId);
      if (!mount) return;
      const autoKey = mountRules[mountId].auto;
      const aiKey = mountRules[mountId].ai;
      const allowAuto = autoKey ? canUseAutomation(autoKey) : true;
      const allowAi = aiKey ? canUseAutomation(aiKey) : true;
      applyAutoAiRulesToContainer(mount, allowAuto, allowAi);
    });

    // 2. Barra puente Compendio -> Sermón
    const allowCompSermon = canUseAutomation('comp_sermon');
    document.querySelectorAll('.esm-comp-bridge').forEach(el => setHidden(el, !allowCompSermon));

    // 3. Pestaña Tutor en barra lateral derecha + cierre real de #ebiRefPanel si Tutor quedó abierto
    const allowTutor = canUseAutomation('rail_tutor');
    const rail = document.getElementById('ebiRightRail');
    if (rail) {
      rail.querySelectorAll('.rail-tutor, button[onclick*="tutor" i]').forEach(el => setHidden(el, !allowTutor));
    }
    if (!allowTutor && isTutorPanelCurrentlyOpen()) {
      if (global.EBISideRailPro && typeof global.EBISideRailPro.closePanel === 'function') {
        try { global.EBISideRailPro.closePanel(); } catch (e) {}
      } else {
        const refPanel = document.getElementById('ebiRefPanel');
        const refSplit = document.getElementById('ebiRefSplitter');
        if (refPanel) refPanel.style.display = 'none';
        if (refSplit) refSplit.style.display = 'none';
      }
    } else {
      // Si #ebiRefPanel tiene portaleado un taller (Inspector o Tutor permitido), aplicar reglas auto/IA a sus botones también
      const refPanel = document.getElementById('ebiRefPanel');
      const portaledMountId = detectPortaledMountIdFromRefPanel(refPanel);
      if (refPanel && portaledMountId && mountRules[portaledMountId]) {
        const autoKey = mountRules[portaledMountId].auto;
        const aiKey = mountRules[portaledMountId].ai;
        applyAutoAiRulesToContainer(
          refPanel,
          autoKey ? canUseAutomation(autoKey) : true,
          aiKey ? canUseAutomation(aiKey) : true
        );
      }
    }

    // 4. Pestaña IA y APIs dentro de Configuración
    const allowCfgAi = canUseAutomation('config_ai_tab');
    document.querySelectorAll('.configGeneral-btn[onclick*="config-ai"], .sidebar-sub-btn[data-subtab="config-ai"]').forEach(el => {
      setHidden(el, !allowCfgAi);
    });
    const cfgAiPane = document.getElementById('config-ai');
    if (cfgAiPane && !allowCfgAi && cfgAiPane.classList.contains('active')) {
      if (typeof global.openSubTab === 'function') {
        try { global.openSubTab(null, 'config-ui', 'config'); } catch (e) {}
      }
    }
  }

  function applyPolicy() {
    installRouteGuards();
    applyModulesVisibility();
    applyAutomationsVisibility();
  }

  function scheduleApply() {
    clearTimeout(state.applyTimer);
    state.applyTimer = setTimeout(applyPolicy, 45);
  }

  // ============================================================================
  // GUARDIAS EN APERTURA DE MÓDULOS Y ATAJOS
  // ============================================================================
  function installRouteGuards() {
    if (global.EBIBiblearcDesk && typeof global.EBIBiblearcDesk.openModule === 'function' && !global.EBIBiblearcDesk._eacGuarded) {
      const origOpen = global.EBIBiblearcDesk.openModule.bind(global.EBIBiblearcDesk);
      global.EBIBiblearcDesk.openModule = function (tabId, slot) {
        if (tabId && !canAccessModule(tabId)) {
          toast('🔒 Este módulo está reservado al Administrador.');
          return origOpen(getFirstAllowedModule(), slot);
        }
        const res = origOpen(tabId, slot);
        scheduleApply();
        return res;
      };
      global.EBIBiblearcDesk._eacGuarded = true;
    }

    if (typeof global.openSubTab === 'function' && !global.openSubTab._eacGuarded) {
      const origSub = global.openSubTab;
      const wrappedSub = function (evt, tabName, groupPrefix) {
        if (groupPrefix === 'mesa-tab' && tabName && !canAccessModule(tabName)) {
          toast('🔒 Este módulo está reservado al Administrador.');
          return origSub.call(this, evt, getFirstAllowedModule(), groupPrefix);
        }
        if (groupPrefix === 'config' && tabName === 'config-ai' && !canUseAutomation('config_ai_tab')) {
          toast('🔒 La configuración de IA está reservada al Administrador.');
          return origSub.call(this, evt, 'config-ui', groupPrefix);
        }
        const res = origSub.apply(this, arguments);
        scheduleApply();
        return res;
      };
      wrappedSub._eacGuarded = true;
      global.openSubTab = wrappedSub;
    }

    if (typeof global.goToShortcut === 'function' && !global.goToShortcut._eacGuarded) {
      const origShortcut = global.goToShortcut;
      const wrappedShortcut = function (sectionId, subTabId) {
        if (sectionId === 'mesaInteractiva' && subTabId && !canAccessModule(subTabId)) {
          toast('🔒 Este módulo está reservado al Administrador.');
          return origShortcut.call(this, sectionId, getFirstAllowedModule());
        }
        if (sectionId === 'configGeneral' && subTabId === 'config-ai' && !canUseAutomation('config_ai_tab')) {
          toast('🔒 La configuración de IA está reservada al Administrador.');
          return origShortcut.call(this, sectionId, 'config-ui');
        }
        const res = origShortcut.apply(this, arguments);
        scheduleApply();
        return res;
      };
      wrappedShortcut._eacGuarded = true;
      global.goToShortcut = wrappedShortcut;
    }

    if (global.EBISideRailPro && !global.EBISideRailPro._eacGuarded) {
      if (typeof global.EBISideRailPro.openTab === 'function') {
        const origRailOpen = global.EBISideRailPro.openTab.bind(global.EBISideRailPro);
        global.EBISideRailPro.openTab = function (tabId) {
          if (tabId === 'tutor' && !canUseAutomation('rail_tutor')) {
            toast('🔒 El panel Tutor está reservado al Administrador.');
            return;
          }
          const r = origRailOpen(tabId);
          scheduleApply();
          return r;
        };
      }
      if (typeof global.EBISideRailPro.toggleTab === 'function') {
        const origRailToggle = global.EBISideRailPro.toggleTab.bind(global.EBISideRailPro);
        global.EBISideRailPro.toggleTab = function (tabId) {
          if (tabId === 'tutor' && !canUseAutomation('rail_tutor')) {
            toast('🔒 El panel Tutor está reservado al Administrador.');
            return;
          }
          const r = origRailToggle(tabId);
          scheduleApply();
          return r;
        };
      }
      global.EBISideRailPro._eacGuarded = true;
    }

    // Interceptar Alt+T en fase captura cuando Tutor está restringido
    if (!global._eacAltTGuarded) {
      global._eacAltTGuarded = true;
      global.addEventListener('keydown', (ev) => {
        if (ev.altKey && !ev.ctrlKey && !ev.metaKey && String(ev.key || '').toLowerCase() === 't') {
          if (!canUseAutomation('rail_tutor')) {
            ev.preventDefault();
            ev.stopImmediatePropagation();
            toast('🔒 El panel Tutor está reservado al Administrador.');
          }
        }
      }, true);
    }
  }

  // ============================================================================
  // PANEL DE ADMINISTRACIÓN EN CONFIGURACIÓN -> ACCESO Y CONTRASEÑA
  // ============================================================================
  function renderConfigCard() {
    const mount = document.getElementById('configSecurityMount');
    if (!mount) return;

    let card = document.getElementById(CARD_ID);
    if (!card) {
      card = document.createElement('div');
      card.id = CARD_ID;
      card.className = 'eac-card';
      mount.appendChild(card);
      bindCardEvents(card);
    } else if (card.parentElement !== mount) {
      mount.appendChild(card);
    }

    const admin = isRealAdmin();
    if (!admin) {
      card.innerHTML = `
        <div class="eac-head">
          <div>
            <h3 class="eac-title">🛡️ Visibilidad de Módulos y Funciones por Rol</h3>
            <p class="eac-desc">Controla qué talleres y botones de automatización (auto-colorear, autocompletar, revisor offline e IA) están disponibles para todos o solo para el Administrador.</p>
          </div>
          <span class="eac-pill-status">🔒 Solo Administrador</span>
        </div>
        <div class="eac-locked-box">
          Desbloquea el <strong>Modo Administrador</strong> en la parte superior para configurar qué módulos (IA, Pizarra, Sermón, etc.) y qué funciones automáticas pueden ver los usuarios estándar.
        </div>
      `;
      return;
    }

    const statusBadge = state.dirty
      ? '<span class="eac-pill-status dirty">● Cambios sin guardar</span>'
      : `<span class="eac-pill-status ok">${state.isServer ? '☁️ Sincronizado en Coolify' : '💾 Modo Local'}</span>`;

    const modulesHtml = MODULE_DEFS.map(m => {
      const sc = state.policy.modules[m.id] || 'all';
      return `
        <div class="eac-item ${sc === 'admin' ? 'is-admin-only' : 'is-all'}">
          <div class="eac-item-info">
            <span class="eac-item-name">${esc(m.label)}</span>
            <span class="eac-item-sub">${esc(m.desc)}</span>
          </div>
          <div class="eac-seg" role="group" aria-label="Visibilidad de ${esc(m.label)}">
            <button type="button" class="eac-seg-btn ${sc === 'all' ? 'active-all' : ''}" data-eac-mod="${esc(m.id)}" data-scope="all">Todos</button>
            <button type="button" class="eac-seg-btn ${sc === 'admin' ? 'active-admin' : ''}" data-eac-mod="${esc(m.id)}" data-scope="admin">Solo Admin</button>
          </div>
        </div>
      `;
    }).join('');

    const autosHtml = AUTOMATION_DEFS.map(a => {
      const sc = state.policy.automations[a.id] || 'all';
      return `
        <div class="eac-item ${sc === 'admin' ? 'is-admin-only' : 'is-all'}">
          <div class="eac-item-info">
            <span class="eac-item-name">${esc(a.group)} · ${esc(a.label)}</span>
            <span class="eac-item-sub">${esc(a.desc)}</span>
          </div>
          <div class="eac-seg" role="group" aria-label="Visibilidad de ${esc(a.label)}">
            <button type="button" class="eac-seg-btn ${sc === 'all' ? 'active-all' : ''}" data-eac-auto="${esc(a.id)}" data-scope="all">Todos</button>
            <button type="button" class="eac-seg-btn ${sc === 'admin' ? 'active-admin' : ''}" data-eac-auto="${esc(a.id)}" data-scope="admin">Solo Admin</button>
          </div>
        </div>
      `;
    }).join('');

    card.innerHTML = `
      <div class="eac-head">
        <div>
          <h3 class="eac-title">🛡️ Visibilidad de Módulos y Funciones por Rol (Todos vs. Solo Administrador)</h3>
          <p class="eac-desc">Elige qué talleres y qué herramientas de auto-colorear, autocompletar, revisión offline e IA aparecen a todos los usuarios y cuáles quedan exclusivas para ti como Administrador.</p>
        </div>
        ${statusBadge}
      </div>

      <div class="eac-toolbar">
        <div class="eac-btn-group">
          <span style="font-size:0.74rem;font-weight:800;color:var(--eac-muted);text-transform:uppercase;">Perfiles rápidos:</span>
          <button type="button" class="eac-btn" data-eac-preset="students" title="Oculta IA, Pizarra, Sermón, Tutor y TODAS las funciones automáticas/offline/IA a los usuarios estándar">🎓 Estudio Puro (Estudiantes)</button>
          <button type="button" class="eac-btn" data-eac-preset="default" title="Oculta IA, Pizarra, Sermón, Tutor y funciones IA; mantiene herramientas offline">⚖️ Predeterminado</button>
          <button type="button" class="eac-btn" data-eac-preset="open" title="Hace visibles todos los módulos y funciones para todos">🔓 Todo Visible</button>
        </div>
        <div class="eac-btn-group">
          <button type="button" class="eac-btn ${state.previewAsStandard ? 'primary' : ''}" data-eac-action="toggle-preview" title="Simula temporalmente la pantalla tal como la ve un usuario que NO es Administrador">
            ${state.previewAsStandard ? '👁️ Viendo como Usuario (clic para volver)' : '👁️ Probar vista Usuario'}
          </button>
          <button type="button" class="eac-btn primary" data-eac-action="save" ${state.saving ? 'disabled' : ''}>${state.saving ? 'Guardando…' : '💾 Guardar Permisos'}</button>
          <button type="button" class="eac-btn" data-eac-action="export" title="Exportar permisos a JSON">⬇️ .json</button>
          <button type="button" class="eac-btn" data-eac-action="import" title="Importar permisos desde JSON">📁 Importar</button>
          <button type="button" class="eac-btn" data-eac-action="reset" title="Restablecer valores por defecto">↺</button>
        </div>
      </div>

      <div>
        <h4 class="eac-section-title">1. Módulos de la Mesa de Trabajo (${MODULE_DEFS.length})</h4>
        <div class="eac-grid">${modulesHtml}</div>
      </div>

      <div>
        <h4 class="eac-section-title">2. Funciones de Autocompletar, Auto-colorear, Revisión Offline e IA por Módulo (${AUTOMATION_DEFS.length})</h4>
        <div class="eac-grid">${autosHtml}</div>
      </div>
    `;
  }

  function applyPreset(presetId) {
    if (presetId === 'students') {
      MODULE_DEFS.forEach(m => {
        state.policy.modules[m.id] = ['mesa-ai', 'mesa-pizarra', 'mesa-sermon'].includes(m.id) ? 'admin' : 'all';
      });
      AUTOMATION_DEFS.forEach(a => {
        state.policy.automations[a.id] = 'admin';
      });
    } else if (presetId === 'open') {
      MODULE_DEFS.forEach(m => { state.policy.modules[m.id] = 'all'; });
      AUTOMATION_DEFS.forEach(a => { state.policy.automations[a.id] = 'all'; });
    } else {
      state.policy = buildDefaultPolicy();
    }
    state.dirty = true;
    applyPolicy();
    renderConfigCard();
    toast('✨ Perfil aplicado. Pulsa «💾 Guardar Permisos» para guardarlo en el servidor.');
  }

  function bindCardEvents(card) {
    card.addEventListener('click', async (ev) => {
      const btn = ev.target.closest('button');
      if (!btn) return;

      if (btn.dataset.eacMod) {
        state.policy.modules[btn.dataset.eacMod] = btn.dataset.scope === 'admin' ? 'admin' : 'all';
        state.dirty = true;
        applyPolicy();
        renderConfigCard();
        return;
      }
      if (btn.dataset.eacAuto) {
        state.policy.automations[btn.dataset.eacAuto] = btn.dataset.scope === 'admin' ? 'admin' : 'all';
        state.dirty = true;
        applyPolicy();
        renderConfigCard();
        return;
      }
      if (btn.dataset.eacPreset) {
        applyPreset(btn.dataset.eacPreset);
        return;
      }

      const act = btn.dataset.eacAction;
      if (act === 'save') { await savePolicyToServer(); return; }
      if (act === 'export') { exportPolicyJson(); return; }
      if (act === 'import') { importPolicyJson(); return; }
      if (act === 'reset') {
        if (global.confirm('¿Restablecer todos los permisos a los valores predeterminados?')) {
          await resetPolicyOnServer();
        }
        return;
      }
      if (act === 'toggle-preview') {
        state.previewAsStandard = !state.previewAsStandard;
        applyPolicy();
        renderConfigCard();
        toast(state.previewAsStandard
          ? '👁️ Simulando vista de Usuario Estándar (vuelve a pulsar el botón para ver como Admin).'
          : '🔓 Vista de Administrador restaurada.');
      }
    });
  }

  // ============================================================================
  // OBSERVADORES DE DOM Y CAMBIOS DE SESIÓN ADMIN
  // ============================================================================
  function installObservers() {
    if (typeof MutationObserver === 'undefined') return;

    // 1. Vigilar montajes de los 6 talleres + Dock + Rail para aplicar reglas en botones dinámicos
    const targets = [
      'ebiCenterDock',
      'ebiRightRail',
      'ebiRefPanel',
      'ebiDeskStage',
      'morphologyGuidedStudioMount',
      'markupGuidedStudioMount',
      'phrasingGuidedStudioMount',
      'arcingGuidedStudioMount',
      'diagrammingStudioMount',
      'compendiumStudioMount'
    ];
    targets.forEach(id => {
      const el = document.getElementById(id);
      if (!el || el.dataset.eacObs === '1') return;
      el.dataset.eacObs = '1';
      const obs = new MutationObserver(() => scheduleApply());
      obs.observe(el, { childList: true, subtree: true });
    });

    // 2. Vigilar #configSecurityMount para mantener nuestra tarjeta siempre montada
    const secMount = document.getElementById('configSecurityMount');
    if (secMount && secMount.dataset.eacObs !== '1') {
      secMount.dataset.eacObs = '1';
      const obsSec = new MutationObserver(() => {
        if (!document.getElementById(CARD_ID)) {
          renderConfigCard();
        }
      });
      obsSec.observe(secMount, { childList: true });
    }

    // 3. Vigilar cambios en el pill de Administrador para reaccionar al instante al login/logout Admin
    const adminPill = document.getElementById('btnAdminSessionToggle');
    if (adminPill && adminPill.dataset.eacObs !== '1') {
      adminPill.dataset.eacObs = '1';
      const obsPill = new MutationObserver(() => {
        const cur = isRealAdmin();
        if (cur !== state.lastAdminSnapshot) {
          state.lastAdminSnapshot = cur;
          state.previewAsStandard = false;
          loadPolicyFromServer();
        }
      });
      obsPill.observe(adminPill, { attributes: true, attributeFilter: ['class', 'style'] });
    }

    // 4. Comprobación ligera periódica por si el cambio de Admin ocurrió vía modal sin mutar el pill
    setInterval(() => {
      const cur = isRealAdmin();
      if (cur !== state.lastAdminSnapshot) {
        state.lastAdminSnapshot = cur;
        state.previewAsStandard = false;
        loadPolicyFromServer();
      }
    }, 2500);
  }

  function init() {
    if (state.initialized) return;
    state.initialized = true;
    state.lastAdminSnapshot = isRealAdmin();
    installRouteGuards();
    applyPolicy();
    renderConfigCard();
    installObservers();
    loadPolicyFromServer();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => setTimeout(init, 110));
    } else {
      setTimeout(init, 110);
    }
  }

  // ============================================================================
  // API PÚBLICA
  // ============================================================================
  global.EBIAccessControl = Object.freeze({
    VERSION,
    MODULE_DEFS: MODULE_DEFS.slice(),
    AUTOMATION_DEFS: AUTOMATION_DEFS.slice(),
    isRealAdmin,
    isEffectiveAdmin,
    canAccessModule,
    canUseAutomation,
    getFirstAllowedModule,
    applyPolicy,
    reload: loadPolicyFromServer,
    savePolicy: savePolicyToServer,
    renderConfigCard,
    getPolicy: () => JSON.parse(JSON.stringify(state.policy))
  });
})(typeof window !== 'undefined' ? window : globalThis);
