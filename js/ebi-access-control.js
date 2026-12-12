/* ============================================================================
   EBI EXÉGESIS — CONTROL DE PERMISOS INDEPENDIENTES POR ROL (v23.7)
   ----------------------------------------------------------------------------
   Permite al Administrador decidir desde Configuración -> Acceso y Contraseña
   qué módulos de la Mesa de Trabajo y qué funciones específicas (separadas de
   forma 100 % independiente) ven TODOS los usuarios y cuáles aparecen SOLO AL
   ADMINISTRADOR:
     • Revisor Offline (ver cómo voy / aciertos y faltantes)
     • Completar categoría / elemento activo (Completar Verbos, Sustantivos,
       Adverbios, Frases, Arcos, etc.)
     • Auto-resolver masivo / Pre-marcar (Auto-colorear Todo, Pre-marcar Lente,
       Completar Mandato, Auto-frasear, Auto-arquear, Auto-diagramar)
     • Asistencia / Evaluación IA y Panel Tutor (filtrando internamente Offline
       e IA cuando Tutor está abierto)
   - Persistencia en servidor Coolify: GET/PUT /api/config/features (.features.json)
   - Respaldo/portabilidad: Exportar / Importar .json (0 escrituras en localStorage)
   Exposición global: window.EBIAccessControl
   ============================================================================ */
