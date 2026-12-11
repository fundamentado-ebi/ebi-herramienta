/* ============================================================================
   EBI EXÉGESIS — CLIENTE DE SERMONES Y BÓVEDA PASTORAL (v23.0 — FASE 1)
   ----------------------------------------------------------------------------
   Capa de datos y persistencia unificada para:
     1. Modo Principal (Servidor Node.js en Coolify -> GitHub Contents API):
        - /api/sermones/* (sermones/_index.json + sermones/<año>/*.json + plantillas)
        - /api/notas/*    (notas/boveda_notas.json + notas/_index.json)
        - Recuperación de borradores atómicos en volumen Coolify (.drafts/)
     2. Modo Respaldo Local / Invitado (file:// o sesión no-Admin):
        - Importación y exportación directa en archivos .json (sin depender de
          localStorage como almacenamiento definitivo).
   Exposición global: window.EBISermonStore
   ============================================================================ */
(function (global) {
  'use strict';

  const VERSION = '23.4-sync';
  const SCHEMA_SERMON = 'ebi-sermon-v1';
  const SCHEMA_VAULT = 'ebi-notes-vault-v1';

  const BLOCK_TYPES = Object.freeze({
    scripture:    { id: 'scripture',    label: 'Texto base',            icon: '📖', color: 'indigo',  defaultOutline: true,  defaultHandout: true,  defaultSlides: true  },
    proposition:  { id: 'proposition',  label: 'Idea central',          icon: '🎯', color: 'violet',  defaultOutline: true,  defaultHandout: true,  defaultSlides: true  },
    heading:      { id: 'heading',      label: 'Punto principal',       icon: '📌', color: 'blue',    defaultOutline: true,  defaultHandout: true,  defaultSlides: true  },
    subheading:   { id: 'subheading',   label: 'Subpunto',              icon: '↳',  color: 'sky',     defaultOutline: true,  defaultHandout: true,  defaultSlides: false },
    explanation:  { id: 'explanation',  label: 'Explicación',           icon: '📝', color: 'slate',   defaultOutline: false, defaultHandout: false, defaultSlides: false },
    exegesis:     { id: 'exegesis',     label: 'Nota exegética',        icon: '🔎', color: 'teal',    defaultOutline: false, defaultHandout: false, defaultSlides: false },
    illustration: { id: 'illustration', label: 'Ilustración',           icon: '💡', color: 'amber',   defaultOutline: false, defaultHandout: false, defaultSlides: false },
    quote:        { id: 'quote',        label: 'Cita / Referencia',     icon: '💬', color: 'orange',  defaultOutline: false, defaultHandout: false, defaultSlides: true  },
    application:  { id: 'application',  label: 'Aplicación / Llamado',  icon: '🌱', color: 'emerald', defaultOutline: true,  defaultHandout: true,  defaultSlides: true  },
    prompt:       { id: 'prompt',       label: 'Indicación de púlpito', icon: '⏱️', color: 'rose',    defaultOutline: false, defaultHandout: false, defaultSlides: false }
  });

  const SERMON_STATUSES = Object.freeze([
    { id: 'borrador',       label: 'Borrador' },
    { id: 'en_preparacion', label: 'En preparación' },
    { id: 'listo',          label: 'Listo para púlpito' },
    { id: 'predicado',      label: 'Predicado' },
    { id: 'archivado',      label: 'Archivado' }
  ]);

  const VAULT_CATEGORIES = Object.freeze([
    { id: 'ilustracion', label: 'Ilustración',       icon: '💡' },
    { id: 'cita',        label: 'Cita de autor',     icon: '💬' },
    { id: 'exegesis',    label: 'Nota exegética',    icon: '🔎' },
    { id: 'doctrina',    label: 'Nota doctrinal',    icon: '🏛️' },
    { id: 'aplicacion',  label: 'Aplicación',        icon: '🌱' },
    { id: 'bosquejo',    label: 'Idea de bosquejo',  icon: '🗂️' },
    { id: 'personal',    label: 'Apunte personal',   icon: '🗒️' }
  ]);

  const DEFAULT_TEMPLATES = [
    {
      id: 'tpl_expositivo_clasico',
      name: 'Expositivo Clásico',
      description: 'Estructura tradicional del texto bíblico: introducción, idea central, puntos exegéticos, aplicación y llamado.',
      targetMinutes: 40,
      blocks: [
        { type: 'scripture', title: 'Lectura del pasaje base', content: '', color: 'indigo', includeInOutline: true, includeInHandout: true, includeInSlides: true },
        { type: 'explanation', title: 'Introducción y contexto', content: '', color: 'slate', includeInOutline: true, includeInHandout: false, includeInSlides: false },
        { type: 'proposition', title: 'Idea central / Proposición', content: '', color: 'violet', includeInOutline: true, includeInHandout: true, includeInSlides: true },
        { type: 'heading', level: 1, title: 'I. Primer punto principal', content: '', color: 'blue', includeInOutline: true, includeInHandout: true, includeInSlides: true },
        { type: 'exegesis', title: 'Observación del texto original', content: '', color: 'teal', includeInOutline: false, includeInHandout: false, includeInSlides: false },
        { type: 'illustration', title: 'Ilustración', content: '', color: 'amber', includeInOutline: false, includeInHandout: false, includeInSlides: false },
        { type: 'application', title: 'Aplicación práctica', content: '', color: 'emerald', includeInOutline: true, includeInHandout: true, includeInSlides: false },
        { type: 'heading', level: 1, title: 'II. Segundo punto principal', content: '', color: 'blue', includeInOutline: true, includeInHandout: true, includeInSlides: true },
        { type: 'application', title: 'Conclusión y llamado pastoral', content: '', color: 'emerald', includeInOutline: true, includeInHandout: true, includeInSlides: true }
      ]
    },
    {
      id: 'tpl_narrativo_biblico',
      name: 'Narrativo Bíblico',
      description: 'Ideal para relatos del AT y Evangelios: escenario, tensión, clímax redentor y respuesta.',
      targetMinutes: 35,
      blocks: [
        { type: 'scripture', title: 'Texto narrativo principal', content: '', color: 'indigo', includeInOutline: true, includeInHandout: true, includeInSlides: true },
        { type: 'heading', level: 1, title: '1. Escenario y personajes', content: '', color: 'blue', includeInOutline: true, includeInHandout: true, includeInSlides: true },
        { type: 'heading', level: 1, title: '2. La tensión o conflicto del relato', content: '', color: 'blue', includeInOutline: true, includeInHandout: true, includeInSlides: true },
        { type: 'heading', level: 1, title: '3. La intervención de Dios (clímax)', content: '', color: 'blue', includeInOutline: true, includeInHandout: true, includeInSlides: true },
        { type: 'proposition', title: 'Verdad central del relato', content: '', color: 'violet', includeInOutline: true, includeInHandout: true, includeInSlides: true },
        { type: 'application', title: 'Cómo vivimos esta verdad hoy', content: '', color: 'emerald', includeInOutline: true, includeInHandout: true, includeInSlides: true }
      ]
    },
    {
      id: 'tpl_estudio_biblico',
      name: 'Estudio Bíblico / Enseñanza',
      description: 'Enfocado en enseñanza detallada versículo a versículo con notas léxicas y preguntas de reflexión.',
      targetMinutes: 45,
      blocks: [
        { type: 'scripture', title: 'Pasaje de estudio', content: '', color: 'indigo', includeInOutline: true, includeInHandout: true, includeInSlides: true },
        { type: 'explanation', title: 'Contexto histórico y literario', content: '', color: 'slate', includeInOutline: true, includeInHandout: true, includeInSlides: false },
        { type: 'exegesis', title: 'Palabras clave (Hebreo / Griego / Strong)', content: '', color: 'teal', includeInOutline: true, includeInHandout: true, includeInSlides: true },
        { type: 'heading', level: 1, title: 'Desarrollo del pasaje', content: '', color: 'blue', includeInOutline: true, includeInHandout: true, includeInSlides: true },
        { type: 'application', title: 'Preguntas para aplicación y diálogo', content: '', color: 'emerald', includeInOutline: true, includeInHandout: true, includeInSlides: true }
      ]
    },
    {
      id: 'tpl_devocional',
      name: 'Devocional / Meditación Breve',
      description: 'Formato ágil de 15–20 minutos para reuniones de oración, células o vigilias.',
      targetMinutes: 20,
      blocks: [
        { type: 'scripture', title: 'Lectura devocional', content: '', color: 'indigo', includeInOutline: true, includeInHandout: true, includeInSlides: true },
        { type: 'proposition', title: 'Una verdad para recordar hoy', content: '', color: 'violet', includeInOutline: true, includeInHandout: true, includeInSlides: true },
        { type: 'explanation', title: 'Reflexión sobre el texto', content: '', color: 'slate', includeInOutline: true, includeInHandout: false, includeInSlides: false },
        { type: 'application', title: 'Paso de obediencia y oración', content: '', color: 'emerald', includeInOutline: true, includeInHandout: true, includeInSlides: true }
      ]
    }
  ];

  // ============================================================================
  // ESTADO EN MEMORIA (SIN DEPENDER DE localStorage COMO ALMACÉN DEFINITIVO)
  // ============================================================================
  const state = {
    env: null,
    sermonsIndex: [],
    series: [],
    currentSermon: null,
    currentSermonPath: '',
    currentSermonSha: '',
    dirtySermon: false,
    templates: deepClone(DEFAULT_TEMPLATES),
    templatesSha: '',
    vault: { schemaVersion: SCHEMA_VAULT, notes: [], updatedAt: null },
    vaultSha: '',
    vaultIndex: null,
    listeners: new Set()
  };

  function deepClone(obj) {
    return obj === undefined ? undefined : JSON.parse(JSON.stringify(obj));
  }

  function sanitizeId(raw) {
    return String(raw || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 80) || ('id_' + Date.now().toString(36));
  }

  function normalizeSearchText(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function normalizeStrongCode(raw) {
    const m = String(raw || '').trim().toUpperCase().match(/^([HG])0*(\d+)([A-Z]?)$/);
    if (!m) return String(raw || '').trim().toUpperCase();
    return `${m[1]}${m[2]}${m[3] || ''}`;
  }

  function countWords(text) {
    const clean = String(text || '').replace(/<[^>]+>/g, ' ').trim();
    if (!clean) return 0;
    return clean.split(/\s+/).filter(Boolean).length;
  }

  function generateBlockId() {
    return 'blk_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  }

  function emitChange(eventType, detail) {
    const payload = { type: eventType, detail: detail || {}, timestamp: Date.now() };
    state.listeners.forEach(fn => {
      try { fn(payload); } catch (e) {}
    });
    if (typeof global.dispatchEvent === 'function' && typeof global.CustomEvent === 'function') {
      try {
        global.dispatchEvent(new global.CustomEvent('ebi:sermon-store-change', { detail: payload }));
      } catch (e) {}
    }
  }

  function subscribe(listenerFn) {
    if (typeof listenerFn !== 'function') return function () {};
    state.listeners.add(listenerFn);
    return function () { state.listeners.delete(listenerFn); };
  }

  // ============================================================================
  // CONSTRUCTORES Y NORMALIZACIÓN DE ESQUEMAS (PARIDAD CON server.js)
  // ============================================================================
  function createBlock(type, overrides) {
    const def = BLOCK_TYPES[type] || BLOCK_TYPES.explanation;
    const ov = (overrides && typeof overrides === 'object') ? overrides : {};
    const blk = {
      id: String(ov.id || generateBlockId()),
      type: def.id,
      title: String(ov.title !== undefined ? ov.title : def.label).trim(),
      content: String(ov.content || ''),
      color: String(ov.color || def.color).trim(),
      includeInOutline: ov.includeInOutline !== undefined ? Boolean(ov.includeInOutline) : def.defaultOutline,
      includeInHandout: ov.includeInHandout !== undefined ? Boolean(ov.includeInHandout) : def.defaultHandout,
      includeInSlides: ov.includeInSlides !== undefined ? Boolean(ov.includeInSlides) : def.defaultSlides
    };
    if (ov.level !== undefined && ov.level !== null) blk.level = Number(ov.level) || 1;
    else if (def.id === 'heading') blk.level = 1;
    else if (def.id === 'subheading') blk.level = 2;
    if (ov.source && typeof ov.source === 'object') blk.source = deepClone(ov.source);
    if (ov.vaultNoteId) blk.vaultNoteId = String(ov.vaultNoteId);
    return blk;
  }

  function estimateSermonTime(sermon, wpmOverride) {
    const blocks = (sermon && Array.isArray(sermon.blocks)) ? sermon.blocks : [];
    const wpm = Math.max(80, Math.min(240, Number(wpmOverride || (sermon && sermon.meta && sermon.meta.wpm)) || 130));
    const targetMinutes = Math.max(5, Math.min(180, Number(sermon && sermon.meta && sermon.meta.targetMinutes) || 40));

    let spokenWords = 0;
    let promptWords = 0;
    blocks.forEach(b => {
      const w = countWords(b && b.title) + countWords(b && b.content);
      if (b && b.type === 'prompt') promptWords += w;
      else spokenWords += w;
    });

    const estimatedMinutes = Math.round((spokenWords / wpm) * 10) / 10;
    const deltaMinutes = Math.round((estimatedMinutes - targetMinutes) * 10) / 10;
    let paceStatus = 'on_target';
    if (estimatedMinutes < targetMinutes * 0.8) paceStatus = 'under';
    else if (estimatedMinutes > targetMinutes * 1.1) paceStatus = 'over';

    return {
      spokenWords,
      promptWords,
      totalWords: spokenWords + promptWords,
      wpm,
      targetMinutes,
      estimatedMinutes,
      deltaMinutes,
      status: paceStatus
    };
  }

  function normalizeSermon(raw) {
    const nowIso = new Date().toISOString();
    const src = (raw && typeof raw === 'object') ? raw : {};
    const rawMeta = (src.meta && typeof src.meta === 'object') ? src.meta : {};
    const rawCore = (src.core && typeof src.core === 'object') ? src.core : {};
    const validStatusIds = new Set(SERMON_STATUSES.map(s => s.id));
    const statusRaw = String(rawMeta.status || 'borrador').toLowerCase().trim();
    const status = validStatusIds.has(statusRaw) ? statusRaw : 'borrador';
    const title = String(rawMeta.title || src.title || 'Sermón sin título').trim();
    const passage = String(rawMeta.passage || src.passage || '').trim();
    const id = sanitizeId(src.id || `${passage || title}_${Date.now().toString(36)}`);
    const wpm = Math.max(80, Math.min(240, Number(rawMeta.wpm) || 130));
    const targetMinutes = Math.max(5, Math.min(180, Number(rawMeta.targetMinutes) || 40));

    const blocks = Array.isArray(src.blocks)
      ? src.blocks.map((b, idx) => createBlock((b && b.type) || 'explanation', Object.assign({ id: `blk_${String(idx + 1).padStart(2, '0')}` }, b || {})))
      : [];

    const tags = Array.isArray(rawMeta.tags)
      ? Array.from(new Set(rawMeta.tags.map(t => String(t || '').trim().toLowerCase().replace(/^#/, '')).filter(Boolean)))
      : [];
    const passageRefs = Array.isArray(rawMeta.passageRefs)
      ? Array.from(new Set(rawMeta.passageRefs.map(r => String(r || '').trim()).filter(Boolean)))
      : [];

    const sermon = {
      schemaVersion: SCHEMA_SERMON,
      id,
      meta: {
        title,
        subtitle: String(rawMeta.subtitle || '').trim(),
        series: String(rawMeta.series || '').trim(),
        passage,
        passageRefs,
        studyRef: String(rawMeta.studyRef || '').trim(),
        preachDate: String(rawMeta.preachDate || '').trim(),
        occasion: String(rawMeta.occasion || '').trim(),
        status,
        targetMinutes,
        wpm,
        tags,
        wordCount: 0,
        estimatedMinutes: 0
      },
      core: {
        exegeticalIdea: String(rawCore.exegeticalIdea || '').trim(),
        homileticalProposition: String(rawCore.homileticalProposition || '').trim(),
        purpose: String(rawCore.purpose || '').trim()
      },
      blocks,
      deliveryLog: Array.isArray(src.deliveryLog) ? deepClone(src.deliveryLog) : [],
      createdAt: src.createdAt || nowIso,
      updatedAt: src.updatedAt || nowIso
    };

    const est = estimateSermonTime(sermon);
    sermon.meta.wordCount = est.spokenWords;
    sermon.meta.estimatedMinutes = est.estimatedMinutes;
    return sermon;
  }

  function createEmptySermon(overrides) {
    const ov = (overrides && typeof overrides === 'object') ? overrides : {};
    return normalizeSermon({
      id: ov.id || undefined,
      meta: Object.assign({
        title: 'Nuevo sermón',
        passage: '',
        preachDate: new Date().toISOString().slice(0, 10),
        status: 'borrador',
        targetMinutes: 40,
        wpm: 130,
        tags: []
      }, ov.meta || {}),
      core: ov.core || {},
      blocks: Array.isArray(ov.blocks) ? ov.blocks : []
    });
  }

  function createSermonFromTemplate(templateOrId, metaOverrides) {
    let tpl = null;
    if (typeof templateOrId === 'string') {
      tpl = state.templates.find(t => t.id === templateOrId) || DEFAULT_TEMPLATES.find(t => t.id === templateOrId);
    } else if (templateOrId && typeof templateOrId === 'object') {
      tpl = templateOrId;
    }
    if (!tpl) tpl = DEFAULT_TEMPLATES[0];

    const blocks = (tpl.blocks || []).map((b, idx) => createBlock(b.type, Object.assign({}, b, {
      id: `blk_${String(idx + 1).padStart(2, '0')}_${Math.random().toString(36).slice(2, 5)}`
    })));

    return createEmptySermon({
      meta: Object.assign({
        title: `Sermón (${tpl.name})`,
        targetMinutes: tpl.targetMinutes || 40
      }, metaOverrides || {}),
      blocks
    });
  }

  function normalizeVaultNote(raw) {
    const nowIso = new Date().toISOString();
    const obj = (raw && typeof raw === 'object') ? raw : {};
    const validCats = new Set(VAULT_CATEGORIES.map(c => c.id));
    const catRaw = String(obj.category || 'personal').toLowerCase().trim();
    const category = validCats.has(catRaw) ? catRaw : 'personal';

    return {
      id: sanitizeId(obj.id || `note_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`),
      category,
      title: String(obj.title || 'Nota sin título').trim(),
      body: String(obj.body || ''),
      authorOrSource: String(obj.authorOrSource || '').trim(),
      refs: Array.isArray(obj.refs)
        ? Array.from(new Set(obj.refs.map(r => String(r || '').trim()).filter(Boolean)))
        : [],
      strongs: Array.isArray(obj.strongs)
        ? Array.from(new Set(obj.strongs.map(normalizeStrongCode).filter(Boolean)))
        : [],
      tags: Array.isArray(obj.tags)
        ? Array.from(new Set(obj.tags.map(t => String(t || '').trim().toLowerCase().replace(/^#/, '')).filter(Boolean)))
        : [],
      usedInSermons: Array.isArray(obj.usedInSermons)
        ? Array.from(new Set(obj.usedInSermons.map(s => String(s || '').trim()).filter(Boolean)))
        : [],
      pinned: Boolean(obj.pinned),
      createdAt: obj.createdAt || nowIso,
      updatedAt: obj.updatedAt || nowIso
    };
  }

  function createEmptyVaultNote(overrides) {
    return normalizeVaultNote(Object.assign({
      category: 'personal',
      title: '',
      body: '',
      authorOrSource: '',
      refs: [],
      strongs: [],
      tags: []
    }, overrides || {}));
  }

  // ============================================================================
  // PUENTE MESA DE TRABAJO -> BLOQUE DE SERMÓN
  // ============================================================================
  function buildBlockFromWorkbenchItem(item) {
    const src = (item && typeof item === 'object') ? item : {};
    const mod = String(src.module || 'compendio').toLowerCase().trim();
    let type = src.blockType || 'exegesis';
    if (!src.blockType) {
      if (mod === 'pizarra' || mod === 'scripture') type = 'scripture';
      else if (mod === 'compendio' || mod === 'bosquejo') type = 'heading';
      else if (mod === 'aplicacion') type = 'application';
      else if (mod === 'ilustracion') type = 'illustration';
    }
    const sourceMeta = {
      module: mod,
      ref: String(src.ref || '').trim(),
      strong: src.strong ? normalizeStrongCode(src.strong) : '',
      morph: String(src.morph || '').trim(),
      lemma: String(src.lemma || '').trim(),
      capturedAt: new Date().toISOString()
    };
    return createBlock(type, {
      title: src.title || (sourceMeta.strong ? `Nota léxica (${sourceMeta.strong})` : `Hallazgo desde ${mod}`),
      content: String(src.content || ''),
      source: sourceMeta,
      vaultNoteId: src.vaultNoteId || undefined
    });
  }

  // ============================================================================
  // DETECCIÓN DE ENTORNO Y CLIENTE HTTP (COOLIFY / GITHUB vs LOCAL)
  // ============================================================================
  function isLocalFileProtocol() {
    try {
      return !global.location || global.location.protocol === 'file:';
    } catch (e) {
      return true;
    }
  }

  async function apiJson(url, options) {
    const opts = Object.assign({
      method: 'GET',
      credentials: 'same-origin',
      headers: {}
    }, options || {});
    if (opts.body !== undefined && typeof opts.body !== 'string') {
      opts.headers = Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, opts.headers);
      opts.body = JSON.stringify(opts.body);
    }
    const res = await fetch(url, opts);
    let data = null;
    try { data = await res.json(); } catch (e) { data = { ok: false, error: `Respuesta no JSON (HTTP ${res.status})` }; }
    return { status: res.status, ok: res.ok && Boolean(data && data.ok), data: data || {} };
  }

  let lastEnvCheckAt = 0;
  async function detectMode(forceRefresh) {
    const now = Date.now();
    // Si estamos en servidor y aún no somos github-admin, revalidar cada 8s para detectar desbloqueo Admin al instante
    const ttl = (state.env && state.env.isServer && !state.env.canUseGithub) ? 8000 : 45000;
    if (state.env && !forceRefresh && (now - lastEnvCheckAt) < ttl) {
      return deepClone(state.env);
    }
    lastEnvCheckAt = now;
    if (isLocalFileProtocol()) {
      state.env = {
        mode: 'local-file',
        isServer: false,
        canUseGithub: false,
        authenticated: true,
        adminAuthenticated: false,
        hasToken: false,
        repo: '',
        branch: '',
        sermonsFolder: 'sermones',
        notesFolder: 'notas',
        pendingSermonDrafts: 0,
        hasPendingNotesDraft: false,
        reason: 'Ejecución local (file://). Usa guardar/abrir archivo .json.'
      };
      emitChange('env-detected', state.env);
      return deepClone(state.env);
    }

    try {
      const r = await apiJson('/api/sermones/health');
      if (r.ok && r.data) {
        const d = r.data;
        let mode = 'server-guest';
        let canUseGithub = false;
        let reason = 'Sesión estándar: usa guardar/abrir .json en tu PC.';
        if (d.adminAuthenticated && d.hasToken) {
          mode = 'github-admin';
          canUseGithub = true;
          reason = `Conectado a Coolify + GitHub (${d.repo} · ${d.sermonsFolder}/ y ${d.notesFolder}/).`;
        } else if (d.adminAuthenticated && !d.hasToken) {
          mode = 'server-admin-no-token';
          canUseGithub = false;
          reason = 'Sesión Administrador activa, pero falta GITHUB_TOKEN para sincronizar.';
        }
        state.env = {
          mode,
          isServer: true,
          canUseGithub,
          phase: d.phase || VERSION,
          authenticated: Boolean(d.authenticated),
          adminAuthenticated: Boolean(d.adminAuthenticated),
          hasToken: Boolean(d.hasToken),
          repo: d.repo || '',
          branch: d.branch || '',
          sermonsFolder: d.sermonsFolder || 'sermones',
          notesFolder: d.notesFolder || 'notas',
          pendingSermonDrafts: Number(d.pendingSermonDrafts) || 0,
          hasPendingNotesDraft: Boolean(d.hasPendingNotesDraft),
          reason
        };
      } else {
        state.env = {
          mode: 'local-fallback',
          isServer: false,
          canUseGithub: false,
          authenticated: false,
          adminAuthenticated: false,
          hasToken: false,
          reason: (r.data && r.data.error) || 'Servidor no disponible; modo local .json activo.'
        };
      }
    } catch (e) {
      state.env = {
        mode: 'local-fallback',
        isServer: false,
        canUseGithub: false,
        authenticated: false,
        adminAuthenticated: false,
        hasToken: false,
        reason: 'Sin conexión al servidor; modo local .json activo.'
      };
    }

    emitChange('env-detected', state.env);
    return deepClone(state.env);
  }

  // ============================================================================
  // FILTRADO CLIENTE (SERMONES Y BÓVEDA)
  // ============================================================================
  function filterSermonIndex(items, filters) {
    const f = filters || {};
    let list = Array.isArray(items) ? items.slice() : [];
    const seriesF = normalizeSearchText(f.series || '');
    const statusF = normalizeSearchText(f.status || '');
    const tagF = normalizeSearchText(f.tag || '').replace(/^#/, '');
    const qF = normalizeSearchText(f.q || '');

    if (seriesF) list = list.filter(it => normalizeSearchText(it.series) === seriesF);
    if (statusF) list = list.filter(it => normalizeSearchText(it.status) === statusF);
    if (tagF) list = list.filter(it => Array.isArray(it.tags) && it.tags.some(t => normalizeSearchText(t) === tagF));
    if (qF) {
      list = list.filter(it => {
        const hay = normalizeSearchText(`${it.title} ${it.subtitle} ${it.passage} ${it.series} ${(it.tags || []).join(' ')}`);
        return hay.includes(qF);
      });
    }
    return list;
  }

  function filterVaultNotes(notes, filters) {
    const f = filters || {};
    let list = Array.isArray(notes) ? notes.slice() : [];
    const catF = normalizeSearchText(f.category || '');
    const tagF = normalizeSearchText(f.tag || '').replace(/^#/, '');
    const strongF = f.strong ? normalizeStrongCode(f.strong) : '';
    const refF = normalizeSearchText(f.ref || '');
    const qF = normalizeSearchText(f.q || '');

    if (catF && catF !== 'all') list = list.filter(n => normalizeSearchText(n.category) === catF);
    if (tagF) list = list.filter(n => Array.isArray(n.tags) && n.tags.some(t => normalizeSearchText(t) === tagF));
    if (strongF) list = list.filter(n => Array.isArray(n.strongs) && n.strongs.some(s => normalizeStrongCode(s) === strongF));
    if (refF) list = list.filter(n => Array.isArray(n.refs) && n.refs.some(r => normalizeSearchText(r).includes(refF)));
    if (qF) {
      list = list.filter(n => {
        const hay = normalizeSearchText(`${n.title} ${n.body} ${n.authorOrSource} ${(n.tags || []).join(' ')} ${(n.refs || []).join(' ')} ${(n.strongs || []).join(' ')}`);
        return hay.includes(qF);
      });
    }
    list.sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    });
    return list;
  }

  // ============================================================================
  // OPERACIONES DE SERMONES (COOLIFY/GITHUB + RESPUESTA LOCAL)
  // ============================================================================
  async function listSermons(filters, opts) {
    const env = await detectMode(false);
    const options = opts || {};
    if (!env.canUseGithub && env.mode !== 'server-admin-no-token') {
      const filtered = filterSermonIndex(state.sermonsIndex, filters);
      return { ok: true, mode: env.mode, items: filtered, total: filtered.length, series: state.series };
    }
    const qs = new URLSearchParams();
    if (options.refresh) qs.set('refresh', '1');
    if (filters && filters.series) qs.set('series', filters.series);
    if (filters && filters.status) qs.set('status', filters.status);
    if (filters && filters.tag) qs.set('tag', filters.tag);
    if (filters && filters.q) qs.set('q', filters.q);
    const qStr = qs.toString();
    const r = await apiJson(`/api/sermones${qStr ? '?' + qStr : ''}`);
    if (!r.ok) return { ok: false, error: r.data.error || 'No se pudo listar sermones.', status: r.status };

    if (!filters || (!filters.series && !filters.status && !filters.tag && !filters.q)) {
      state.sermonsIndex = Array.isArray(r.data.items) ? r.data.items : [];
      state.series = Array.isArray(r.data.series) ? r.data.series : [];
      emitChange('sermons-index-loaded', { total: state.sermonsIndex.length });
    }
    return Object.assign({ ok: true, mode: env.mode }, r.data);
  }

  async function getSermon(ref) {
    const env = await detectMode(false);
    if (!env.canUseGithub && env.mode !== 'server-admin-no-token') {
      return { ok: false, error: 'En modo local, abre el sermón con «Abrir sermón (.json)».', localRequired: true };
    }
    const qs = new URLSearchParams();
    if (ref && ref.path) qs.set('path', ref.path);
    if (ref && ref.id) qs.set('id', ref.id);
    const r = await apiJson(`/api/sermones/item?${qs.toString()}`);
    if (!r.ok) return { ok: false, error: r.data.error || 'No se pudo cargar el sermón.', status: r.status };

    const normalized = normalizeSermon(r.data.sermon);
    state.currentSermon = normalized;
    state.currentSermonPath = r.data.path || '';
    state.currentSermonSha = r.data.sha || '';
    state.dirtySermon = false;
    emitChange('sermon-loaded', { id: normalized.id, path: state.currentSermonPath });
    return { ok: true, sermon: deepClone(normalized), path: r.data.path, sha: r.data.sha, htmlUrl: r.data.htmlUrl || '' };
  }

  async function saveSermon(sermonObj, opts) {
    const env = await detectMode(false);
    const options = opts || {};
    const normalized = normalizeSermon(sermonObj || state.currentSermon);

    if (!env.canUseGithub) {
      state.currentSermon = normalized;
      state.dirtySermon = false;
      if (options.autoDownloadIfLocal !== false) {
        exportSermonJson(normalized);
      }
      emitChange('sermon-saved-local', { id: normalized.id });
      return { ok: true, mode: env.mode, savedLocally: true, sermon: deepClone(normalized) };
    }

    const targetPath = options.path !== undefined ? options.path : (state.currentSermon && state.currentSermon.id === normalized.id ? state.currentSermonPath : '');
    const knownSha = options.sha !== undefined ? options.sha : (targetPath && targetPath === state.currentSermonPath ? state.currentSermonSha : undefined);
    const endpoint = targetPath ? '/api/sermones/item' : '/api/sermones';
    const method = targetPath ? 'PUT' : 'POST';

    const r = await apiJson(endpoint, {
      method,
      body: { sermon: normalized, path: targetPath || undefined, sha: knownSha || undefined }
    });

    if (!r.ok) {
      return {
        ok: false,
        status: r.status,
        error: r.data.error || 'Error guardando sermón en GitHub.',
        savedDraftLocally: Boolean(r.data.savedDraftLocally),
        draftFile: r.data.draftFile || ''
      };
    }

    state.currentSermon = normalizeSermon(r.data.sermon || normalized);
    state.currentSermonPath = r.data.path || targetPath;
    state.currentSermonSha = r.data.sha || '';
    state.dirtySermon = false;
    emitChange('sermon-saved', { id: state.currentSermon.id, path: state.currentSermonPath, sha: state.currentSermonSha });

    return {
      ok: true,
      mode: 'github-admin',
      id: r.data.id,
      path: state.currentSermonPath,
      sha: state.currentSermonSha,
      htmlUrl: r.data.htmlUrl || '',
      sermon: deepClone(state.currentSermon),
      indexCount: r.data.indexCount
    };
  }

  async function deleteSermon(ref) {
    const env = await detectMode(false);
    if (!env.canUseGithub) {
      return { ok: false, error: 'La eliminación remota requiere sesión Administrador con GitHub configurado.' };
    }
    const qs = new URLSearchParams();
    if (ref && ref.path) qs.set('path', ref.path);
    if (ref && ref.id) qs.set('id', ref.id);
    const r = await apiJson(`/api/sermones/item?${qs.toString()}`, { method: 'DELETE' });
    if (!r.ok) return { ok: false, error: r.data.error || 'No se pudo eliminar el sermón.', status: r.status };

    state.sermonsIndex = state.sermonsIndex.filter(it => it.path !== r.data.deleted && (!ref.id || it.id !== ref.id));
    if (state.currentSermonPath === r.data.deleted) {
      state.currentSermon = null;
      state.currentSermonPath = '';
      state.currentSermonSha = '';
      state.dirtySermon = false;
    }
    emitChange('sermon-deleted', { path: r.data.deleted });
    return { ok: true, deleted: r.data.deleted, remaining: r.data.remaining };
  }

  async function getTemplates() {
    const env = await detectMode(false);
    if (!env.canUseGithub && env.mode !== 'server-admin-no-token') {
      return { ok: true, templates: deepClone(state.templates), isDefault: true };
    }
    const r = await apiJson('/api/sermones/templates');
    if (!r.ok) return { ok: true, templates: deepClone(DEFAULT_TEMPLATES), isDefault: true, warning: r.data.error };
    state.templates = Array.isArray(r.data.templates) && r.data.templates.length ? r.data.templates : deepClone(DEFAULT_TEMPLATES);
    state.templatesSha = r.data.sha || '';
    return { ok: true, templates: deepClone(state.templates), isDefault: Boolean(r.data.isDefault), sha: state.templatesSha };
  }

  async function saveTemplates(templates) {
    const env = await detectMode(false);
    if (!env.canUseGithub) {
      state.templates = deepClone(templates);
      return { ok: true, savedLocally: true, templates: deepClone(state.templates) };
    }
    const r = await apiJson('/api/sermones/templates', {
      method: 'PUT',
      body: { templates, sha: state.templatesSha || undefined }
    });
    if (!r.ok) return { ok: false, error: r.data.error || 'No se pudieron guardar las plantillas.' };
    state.templates = deepClone(r.data.templates || templates);
    state.templatesSha = r.data.sha || '';
    emitChange('templates-saved', { count: state.templates.length });
    return { ok: true, templates: deepClone(state.templates), sha: state.templatesSha };
  }

  async function listServerDrafts() {
    const env = await detectMode(false);
    if (!env.isServer || !env.adminAuthenticated) return { ok: true, drafts: [] };
    const r = await apiJson('/api/sermones/drafts');
    return r.ok ? { ok: true, drafts: r.data.drafts || [] } : { ok: false, drafts: [], error: r.data.error };
  }

  async function getServerDraft(file) {
    const r = await apiJson(`/api/sermones/drafts?file=${encodeURIComponent(file)}`);
    return r.ok ? { ok: true, file: r.data.file, draft: r.data.draft } : { ok: false, error: r.data.error };
  }

  async function deleteServerDraft(file) {
    const r = await apiJson(`/api/sermones/drafts?file=${encodeURIComponent(file)}`, { method: 'DELETE' });
    return r.ok ? { ok: true, deleted: r.data.deleted } : { ok: false, error: r.data.error };
  }

  // ============================================================================
  // OPERACIONES DE BÓVEDA PASTORAL DE NOTAS (COOLIFY/GITHUB + RESPUESTA LOCAL)
  // ============================================================================
  async function getNotesIndex(opts) {
    const env = await detectMode(false);
    const options = opts || {};
    if (!env.canUseGithub && env.mode !== 'server-admin-no-token') {
      return { ok: true, mode: env.mode, index: buildClientNotesIndex(state.vault.notes) };
    }
    const r = await apiJson(`/api/notas/index${options.refresh ? '?refresh=1' : ''}`);
    if (!r.ok) return { ok: false, error: r.data.error || 'Error leyendo índice de notas.' };
    state.vaultIndex = r.data.index;
    return { ok: true, mode: env.mode, index: r.data.index, indexExists: Boolean(r.data.indexExists) };
  }

  function buildClientNotesIndex(notes) {
    const list = Array.isArray(notes) ? notes : [];
    const categories = {}, tags = {}, strongs = {};
    const items = list.map(n => {
      categories[n.category] = (categories[n.category] || 0) + 1;
      (n.tags || []).forEach(t => { tags[t] = (tags[t] || 0) + 1; });
      (n.strongs || []).forEach(s => { strongs[s] = (strongs[s] || 0) + 1; });
      return {
        id: n.id, category: n.category, title: n.title,
        excerpt: String(n.body || '').replace(/\s+/g, ' ').trim().slice(0, 160),
        authorOrSource: n.authorOrSource || '',
        refs: n.refs || [], strongs: n.strongs || [], tags: n.tags || [],
        pinned: Boolean(n.pinned),
        usedCount: Array.isArray(n.usedInSermons) ? n.usedInSermons.length : 0,
        updatedAt: n.updatedAt
      };
    });
    return { schemaVersion: 'ebi-notes-index-v1', totalNotes: items.length, categories, tags, strongs, items, updatedAt: new Date().toISOString() };
  }

  async function getNotesVault(filters, opts) {
    const env = await detectMode(false);
    const options = opts || {};
    if (!env.canUseGithub && env.mode !== 'server-admin-no-token') {
      const notes = filterVaultNotes(state.vault.notes, filters);
      return { ok: true, mode: env.mode, vault: { schemaVersion: SCHEMA_VAULT, notes, totalNotes: notes.length, updatedAt: state.vault.updatedAt } };
    }
    const qs = new URLSearchParams();
    if (options.refresh) qs.set('refresh', '1');
    if (filters && filters.category) qs.set('category', filters.category);
    if (filters && filters.tag) qs.set('tag', filters.tag);
    if (filters && filters.strong) qs.set('strong', filters.strong);
    if (filters && filters.ref) qs.set('ref', filters.ref);
    if (filters && filters.q) qs.set('q', filters.q);
    const qStr = qs.toString();
    const r = await apiJson(`/api/notas${qStr ? '?' + qStr : ''}`);
    if (!r.ok) return { ok: false, error: r.data.error || 'Error cargando bóveda de notas.' };

    if (!filters || (!filters.category && !filters.tag && !filters.strong && !filters.ref && !filters.q)) {
      state.vault = r.data.vault || { schemaVersion: SCHEMA_VAULT, notes: [], updatedAt: null };
      state.vaultSha = r.data.sha || '';
      emitChange('vault-loaded', { totalNotes: (state.vault.notes || []).length });
    }
    return { ok: true, mode: env.mode, vault: r.data.vault, sha: r.data.sha, vaultExists: Boolean(r.data.vaultExists) };
  }

  async function saveVaultNote(noteObj) {
    const env = await detectMode(false);
    const normalized = normalizeVaultNote(noteObj);

    if (!env.canUseGithub) {
      const notes = Array.isArray(state.vault.notes) ? state.vault.notes.slice() : [];
      const idx = notes.findIndex(n => n.id === normalized.id);
      if (idx >= 0) {
        normalized.createdAt = notes[idx].createdAt || normalized.createdAt;
        notes[idx] = normalized;
      } else {
        notes.unshift(normalized);
      }
      state.vault = { schemaVersion: SCHEMA_VAULT, notes, updatedAt: new Date().toISOString() };
      state.vaultIndex = buildClientNotesIndex(notes);
      emitChange('vault-note-saved-local', { id: normalized.id, totalNotes: notes.length });
      return { ok: true, mode: env.mode, savedLocally: true, note: deepClone(normalized), totalNotes: notes.length, index: state.vaultIndex };
    }

    const r = await apiJson('/api/notas/item', { method: 'POST', body: { note: normalized } });
    if (!r.ok) {
      return { ok: false, status: r.status, error: r.data.error || 'No se pudo guardar la nota.', savedDraftLocally: Boolean(r.data.savedDraftLocally) };
    }

    const savedNote = r.data.note || normalized;
    const notes = Array.isArray(state.vault.notes) ? state.vault.notes.slice() : [];
    const idx = notes.findIndex(n => n.id === savedNote.id);
    if (idx >= 0) notes[idx] = savedNote;
    else notes.unshift(savedNote);
    state.vault = { schemaVersion: SCHEMA_VAULT, notes, updatedAt: new Date().toISOString() };
    state.vaultSha = r.data.sha || state.vaultSha;
    if (r.data.index) state.vaultIndex = r.data.index;
    emitChange('vault-note-saved', { id: savedNote.id, totalNotes: r.data.totalNotes });
    return { ok: true, mode: 'github-admin', note: deepClone(savedNote), totalNotes: r.data.totalNotes, sha: state.vaultSha, index: state.vaultIndex };
  }

  async function deleteVaultNote(noteId) {
    const env = await detectMode(false);
    if (!env.canUseGithub) {
      state.vault.notes = (state.vault.notes || []).filter(n => n.id !== noteId);
      state.vault.updatedAt = new Date().toISOString();
      state.vaultIndex = buildClientNotesIndex(state.vault.notes);
      emitChange('vault-note-deleted-local', { id: noteId });
      return { ok: true, mode: env.mode, deleted: noteId, remaining: state.vault.notes.length };
    }
    const r = await apiJson(`/api/notas/item?id=${encodeURIComponent(noteId)}`, { method: 'DELETE' });
    if (!r.ok) return { ok: false, error: r.data.error || 'No se pudo eliminar la nota.' };
    state.vault.notes = (state.vault.notes || []).filter(n => n.id !== noteId);
    if (r.data.index) state.vaultIndex = r.data.index;
    emitChange('vault-note-deleted', { id: noteId, remaining: r.data.remaining });
    return { ok: true, deleted: noteId, remaining: r.data.remaining, index: state.vaultIndex };
  }

  async function replaceNotesVault(notesArray) {
    const env = await detectMode(false);
    const normalizedNotes = (Array.isArray(notesArray) ? notesArray : []).map(normalizeVaultNote);
    if (!env.canUseGithub) {
      state.vault = { schemaVersion: SCHEMA_VAULT, notes: normalizedNotes, updatedAt: new Date().toISOString() };
      state.vaultIndex = buildClientNotesIndex(normalizedNotes);
      emitChange('vault-replaced-local', { totalNotes: normalizedNotes.length });
      return { ok: true, mode: env.mode, savedLocally: true, totalNotes: normalizedNotes.length };
    }
    const r = await apiJson('/api/notas', { method: 'PUT', body: { notes: normalizedNotes } });
    if (!r.ok) return { ok: false, error: r.data.error || 'No se pudo sincronizar la bóveda.' };
    state.vault = { schemaVersion: SCHEMA_VAULT, notes: normalizedNotes, updatedAt: new Date().toISOString() };
    state.vaultSha = r.data.sha || '';
    if (r.data.index) state.vaultIndex = r.data.index;
    emitChange('vault-replaced', { totalNotes: normalizedNotes.length });
    return { ok: true, totalNotes: normalizedNotes.length, sha: state.vaultSha, index: state.vaultIndex };
  }

  async function getNotesServerDraft() {
    const env = await detectMode(false);
    if (!env.isServer || !env.adminAuthenticated) return { ok: true, hasDraft: false, draft: null };
    const r = await apiJson('/api/notas/draft');
    return r.ok ? r.data : { ok: false, hasDraft: false, error: r.data.error };
  }

  // ============================================================================
  // EXPORTACIÓN / IMPORTACIÓN LOCAL (.json) — FALLBACK OFFLINE Y RESPALDOS
  // ============================================================================
  function downloadTextFile(content, filename, mimeType) {
    if (typeof document === 'undefined') return false;
    const blob = new Blob([content], { type: mimeType || 'application/json; charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      try { document.body.removeChild(a); } catch (e) {}
      try { URL.revokeObjectURL(url); } catch (e) {}
    }, 250);
    return true;
  }

  function exportSermonJson(sermonObj, customFilename) {
    const normalized = normalizeSermon(sermonObj || state.currentSermon);
    const datePart = normalized.meta.preachDate ? `${normalized.meta.preachDate}_` : '';
    const filename = customFilename || `${datePart}${sanitizeId(normalized.meta.title || normalized.id)}.sermon.json`;
    downloadTextFile(JSON.stringify(normalized, null, 2), filename, 'application/json; charset=utf-8');
    return { ok: true, filename, sermon: normalized };
  }

  function exportVaultJson(vaultOrNotes, customFilename) {
    const notes = Array.isArray(vaultOrNotes)
      ? vaultOrNotes.map(normalizeVaultNote)
      : ((vaultOrNotes && Array.isArray(vaultOrNotes.notes)) ? vaultOrNotes.notes.map(normalizeVaultNote) : (state.vault.notes || []));
    const payload = {
      schemaVersion: SCHEMA_VAULT,
      notes,
      exportedAt: new Date().toISOString()
    };
    const filename = customFilename || `boveda_notas_ebi_${new Date().toISOString().slice(0, 10)}.json`;
    downloadTextFile(JSON.stringify(payload, null, 2), filename, 'application/json; charset=utf-8');
    return { ok: true, filename, totalNotes: notes.length };
  }

  function readFileAsText(file) {
    return new Promise((resolve, reject) => {
      if (typeof file === 'string') return resolve(file);
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('No se pudo leer el archivo seleccionado.'));
      reader.readAsText(file, 'utf-8');
    });
  }

  async function importSermonJsonFile(fileOrText) {
    const rawText = await readFileAsText(fileOrText);
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object') throw new Error('El archivo no contiene un objeto JSON válido.');
    const candidate = (parsed.record && parsed.record.schemaVersion === SCHEMA_SERMON) ? parsed.record : parsed;
    const normalized = normalizeSermon(candidate);
    state.currentSermon = normalized;
    state.currentSermonPath = '';
    state.currentSermonSha = '';
    state.dirtySermon = true;
    emitChange('sermon-imported-local', { id: normalized.id });
    return { ok: true, sermon: deepClone(normalized) };
  }

  async function importVaultJsonFile(fileOrText, opts) {
    const options = opts || {};
    const rawText = await readFileAsText(fileOrText);
    const parsed = JSON.parse(rawText);
    const rawNotes = Array.isArray(parsed)
      ? parsed
      : (parsed && Array.isArray(parsed.notes) ? parsed.notes : (parsed && parsed.vault && Array.isArray(parsed.vault.notes) ? parsed.vault.notes : null));
    if (!rawNotes) throw new Error('Formato de bóveda inválido: se esperaba un arreglo "notes".');
    const incoming = rawNotes.map(normalizeVaultNote);

    let finalNotes = incoming;
    if (options.merge) {
      const byId = new Map((state.vault.notes || []).map(n => [n.id, n]));
      incoming.forEach(n => byId.set(n.id, n));
      finalNotes = Array.from(byId.values());
    }
    state.vault = { schemaVersion: SCHEMA_VAULT, notes: finalNotes, updatedAt: new Date().toISOString() };
    state.vaultIndex = buildClientNotesIndex(finalNotes);
    emitChange('vault-imported-local', { totalNotes: finalNotes.length, merged: Boolean(options.merge) });
    return { ok: true, totalNotes: finalNotes.length, notes: deepClone(finalNotes) };
  }

  function pickJsonFile() {
    return new Promise((resolve, reject) => {
      if (typeof document === 'undefined') return reject(new Error('Selector de archivos no disponible.'));
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json';
      input.style.display = 'none';
      input.onchange = () => {
        const f = input.files && input.files[0];
        try { document.body.removeChild(input); } catch (e) {}
        if (!f) return resolve(null);
        resolve(f);
      };
      document.body.appendChild(input);
      input.click();
    });
  }

  // ============================================================================
  // GENERADORES DE ENTREGABLES (BOSQUEJO, HOJA CONGREGACIONAL, DIAPOSITIVAS, MD)
  // ============================================================================
  function buildOutline(sermonObj) {
    const s = normalizeSermon(sermonObj || state.currentSermon);
    const items = s.blocks
      .filter(b => b.type !== 'prompt' && b.includeInOutline)
      .map(b => ({
        id: b.id,
        type: b.type,
        level: b.level || (b.type === 'subheading' ? 2 : 1),
        title: b.title,
        summary: b.type === 'proposition' || b.type === 'scripture' ? b.content : ''
      }));
    return {
      title: s.meta.title,
      subtitle: s.meta.subtitle,
      series: s.meta.series,
      passage: s.meta.passage,
      preachDate: s.meta.preachDate,
      proposition: s.core.homileticalProposition,
      items
    };
  }

  function buildHandout(sermonObj, opts) {
    const options = opts || {};
    const s = normalizeSermon(sermonObj || state.currentSermon);
    const blankPattern = /\[\[([^\]]+)\]\]/g;
    const sections = s.blocks
      .filter(b => b.type !== 'prompt' && b.includeInHandout)
      .map(b => {
        let text = String(b.content || '');
        if (options.withFillBlanks) {
          text = text.replace(blankPattern, '__________________');
        } else {
          text = text.replace(blankPattern, '$1');
        }
        return {
          id: b.id,
          type: b.type,
          level: b.level || 1,
          title: b.title,
          content: text
        };
      });
    return {
      title: s.meta.title,
      subtitle: s.meta.subtitle,
      series: s.meta.series,
      passage: s.meta.passage,
      preachDate: s.meta.preachDate,
      proposition: s.core.homileticalProposition,
      sections
    };
  }

  function buildSlidesData(sermonObj) {
    const s = normalizeSermon(sermonObj || state.currentSermon);
    const slides = [{
      kind: 'cover',
      title: s.meta.title,
      subtitle: [s.meta.series, s.meta.passage].filter(Boolean).join(' · '),
      body: s.meta.subtitle || ''
    }];
    s.blocks.forEach(b => {
      if (b.type === 'prompt' || !b.includeInSlides) return;
      slides.push({
        kind: b.type,
        title: b.title,
        body: String(b.content || '').replace(/\[\[([^\]]+)\]\]/g, '$1')
      });
    });
    return slides;
  }

  function buildSermonMarkdown(sermonObj, opts) {
    const options = opts || {};
    const s = normalizeSermon(sermonObj || state.currentSermon);
    const lines = [];
    lines.push(`# ${s.meta.title}`);
    if (s.meta.subtitle) lines.push(`*${s.meta.subtitle}*`);
    const metaParts = [];
    if (s.meta.passage) metaParts.push(`**Pasaje:** ${s.meta.passage}`);
    if (s.meta.series) metaParts.push(`**Serie:** ${s.meta.series}`);
    if (s.meta.preachDate) metaParts.push(`**Fecha:** ${s.meta.preachDate}`);
    metaParts.push(`**Tiempo estimado:** ~${s.meta.estimatedMinutes} min (${s.meta.wordCount} palabras)`);
    lines.push('', metaParts.join(' | '), '');

    if (s.core.exegeticalIdea || s.core.homileticalProposition || s.core.purpose) {
      lines.push('---');
      if (s.core.exegeticalIdea) lines.push(`> **Idea exegética:** ${s.core.exegeticalIdea}`);
      if (s.core.homileticalProposition) lines.push(`> **Proposición homilética:** ${s.core.homileticalProposition}`);
      if (s.core.purpose) lines.push(`> **Propósito pastoral:** ${s.core.purpose}`);
      lines.push('');
    }

    s.blocks.forEach(b => {
      if (b.type === 'prompt' && !options.includePrompts) return;
      const def = BLOCK_TYPES[b.type] || BLOCK_TYPES.explanation;
      if (b.type === 'heading') {
        lines.push(`## ${b.title}`);
      } else if (b.type === 'subheading') {
        lines.push(`### ${b.title}`);
      } else if (b.type === 'prompt') {
        lines.push(`> **[PÚLPITO] ${b.title}:** ${b.content}`);
      } else {
        lines.push(`**${def.icon} ${b.title}**`);
      }
      if (b.content && b.type !== 'prompt') {
        lines.push('', b.content);
      }
      lines.push('');
    });

    return lines.join('\n').trim() + '\n';
  }

  // ============================================================================
  // CONTROL DE SERMÓN ACTIVO EN MEMORIA
  // ============================================================================
  function setCurrentSermon(sermonObj, meta) {
    state.currentSermon = sermonObj ? normalizeSermon(sermonObj) : null;
    if (meta && meta.path !== undefined) state.currentSermonPath = meta.path;
    if (meta && meta.sha !== undefined) state.currentSermonSha = meta.sha;
    state.dirtySermon = Boolean(meta && meta.dirty);
    emitChange('current-sermon-changed', { id: state.currentSermon ? state.currentSermon.id : null, dirty: state.dirtySermon });
    return state.currentSermon ? deepClone(state.currentSermon) : null;
  }

  function getStateSnapshot() {
    return {
      version: VERSION,
      env: deepClone(state.env),
      sermonsCount: state.sermonsIndex.length,
      series: deepClone(state.series),
      currentSermon: deepClone(state.currentSermon),
      currentSermonPath: state.currentSermonPath,
      currentSermonSha: state.currentSermonSha,
      dirtySermon: state.dirtySermon,
      templatesCount: state.templates.length,
      vaultNotesCount: (state.vault && Array.isArray(state.vault.notes)) ? state.vault.notes.length : 0
    };
  }

  // ============================================================================
  // API PÚBLICA
  // ============================================================================
  global.EBISermonStore = Object.freeze({
    VERSION,
    SCHEMA_SERMON,
    SCHEMA_VAULT,
    BLOCK_TYPES,
    SERMON_STATUSES,
    VAULT_CATEGORIES,
    DEFAULT_TEMPLATES: deepClone(DEFAULT_TEMPLATES),

    // Entorno y eventos
    detectMode,
    subscribe,
    getStateSnapshot,

    // Constructores, normalización y puente de Mesa
    createBlock,
    createEmptySermon,
    createSermonFromTemplate,
    normalizeSermon,
    estimateSermonTime,
    setCurrentSermon,
    createEmptyVaultNote,
    normalizeVaultNote,
    buildBlockFromWorkbenchItem,

    // Filtros locales
    filterSermonIndex,
    filterVaultNotes,

    // Sermones (Coolify/GitHub + local)
    listSermons,
    getSermon,
    saveSermon,
    deleteSermon,
    getTemplates,
    saveTemplates,
    listServerDrafts,
    getServerDraft,
    deleteServerDraft,

    // Bóveda pastoral (Coolify/GitHub + local)
    getNotesIndex,
    getNotesVault,
    saveVaultNote,
    deleteVaultNote,
    replaceNotesVault,
    getNotesServerDraft,

    // Archivos .json locales (fallback y respaldo)
    exportSermonJson,
    importSermonJsonFile,
    exportVaultJson,
    importVaultJsonFile,
    pickJsonFile,

    // Entregables homiléticos
    buildOutline,
    buildHandout,
    buildSlidesData,
    buildSermonMarkdown
  });
})(typeof window !== 'undefined' ? window : globalThis);