(function (global) {
  'use strict';

  const VERSION = '23.8';
  const HIDDEN_CLASS = 'eac-hidden-by-policy';
  const CARD_ID = 'ebiAccessControlCard';

  const MODULE_DEFS = [
    { id: 'mesa-morfologia',   label: '1. Morfología (9 Colores)',     shortMatch: /\b1\b.*morf|^morf/i,     defaultScope: 'all',   desc: 'Análisis morfológico y 9 colores gramaticales' },
    { id: 'mesa-markup',       label: '2. Estudio Markup (7 Lentes)',  shortMatch: /\b2\b.*mark|^mark/i,     defaultScope: 'all',   desc: 'Observación con los 7 Lentes de Biblearc' },
    { id: 'mesa-herramientas', label: '3. Fraseo DIALS',               shortMatch: /\b3\b.*dial|fraseo/i,    defaultScope: 'all',   desc: 'Fraseo estructural, 9 frases y 27 relaciones' },
    { id: 'mesa-arcing',       label: '4. Arqueo / Arcing',            shortMatch: /\b4\b.*arc|^arcing/i,    defaultScope: 'all',   desc: 'Arcos curvos lógicos y 18 relaciones' },
    { id: 'mesa-diagramming',  label: '5. Diagramming (Gramática)',    shortMatch: /\b5\b.*diag|^diag/i,     defaultScope: 'all',   desc: 'Diagramación sintáctica Reed-Kellogg' },
    { id: 'mesa-compendio',    label: '6. Compendio y Bosquejo',       shortMatch: /\b6\b.*comp|^comp/i,     defaultScope: 'all',   desc: 'Síntesis maestro, My Bible, Savor y PDF' },
    { id: 'mesa-sermon',       label: '7. Sermón y Púlpito',           shortMatch: /serm[oó]n/i,             defaultScope: 'admin', desc: 'Constructor de sermón, Púlpito, Bóveda y Series' },
    { id: 'mesa-pizarra',      label: 'Pizarra Libre (Biblias/PDF)',   shortMatch: /pizarra/i,               defaultScope: 'admin', desc: 'Pizarra interactiva Look at the Book' },
    { id: 'mesa-ai',           label: 'Asistente Exegético IA',        shortMatch: /\bia\b/i,                defaultScope: 'admin', desc: 'Chat exegético Gemini y auditoría IA' }
  ];

  const AUTOMATION_DEFS = [
    // 1. Morfología
    { id: 'morf_offline',    group: '1. Morfología (9 Colores)',     mountId: 'morphologyGuidedStudioMount', kind: 'offline',  tag: 'Revisor',     defaultScope: 'all',   label: 'Revisor Morfológico Offline',          desc: 'Comprueba cómo vas (aciertos, errores y faltantes) sin marcar por ti' },
    { id: 'morf_complete',   group: '1. Morfología (9 Colores)',     mountId: 'morphologyGuidedStudioMount', kind: 'complete', tag: 'Parcial',     defaultScope: 'admin', label: 'Completar categoría activa',           desc: 'Botón dinámico «Completar Verbos / Sustantivos / Adverbios / Preposiciones…»' },
    { id: 'morf_auto_all',   group: '1. Morfología (9 Colores)',     mountId: 'morphologyGuidedStudioMount', kind: 'auto_all', tag: 'Masivo',      defaultScope: 'admin', label: 'Auto-colorear Todo',                   desc: 'Resolución masiva de todas las categorías del pasaje en un clic' },
    { id: 'morf_ai',         group: '1. Morfología (9 Colores)',     mountId: 'morphologyGuidedStudioMount', kind: 'ai',       tag: 'IA',          defaultScope: 'admin', label: 'Pistas y Evaluación IA',               desc: 'Botones de revisión, sugerencias o evaluación Gemini en Morfología' },

    // 2. Estudio Markup (7 Lentes)
    { id: 'markup_offline',  group: '2. Estudio Markup (7 Lentes)',  mountId: 'markupGuidedStudioMount',     kind: 'offline',  tag: 'Revisor',     defaultScope: 'all',   label: 'Revisor / Diagnóstico Offline',        desc: 'Verifica avances y faltantes en los 7 Lentes sin pre-marcar' },
    { id: 'markup_complete', group: '2. Estudio Markup (7 Lentes)',  mountId: 'markupGuidedStudioMount',     kind: 'complete', tag: 'Parcial',     defaultScope: 'admin', label: 'Completar lente / categoría activa',   desc: 'Completa marcas del lente activo (Atención, Tópicos, Transiciones…)' },
    { id: 'markup_premark',  group: '2. Estudio Markup (7 Lentes)',  mountId: 'markupGuidedStudioMount',     kind: 'premark',  tag: 'Pre-marcar',  defaultScope: 'admin', label: 'Pre-marcar Lente / Auto-marcar',       desc: 'Botones «Pre-marcar Lente», «Auto-marcar 7 Lentes» y «Auto-marcar Todo»' },
    { id: 'markup_mandato',  group: '2. Estudio Markup (7 Lentes)',  mountId: 'markupGuidedStudioMount',     kind: 'mandato',  tag: 'Mandatos+',   defaultScope: 'admin', label: 'Completar Mandato / Mandatos+',        desc: 'Detección automática de Mandatos, Anclas, Propósitos, Medios y Maneras' },
    { id: 'markup_ai',       group: '2. Estudio Markup (7 Lentes)',  mountId: 'markupGuidedStudioMount',     kind: 'ai',       tag: 'IA',          defaultScope: 'admin', label: 'Pistas y Evaluación IA',               desc: 'Botones de análisis o evaluación con IA en Markup' },

    // 3. Fraseo DIALS
    { id: 'fraseo_offline',  group: '3. Fraseo DIALS',               mountId: 'phrasingGuidedStudioMount',   kind: 'offline',  tag: 'Revisor',     defaultScope: 'all',   label: 'Revisor Offline DIALS',                desc: 'Revisa cómo vas en división, sangría, flechas y etiquetas sin autocompletar' },
    { id: 'fraseo_complete', group: '3. Fraseo DIALS',               mountId: 'phrasingGuidedStudioMount',   kind: 'complete', tag: 'Parcial',     defaultScope: 'admin', label: 'Completar paso / elemento parcial',    desc: 'Botones «Completar Frases / Sangrías / Flechas / Etiquetas / Genitivos»' },
    { id: 'fraseo_auto_all', group: '3. Fraseo DIALS',               mountId: 'phrasingGuidedStudioMount',   kind: 'auto_all', tag: 'Masivo',      defaultScope: 'admin', label: 'Auto-frasear / Autocompletar DIALS',   desc: 'Segmentación, sangrado y etiquetado automático completo del pasaje' },
    { id: 'fraseo_ai',       group: '3. Fraseo DIALS',               mountId: 'phrasingGuidedStudioMount',   kind: 'ai',       tag: 'IA',          defaultScope: 'admin', label: 'Pistas y Evaluación IA',               desc: 'Botones de evaluación o pistas con IA en Fraseo' },

    // 4. Arqueo / Arcing
    { id: 'arcing_offline',  group: '4. Arqueo / Arcing',            mountId: 'arcingGuidedStudioMount',     kind: 'offline',  tag: 'Revisor',     defaultScope: 'all',   label: 'Revisor Offline Arcing',               desc: 'Diagnóstico offline de proposiciones y coherencia de arcos' },
    { id: 'arcing_complete', group: '4. Arqueo / Arcing',            mountId: 'arcingGuidedStudioMount',     kind: 'complete', tag: 'Parcial',     defaultScope: 'admin', label: 'Completar proposiciones / arcos',      desc: 'Botones «Completar Proposiciones / Arcos / Relaciones»' },
    { id: 'arcing_auto_all', group: '4. Arqueo / Arcing',            mountId: 'arcingGuidedStudioMount',     kind: 'auto_all', tag: 'Masivo',      defaultScope: 'admin', label: 'Auto-arquear / Autocompletar Todo',    desc: 'División y arqueado automático completo del pasaje' },
    { id: 'arcing_ai',       group: '4. Arqueo / Arcing',            mountId: 'arcingGuidedStudioMount',     kind: 'ai',       tag: 'IA',          defaultScope: 'admin', label: 'Pistas y Evaluación IA',               desc: 'Botones de análisis o evaluación con IA en Arcing' },

    // 5. Diagramming (Gramática)
    { id: 'diag_offline',    group: '5. Diagramming (Gramática)',    mountId: 'diagrammingStudioMount',      kind: 'offline',  tag: 'Revisor',     defaultScope: 'all',   label: 'Revisor / Diagnóstico Offline',        desc: 'Verifica el diagrama sintáctico y señala piezas faltantes' },
    { id: 'diag_complete',   group: '5. Diagramming (Gramática)',    mountId: 'diagrammingStudioMount',      kind: 'complete', tag: 'Parcial',     defaultScope: 'admin', label: 'Completar piezas / elementos',         desc: 'Completa elementos sintácticos parciales (Sujeto, Verbo, Modificadores…)' },
    { id: 'diag_auto_all',   group: '5. Diagramming (Gramática)',    mountId: 'diagrammingStudioMount',      kind: 'auto_all', tag: 'Masivo',      defaultScope: 'admin', label: 'Auto-diagramar / Autocompletar Todo',  desc: 'Generación automática completa del diagrama Reed-Kellogg' },
    { id: 'diag_ai',         group: '5. Diagramming (Gramática)',    mountId: 'diagrammingStudioMount',      kind: 'ai',       tag: 'IA',          defaultScope: 'admin', label: 'Pistas y Evaluación IA',               desc: 'Botones de ayuda o evaluación con IA en Diagramming' },

    // 6. Compendio y Bosquejo
    { id: 'comp_auto',       group: '6. Compendio y Bosquejo',       mountId: 'compendiumStudioMount',       kind: 'auto_all', tag: 'Compilar',    defaultScope: 'all',   label: 'Auto-generar / Compilar Síntesis',     desc: 'Autocompletar compendio recopilando hallazgos de los Pasos 1–5' },
    { id: 'comp_ai',         group: '6. Compendio y Bosquejo',       mountId: 'compendiumStudioMount',       kind: 'ai',       tag: 'IA',          defaultScope: 'admin', label: 'Enviar Compendio a IA',                desc: 'Botón para enviar el compendio al Asistente Exegético IA' },
    { id: 'comp_sermon',     group: '6. Compendio y Bosquejo',       mountId: 'compendiumStudioMount',       kind: 'sermon',   tag: 'Puente',      defaultScope: 'admin', label: 'Puente «Llevar a Sermón»',             desc: 'Barra puente en Compendio hacia 7. Sermón y Púlpito' },

    // Panel Lateral y Configuración
    { id: 'rail_tutor',      group: 'Panel Lateral y Configuración', mountId: 'ebiRightRail',                kind: 'tutor',    tag: 'Panel',       defaultScope: 'admin', label: 'Pestaña Tutor (Panel lateral derecho)', desc: 'Si se activa para Todos, respeta individualmente los permisos de Revisor Offline e IA de cada taller' },
    { id: 'config_ai_tab',   group: 'Panel Lateral y Configuración', mountId: 'configGeneral',               kind: 'cfg_ai',   tag: 'Config',      defaultScope: 'admin', label: 'Pestaña IA y APIs en Configuración',   desc: 'Configuración de claves API Gemini en Configuración' }
  ];

  const LEGACY_AUTO_FALLBACKS = {
    'morf_offline':    'morf_auto',
    'morf_complete':   'morf_auto',
    'morf_auto_all':   'morf_auto',
    'markup_offline':  'markup_auto',
    'markup_complete': 'markup_auto',
    'markup_premark':  'markup_auto',
    'markup_mandato':  'markup_auto',
    'fraseo_offline':  'fraseo_auto',
    'fraseo_complete': 'fraseo_auto',
    'fraseo_auto_all': 'fraseo_auto',
    'arcing_offline':  'arcing_auto',
    'arcing_complete': 'arcing_auto',
    'arcing_auto_all': 'arcing_auto',
    'diag_offline':    'diag_auto',
    'diag_complete':   'diag_auto',
    'diag_auto_all':   'diag_auto'
  };

  // ============================================================================
  // CLASIFICADORES QUIRÚRGICOS INDEPENDIENTES (v23.7)
  // Orden de precedencia: 1. AI -> 2. Safe Exclude -> 3. Offline -> 4. Mandato
  //                       -> 5. Premark -> 6. Auto-All -> 7. Complete Category
  // ============================================================================
  const SAFE_EXCLUDE_RE = /\b(guardar|exportar|importar|descargar|pdf|png|svg|json|imprimir|limpiar|borrar|eliminar|deshacer|rehacer|cargar\s+pasaje|cargar\s+a\s+|copiar|cerrar|cancelar|ayuda|curso|lecci[oó]n|tutorial|zoom|solo\s+texto|ver\s+todos|lienzo|opciones)\b/i;

  const AI_BTN_RE = /(?:\b(?:con|por|v[ií]a|de|a)\s+ia\b|\bia\b.{0,24}(?:revis\w*|analiz\w*|evalu\w*|pista\w*|suger\w*|asist\w*|audit\w*|enviar|gener\w*|tutor)|\b(?:revis\w*|analiz\w*|evalu\w*|pista\w*|suger\w*|asist\w*|audit\w*|enviar|gener\w*|tutor)\s+(?:con\s+|por\s+|a\s+)?ia\b|\bgemini\b|sendCompendiumToAiAssistant|auditWithAi|evaluateWithAi|askAi|aiReview|aiHint|runAi)/i;

  const OFFLINE_BTN_RE = /(?:\b(?:motor|revis\w*|verific\w*|diagn[oó]st\w*|evalu\w*|comprob\w*|cheque\w*|suger\w*|asistent\w*|tutor)\s+(?:(?:morfol[oó]g\w*|gramatical|sint[aá]ctic\w*|dials|de\s+\w+)\s+)?offline\b|\brevis(?:ar|or|i[oó]n)\s+(?:morfol[oó]g\w*|de\s+markup|dials|de\s+fraseo|de\s+arcing|sint[aá]ctic\w*|gramatical|r[aá]pid\w*|local)\b|\b(?:verificador|diagn[oó]stico)\s+(?:morfol[oó]g\w*|de\s+markup|dials|de\s+arcing|sint[aá]ctic\w*|local)\b|\b(?:runOfflineReview|checkOffline|offlineReview|offlineCheck|reviewOffline|evaluateOffline)\w*)/i;

  const MANDATO_BTN_RE = /(?:\b(?:completar|auto[\s-]?marcar|pre[\s-]?marcar|detectar)\s+mandato\w*|\bcompleteCommands\w*|\bautoCommands\w*)/i;

  const PREMARK_BTN_RE = /(?:\bpre[\s-]*(?:marcar|llenar)\w*|\bauto[\s-]?marc\w*|\b(?:premarkLens|preMarkLens|autoMark)\w*)/i;

  const AUTO_ALL_BTN_RE = /(?:\bauto[\s-]*(?:color\w*|marc\w*|fras\w*|complet\w*|arqu\w*|diag\w*|gener\w*|analiz\w*|detect\w*|etiquet\w*|sangr\w*|conect\w*|divid\w*|llen\w*|suger\w*|resolv\w*|clasif\w*|pobl\w*|compil\w*|dials\b|lentes\b|todo\b)|\bpre[\s-]*(?:marcar|llenar|colorear|frasear|arquear|diagramar|armar)\w*|\bcompletar\s+(?:todo\b|pasaje\b|7\s+lentes|todos\s+los\s+\w+|autom[aá]tic\w*|dials\b|arcing\b|compendio\b|bosquejo\b)|\b(?:llenar|generar|compilar|marcar|colorear|detectar|analizar|frasear|arquear|diagramar)\s+(?:autom[aá]tic\w*|todo\b)|\b(?:autoColor|autoMark|autoPhrase|autoComplete|autoArc|autoDiagram|autoGenerate|autoFill|completeAll)\w*)/i;

  const COMPLETE_CAT_BTN_RE = /(?:\bcompletar(?:\s+(?:verbos|sustantivos|pronombres|determinantes|art[ií]culos|preposiciones|genitivos|adjetivos|adverbios|conjunciones|secundarios|categor[ií]a\w*|lente\b|atenci[oó]n|preguntas|t[oó]picos|contexto|transiciones|teolog[ií]a|frases?|sangr[ií]as?|flechas?|etiquetas?|arcos?|proposiciones?|relaci[oó]n\w*|diagrama\w*|sujeto|predicado|modificadores?|piezas?|restantes?|faltantes?|paso\s+actual))?\b|\b(?:completeCategory|completeActive|fillCategory|completeStep|completeCurrent)\w*)/i;

  function buildDefaultPolicy() {
    const modules = {};
    MODULE_DEFS.forEach(m => { modules[m.id] = m.defaultScope; });
    const automations = {};
    AUTOMATION_DEFS.forEach(a => { automations[a.id] = a.defaultScope; });
    return {
      schemaVersion: 'ebi-features-v2',
      modules,
      automations,
      updatedAt: null
    };
  }

  const state = {
    initialized: false,
    isServer: false,
    serverIsAdmin: null,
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
      let rawVal = srcA[k];
      if (rawVal === undefined && LEGACY_AUTO_FALLBACKS[k] && srcA[LEGACY_AUTO_FALLBACKS[k]] !== undefined) {
        rawVal = srcA[LEGACY_AUTO_FALLBACKS[k]];
      }
      const v = String(rawVal || '').toLowerCase().trim();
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
        toast('✅ Permisos independientes guardados en el servidor.');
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

  function classifyButtonKind(visibleText, fullLabel, rulesMap) {
    if (!fullLabel) return '';
    if (AI_BTN_RE.test(fullLabel)) return 'ai';
    if (SAFE_EXCLUDE_RE.test(visibleText)) return '';
    if (OFFLINE_BTN_RE.test(fullLabel)) return 'offline';
    if (rulesMap.mandato && MANDATO_BTN_RE.test(fullLabel)) return 'mandato';
    if (rulesMap.premark && PREMARK_BTN_RE.test(fullLabel)) return 'premark';
    if (AUTO_ALL_BTN_RE.test(fullLabel)) return 'auto_all';
    if (COMPLETE_CAT_BTN_RE.test(fullLabel)) return 'complete';
    return '';
  }

  function applyRulesToContainer(container, rulesMap, isRefPanel) {
    if (!container || !rulesMap) return;

    const allowOf = (kind) => {
      const key = rulesMap[kind];
      if (!key) {
        // Fallback: si un taller (ej. Compendio) solo define auto_all y no complete, usar auto_all
        if (kind === 'complete' && rulesMap.auto_all) return canUseAutomation(rulesMap.auto_all);
        if (kind === 'premark' && rulesMap.auto_all) return canUseAutomation(rulesMap.auto_all);
        if (kind === 'mandato' && rulesMap.auto_all) return canUseAutomation(rulesMap.auto_all);
        return true;
      }
      return canUseAutomation(key);
    };

    // 1. Evaluar botones y controles clickeables
    container.querySelectorAll('button, a.st-btn, [role="button"]').forEach(btn => {
      if (btn.closest('.esm-comp-bridge') || btn.closest('.evn-ctx-menu') || btn.closest('.eom-backdrop') || btn.classList.contains('ebi-v-pill') || btn.classList.contains('mp-arrows-toggle-btn') || btn.classList.contains('mp-arrows-title-toggle') || btn.classList.contains('mp-reg-mode-btn') || btn.classList.contains('mp-str-badge') || btn.classList.contains('mk-orig-badge') || btn.classList.contains('mk-merge-btn')) return;
      const visibleText = String(btn.textContent || '').replace(/\s+/g, ' ').trim();
      const fullLabel = `${visibleText} ${btn.getAttribute('title') || ''} ${btn.getAttribute('aria-label') || ''} ${btn.getAttribute('onclick') || ''} ${btn.dataset.action || ''} ${btn.id || ''}`.replace(/\s+/g, ' ').trim();
      const kind = classifyButtonKind(visibleText, fullLabel, rulesMap);

      if (kind) {
        setHidden(btn, !allowOf(kind));
      } else if (btn.classList.contains(HIDDEN_CLASS) && !btn.dataset.eacManual) {
        btn.classList.remove(HIDDEN_CLASS);
      }
    });

    // 2. Dentro del panel Tutor portaleado (#ebiRefPanel), ocultar tarjetas/secciones de IA u Offline si están bloqueadas
    if (isRefPanel) {
      const allowOffline = allowOf('offline');
      const allowAi = allowOf('ai');
      container.querySelectorAll('section, article, .st-card, .st-tutor-card, .st-box, .st-panel-card').forEach(box => {
        const head = box.querySelector('h3, h4, h5, strong, .st-card-title');
        if (!head) return;
        const hTxt = String(head.textContent || '').trim();
        if (AI_BTN_RE.test(hTxt)) {
          setHidden(box, !allowAi);
        } else if (OFFLINE_BTN_RE.test(hTxt)) {
          setHidden(box, !allowOffline);
        } else if (box.classList.contains(HIDDEN_CLASS) && !box.dataset.eacManual) {
          box.classList.remove(HIDDEN_CLASS);
        }
      });
    }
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

  function applyAutomationsVisibility(scopedIds) {
    // 1. Construir mapa por mountId -> { offline, complete, premark, mandato, auto_all, ai }
    const mountRules = {};
    AUTOMATION_DEFS.forEach(def => {
      if (['offline', 'complete', 'premark', 'mandato', 'auto_all', 'ai'].includes(def.kind)) {
        if (!mountRules[def.mountId]) mountRules[def.mountId] = {};
        mountRules[def.mountId][def.kind] = def.id;
      }
    });

    Object.keys(mountRules).forEach(mountId => {
      if (scopedIds && !scopedIds.has(mountId)) return;
      const mount = document.getElementById(mountId);
      if (!mount) return;
      applyRulesToContainer(mount, mountRules[mountId], false);
    });

    // 2. Barra puente Compendio -> Sermón
    const allowCompSermon = canUseAutomation('comp_sermon');
    document.querySelectorAll('.esm-comp-bridge').forEach(el => setHidden(el, !allowCompSermon));

    // 3. Pestaña Tutor en barra lateral derecha + cierre real de #ebiRefPanel si Tutor está restringido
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
      // Si #ebiRefPanel está abierto (Inspector o Tutor permitido), aplicar las reglas granulares del taller portaleado
      const refPanel = document.getElementById('ebiRefPanel');
      const portaledMountId = detectPortaledMountIdFromRefPanel(refPanel);
      if (refPanel && portaledMountId && mountRules[portaledMountId]) {
        applyRulesToContainer(refPanel, mountRules[portaledMountId], true);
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

  const dirtyMounts = new Set();

  function applyPolicy(scopedIds) {
    installRouteGuards();
    // Atajo ultrarrápido: cuando el usuario es Administrador efectivo, NINGÚN módulo ni botón
    // está oculto por política -> evitar escanear cientos de botones con 7 regex en cada clic.
    if (isEffectiveAdmin()) {
      const hiddenEls = document.querySelectorAll('.' + HIDDEN_CLASS);
      if (hiddenEls.length) {
        hiddenEls.forEach(el => el.classList.remove(HIDDEN_CLASS));
      }
      document.querySelectorAll('select option[disabled][hidden]').forEach(opt => {
        if (state.policy.modules[opt.value] !== undefined) {
          opt.hidden = false;
          opt.disabled = false;
        }
      });
      return;
    }
    if (scopedIds && scopedIds.size > 0) {
      applyAutomationsVisibility(scopedIds);
      if (scopedIds.has('ebiCenterDock') || scopedIds.has('ebiDeskStage')) {
        applyModulesVisibility();
      }
      return;
    }
    applyModulesVisibility();
    applyAutomationsVisibility(null);
  }

  function scheduleApply(targetId) {
    if (targetId) dirtyMounts.add(targetId);
    else dirtyMounts.clear();
    clearTimeout(state.applyTimer);
    state.applyTimer = setTimeout(() => {
      const snap = dirtyMounts.size > 0 ? new Set(dirtyMounts) : null;
      dirtyMounts.clear();
      applyPolicy(snap);
    }, 60);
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
            <h3 class="eac-title">🛡️ Visibilidad de Módulos y Funciones Independientes por Rol</h3>
            <p class="eac-desc">Controla de forma independiente qué talleres y qué herramientas (Revisor Offline, Completar categoría, Auto-colorear Todo, Pre-marcar Lente, Completar Mandato, IA y Tutor) están disponibles para todos o solo para el Administrador.</p>
          </div>
          <span class="eac-pill-status">🔒 Solo Administrador</span>
        </div>
        <div class="eac-locked-box">
          Desbloquea el <strong>Modo Administrador</strong> en la parte superior para configurar los permisos independientes por módulo y función.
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

    // Agrupar las 26 funciones independientes por módulo para una lectura cristalina
    const groupOrder = [];
    const groupsMap = {};
    AUTOMATION_DEFS.forEach(a => {
      if (!groupsMap[a.group]) {
        groupsMap[a.group] = [];
        groupOrder.push(a.group);
      }
      groupsMap[a.group].push(a);
    });

    const groupedAutosHtml = groupOrder.map(gName => {
      const list = groupsMap[gName];
      return `
        <div class="eac-group-box">
          <div class="eac-group-head">
            <span class="eac-group-title">${esc(gName)} (${list.length})</span>
            <div class="eac-group-quick">
              <button type="button" class="eac-mini-btn" data-eac-group="${esc(gName)}" data-scope="all" title="Poner todas las funciones de este grupo en Todos">Todos</button>
              <button type="button" class="eac-mini-btn" data-eac-group="${esc(gName)}" data-scope="admin" title="Poner todas las funciones de este grupo en Solo Admin">Solo Admin</button>
            </div>
          </div>
          <div class="eac-group-grid">
            ${list.map(a => {
              const sc = state.policy.automations[a.id] || 'all';
              return `
                <div class="eac-item ${sc === 'admin' ? 'is-admin-only' : 'is-all'}">
                  <div class="eac-item-info">
                    <span class="eac-item-name"><span class="eac-kind-badge k-${esc(a.kind)}">${esc(a.tag || a.kind)}</span>${esc(a.label)}</span>
                    <span class="eac-item-sub">${esc(a.desc)}</span>
                  </div>
                  <div class="eac-seg" role="group" aria-label="Visibilidad de ${esc(a.label)}">
                    <button type="button" class="eac-seg-btn ${sc === 'all' ? 'active-all' : ''}" data-eac-auto="${esc(a.id)}" data-scope="all">Todos</button>
                    <button type="button" class="eac-seg-btn ${sc === 'admin' ? 'active-admin' : ''}" data-eac-auto="${esc(a.id)}" data-scope="admin">Solo Admin</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }).join('');

    card.innerHTML = `
      <div class="eac-head">
        <div>
          <h3 class="eac-title">🛡️ Visibilidad de Módulos y Funciones Independientes por Rol (v${VERSION})</h3>
          <p class="eac-desc">Configura individualmente cada módulo y cada nivel de ayuda (<strong>Revisor Offline</strong> vs. <strong>Completar categoría</strong> vs. <strong>Auto-colorear / Pre-marcar / Mandato</strong> vs. <strong>IA</strong>).</p>
        </div>
        ${statusBadge}
      </div>

      <div class="eac-toolbar">
        <div class="eac-btn-group">
          <span style="font-size:0.74rem;font-weight:800;color:var(--eac-muted);text-transform:uppercase;">Perfiles:</span>
          <button type="button" class="eac-btn" data-eac-preset="students" title="Oculta IA, Pizarra, Sermón, Tutor y TODAS las funciones automáticas y revisores">🎓 Estudio Puro</button>
          <button type="button" class="eac-btn" data-eac-preset="autoeval" title="Deja visible Tutor + Revisor Offline para autoevaluarse (ver faltantes); oculta Completar categoría, Auto-colorear Todo, Pre-marcar, Mandato e IA">🧭 Autoevaluación (Solo Offline)</button>
          <button type="button" class="eac-btn" data-eac-preset="default" title="Oculta IA, Pizarra, Sermón, Tutor, Completar, Auto-resolver e IA; mantiene Revisor Offline y Compilar Compendio">⚖️ Predeterminado</button>
          <button type="button" class="eac-btn" data-eac-preset="open" title="Hace visibles todos los módulos y funciones para todos">🔓 Todo Visible</button>
        </div>
        <div class="eac-btn-group">
          <button type="button" class="eac-btn ${state.previewAsStandard ? 'primary' : ''}" data-eac-action="toggle-preview" title="Simula temporalmente la pantalla tal como la ve un usuario que NO es Administrador">
            ${state.previewAsStandard ? '👁️ Viendo como Usuario (volver)' : '👁️ Probar vista Usuario'}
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
        <h4 class="eac-section-title">2. Funciones Independientes por Taller (${AUTOMATION_DEFS.length})</h4>
        <div class="eac-groups-wrap">${groupedAutosHtml}</div>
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
    } else if (presetId === 'autoeval') {
      MODULE_DEFS.forEach(m => {
        state.policy.modules[m.id] = ['mesa-ai', 'mesa-pizarra', 'mesa-sermon'].includes(m.id) ? 'admin' : 'all';
      });
      AUTOMATION_DEFS.forEach(a => {
        state.policy.automations[a.id] = (a.kind === 'offline' || a.id === 'rail_tutor' || a.id === 'comp_auto') ? 'all' : 'admin';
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
      if (btn.dataset.eacGroup) {
        const gName = btn.dataset.eacGroup;
        const sc = btn.dataset.scope === 'admin' ? 'admin' : 'all';
        AUTOMATION_DEFS.forEach(a => {
          if (a.group === gName) state.policy.automations[a.id] = sc;
        });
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
      const obs = new MutationObserver(() => scheduleApply(id));
      obs.observe(el, { childList: true, subtree: true });
    });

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
