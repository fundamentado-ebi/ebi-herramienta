// ============================================================================
// PASO 6 DE LA MESA DE TRABAJO: COMPENDIO MAESTRO Y BOSQUEJO (MY BIBLE & SAVOR)
// Reúne automáticamente en una sola vista los hallazgos de los 5 módulos:
//   1. Morfología (9 Colores) · 2. Markup (7 Lentes) · 3. Fraseo DIALS
//   4. Arqueo / Arcing        · 5. Diagramming (Reed-Kellogg)
// + Cierre Inductivo Editable (Pasos 6 y 7 del Curso EBI):
//   Paráfrasis Personal · Saborear (Cabeza/Corazón/Manos) · Bosquejo · My Bible
// + Exportación Académica: PDF A4 Multipágina (sin cortes de texto), PDF Vectorial,
//   HTML Autónomo, Markdown/Word, JSON y envío integral al Asistente IA.
// ============================================================================
window.CompendiumStudio = (function () {
  const STORAGE_KEY = 'ebi_compendium_studio_v1';

  const DEFAULT_9_COLORS = [
    { id: 'sustantivo', label: 'Sustantivos', hex: '#dc3545' },
    { id: 'verbo', label: 'Verbos', hex: '#28a745' },
    { id: 'pronombre', label: 'Pronombres', hex: '#6f42c1' },
    { id: 'determinante', label: 'Artículos / Det.', hex: '#fd7e14' },
    { id: 'genitivo', label: 'Genitivos', hex: '#007bff' },
    { id: 'preposicion', label: 'Preposiciones', hex: '#eab308' },
    { id: 'adjetivo', label: 'Adjetivos', hex: '#e91e63' },
    { id: 'adverbio', label: 'Adverbios / Conj.', hex: '#6c757d' },
    { id: 'secundario', label: 'Secundarios', hex: '#b19cd9' }
  ];

  let exportMenuOpen = false;
  let exportBusy = false;
  let statusNotice = null; // { tone: 'ok'|'info', text: string }

  let state = {
    passageRef: '',
    customTitle: '',
    paraphrase: '',
    savor: { head: '', heart: '', hands: '' },
    outline: {
      thesis: '',
      points: [] // { id, title, ref, detail, application }
    },
    myBibleNotes: '',
    generalNotes: '',
    include: {
      coherence: true,
      morphology: true,
      markup: true,
      phrasing: true,
      arcing: true,
      diagramming: true,
      paraphrase: true,
      savor: true,
      outline: true,
      myBible: true
    },
    openSections: {
      morphology: true,
      markup: true,
      phrasing: true,
      arcing: true,
      diagramming: true
    }
  };

  function getRootEl() {
    return document.getElementById('compendiumStudioMount');
  }

  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderRich(s) {
    if (window.EBIRichNotes && typeof window.EBIRichNotes.renderMarkdownHtml === 'function') {
      return window.EBIRichNotes.renderMarkdownHtml(s);
    }
    return esc(s);
  }

  function uid(p) {
    return (p || 'pt') + '_' + Math.random().toString(36).slice(2, 9);
  }

  function loadStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p === 'object') {
          state = Object.assign(state, p);
          if (!state.savor) state.savor = { head: '', heart: '', hands: '' };
          if (!state.outline) state.outline = { thesis: '', points: [] };
          if (!Array.isArray(state.outline.points)) state.outline.points = [];
          if (!state.include) {
            state.include = { coherence: true, morphology: true, markup: true, phrasing: true, arcing: true, diagramming: true, paraphrase: true, savor: true, outline: true, myBible: true };
          }
          if (!state.openSections) {
            state.openSections = { morphology: true, markup: true, phrasing: true, arcing: true, diagramming: true };
          }
        }
      }
    } catch (e) {}
  }

  function saveStorage() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
  }

  function getColorPalette() {
    const customMap = (typeof window.getExegesisColorMap === 'function') ? window.getExegesisColorMap() : null;
    return DEFAULT_9_COLORS.map(c => ({
      id: c.id,
      label: c.label,
      hex: (customMap && customMap[c.id] && customMap[c.id].hex) ? customMap[c.id].hex : c.hex
    }));
  }

  function safeReadModule(getter, lsKey) {
    try {
      const live = getter();
      if (live && typeof live === 'object') return live;
    } catch (e) {}
    try {
      const raw = localStorage.getItem(lsKey);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return null;
  }

  // Recolecta en vivo el estado completo de los 5 módulos de análisis
  function gatherLiveData() {
    const mp = safeReadModule(() => window.MorphologyStudio?.getState?.(), 'ebi_morphology_studio_v1');
    const mk = safeReadModule(() => window.MarkupStudio?.getState?.(), 'ebi_markup_studio_v1');
    const ph = safeReadModule(() => window.PhrasingStudio?.getState?.(), 'biblearc_phrasing_studio_v3');
    const ar = safeReadModule(() => window.ArcingStudio?.getState?.(), 'ebi_arcing_studio_v1');
    const dg = safeReadModule(() => window.DiagrammingStudio?.getState?.(), 'ebi_diagramming_studio_v1');
    const shared = window.EBIWorkspaceBridge?.getShared ? window.EBIWorkspaceBridge.getShared() : null;

    const cleanRef = (r) => (r && !/sin pasaje/i.test(r)) ? r : '';
    const effectiveRef =
      cleanRef(state.passageRef) ||
      cleanRef(shared && shared.ref) ||
      cleanRef(mk && mk.passageRef) ||
      cleanRef(mp && mp.passageRef) ||
      cleanRef(ph && ph.passageRef) ||
      cleanRef(ar && ar.passageRef) ||
      cleanRef(dg && dg.passageRef) ||
      'Estudio Bíblico Inductivo';

    const effectiveRawText =
      (shared && shared.rawText) ||
      (mk && mk.rawText) ||
      (mp && mp.rawText) ||
      (ph && ph.rawText) ||
      (ar && ar.rawText) ||
      (dg && dg.rawText) ||
      '';

    const mpColorsCount = mp && mp.wordColors ? Object.keys(mp.wordColors).length : 0;
    const mpHasWork = Boolean(mp && (mpColorsCount > 0 || (mp.manualNotes && mp.manualNotes.length) || (mp.summaryNote && mp.summaryNote.trim())));

    const mkMarksCount = mk && mk.marks ? Object.keys(mk.marks).length : 0;
    const mkFindingsCount = mk && Array.isArray(mk.findings) ? mk.findings.length : 0;
    const mkQuestionsCount = mk && Array.isArray(mk.questions) ? mk.questions.length : 0;
    const mkHasWork = Boolean(mk && (mkMarksCount > 0 || mkFindingsCount > 0 || mkQuestionsCount > 0 || (mk.coreIssue && mk.coreIssue.trim())));

    const phLines = (ph && Array.isArray(ph.lines)) ? ph.lines : [];
    const phTypedCount = phLines.filter(l => l.type).length;
    const phRelsCount = phLines.filter(l => l.rel || l.genRel).length;
    const phHasWork = Boolean(phLines.length > 0 && (phTypedCount > 0 || phRelsCount > 0 || phLines.length > 1 || (ph.savor && (ph.savor.mainIdea || ph.savor.head))));

    const arProps = (ar && Array.isArray(ar.propositions)) ? ar.propositions : [];
    const arArcs = (ar && Array.isArray(ar.arcs)) ? ar.arcs : [];
    const arHasWork = Boolean(arProps.length > 0 && (arArcs.length > 0 || (ar.mainSummary && ar.mainSummary.trim())));

    const dgNodes = (dg && Array.isArray(dg.nodes)) ? dg.nodes : [];
    const dgHasWork = Boolean(dgNodes.length > 0 || (dg && dg.summaryNote && dg.summaryNote.trim()));

    return {
      effectiveRef,
      effectiveRawText,
      mp, mk, ph, ar, dg, shared,
      stats: {
        mp: { active: mpHasWork, colors: mpColorsCount, manual: mp?.manualNotes?.length || 0 },
        mk: { active: mkHasWork, marks: mkMarksCount, findings: mkFindingsCount, questions: mkQuestionsCount },
        ph: { active: phHasWork, lines: phLines.length, typed: phTypedCount, rels: phRelsCount },
        ar: { active: arHasWork, props: arProps.length, arcs: arArcs.length },
        dg: { active: dgHasWork, nodes: dgNodes.length }
      }
    };
  }

  function getDiagramSvgMarkup(dg) {
    // 1. Si el SVG ya está renderizado en el DOM de Diagramming, clonarlo limpio
    const liveSvg = document.querySelector('#dg-canvas-shell svg');
    if (liveSvg && dg && Array.isArray(dg.nodes) && dg.nodes.length > 0) {
      const clone = liveSvg.cloneNode(true);
      clone.removeAttribute('id');
      clone.style.maxWidth = '100%';
      clone.style.height = 'auto';
      clone.style.background = '#ffffff';
      return clone.outerHTML;
    }
    return '';
  }

  // ==========================================================================
  // ACCIONES DE SINCRONIZACIÓN Y EDICIÓN DEL COMPENDIO
  // ==========================================================================
  function loadExternalPassage(payload) {
    if (!payload) return;
    if (payload.ref) state.passageRef = payload.ref;
    saveStorage();
    render();
  }

  function syncSavorFromDials() {
    const live = gatherLiveData();
    const s = live.ph && live.ph.savor ? live.ph.savor : null;
    if (!s || (!s.head && !s.heart && !s.hands && !s.mainIdea)) {
      statusNotice = { tone: 'info', text: 'Aún no hay apuntes de Saborear (Pase 5) en Fraseo DIALS. Puedes escribirlos directamente aquí.' };
      render();
      return;
    }
    if (s.head) state.savor.head = s.head;
    if (s.heart) state.savor.heart = s.heart;
    if (s.hands) state.savor.hands = s.hands;
    if (s.mainIdea && !state.outline.thesis) state.outline.thesis = s.mainIdea;
    statusNotice = { tone: 'ok', text: '🔥 Saborear (Cabeza, Corazón y Manos) sincronizado desde Fraseo DIALS.' };
    saveStorage();
    render();
  }

  function autoDraftOutlineFromModules() {
    const live = gatherLiveData();
    const pts = [];

    // 1. Proposición / Tesis central desde Arcing, DIALS o Markup
    if (!state.outline.thesis.trim()) {
      state.outline.thesis =
        (live.ar && live.ar.mainSummary && live.ar.mainSummary.trim()) ||
        (live.ph && live.ph.savor && live.ph.savor.mainIdea && live.ph.savor.mainIdea.trim()) ||
        (live.mk && live.mk.coreIssue && live.mk.coreIssue.trim()) ||
        '';
    }

    // 2. Extraer puntos principales desde DIALS (líneas nivel 0) o Arcing (proposiciones ganadoras / bloques) o Markup (transiciones)
    const mainDials = (live.ph && Array.isArray(live.ph.lines))
      ? live.ph.lines.filter(l => (l.indent || 0) === 0 && l.text && l.text.trim())
      : [];

    if (mainDials.length >= 2) {
      mainDials.slice(0, 6).forEach((ln, idx) => {
        const subLines = live.ph.lines
          .filter(sub => sub.anchorId === ln.id)
          .map(sub => `• ${sub.text}${sub.rel ? ` (${sub.rel})` : ''}`)
          .join('\n');
        pts.push({
          id: uid('op'),
          title: `Punto ${idx + 1}: ${ln.text.slice(0, 85)}`,
          ref: `v.${ln.verse || ''}`,
          detail: subLines || ln.text,
          application: ''
        });
      });
    } else if (live.ar && Array.isArray(live.ar.propositions) && live.ar.propositions.length) {
      live.ar.propositions.slice(0, 5).forEach((p, idx) => {
        pts.push({
          id: uid('op'),
          title: `Punto ${idx + 1} (${p.label}): ${String(p.text || '').slice(0, 85)}`,
          ref: `v.${p.verse || ''}`,
          detail: p.text || '',
          application: ''
        });
      });
    } else if (live.mk && Array.isArray(live.mk.findings)) {
      const trs = live.mk.findings.filter(f => f.lensId === 'transitions' && (f.text || f.note));
      trs.slice(0, 5).forEach((f, idx) => {
        pts.push({
          id: uid('op'),
          title: `Movimiento ${idx + 1}: ${f.text || f.category || 'Transición'}`,
          ref: f.verse ? `v.${f.verse}` : '',
          detail: f.note || '',
          application: ''
        });
      });
    }

    if (!pts.length) {
      pts.push(
        { id: uid('op'), title: '1. Contexto y Afirmación Central', ref: '', detail: '', application: '' },
        { id: uid('op'), title: '2. Desarrollo Teológico del Pasaje', ref: '', detail: '', application: '' },
        { id: uid('op'), title: '3. Respuesta de Fe y Obediencia', ref: '', detail: '', application: '' }
      );
    }

    state.outline.points = pts;
    statusNotice = { tone: 'ok', text: `🪄 Bosquejo pre-llenado con ${pts.length} punto(s) a partir de tus módulos de estudio.` };
    saveStorage();
    render();
  }

  function addOutlinePoint() {
    state.outline.points.push({
      id: uid('op'),
      title: `Punto ${state.outline.points.length + 1}: `,
      ref: '',
      detail: '',
      application: ''
    });
    saveStorage();
    render();
  }

  function updateOutlinePoint(id, field, value) {
    const p = state.outline.points.find(x => x.id === id);
    if (!p) return;
    p[field] = value;
    saveStorage();
  }

  function deleteOutlinePoint(id) {
    state.outline.points = state.outline.points.filter(x => x.id !== id);
    saveStorage();
    render();
  }

  function moveOutlinePoint(id, dir) {
    const i = state.outline.points.findIndex(x => x.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= state.outline.points.length) return;
    const tmp = state.outline.points[i];
    state.outline.points[i] = state.outline.points[j];
    state.outline.points[j] = tmp;
    saveStorage();
    render();
  }

  function setField(path, val) {
    if (path === 'customTitle') state.customTitle = val;
    else if (path === 'paraphrase') state.paraphrase = val;
    else if (path === 'myBibleNotes') state.myBibleNotes = val;
    else if (path === 'generalNotes') state.generalNotes = val;
    else if (path === 'outline.thesis') state.outline.thesis = val;
    else if (path.startsWith('savor.')) {
      const k = path.split('.')[1];
      state.savor[k] = val;
      // Sincronizar también de regreso a DIALS si tiene el mismo pasaje
      if (window.PhrasingStudio?.setSavorField) {
        try { window.PhrasingStudio.setSavorField(k, val); } catch (e) {}
      }
    }
    saveStorage();
  }

  function toggleInclude(key, checked) {
    state.include[key] = !!checked;
    saveStorage();
    render();
  }

  function toggleOpenSection(key) {
    state.openSections[key] = !state.openSections[key];
    saveStorage();
    render();
  }

  function resetModule() {
    state.passageRef = '';
    state.customTitle = '';
    state.paraphrase = '';
    state.savor = { head: '', heart: '', hands: '' };
    state.outline = { thesis: '', points: [] };
    state.myBibleNotes = '';
    state.generalNotes = '';
    statusNotice = null;
    saveStorage();
    render();
  }

  // ==========================================================================
  // GENERACIÓN DEL COMPENDIO EN TEXTO / MARKDOWN Y CONEXIÓN CON ASISTENTE IA
  // ==========================================================================
  function buildPlainMarkdownReport() {
    const live = gatherLiveData();
    const title = (state.customTitle || '').trim() || `Compendio Exegético: ${live.effectiveRef}`;
    const lines = [
      `# ${title}`,
      `Pasaje: ${live.effectiveRef}`,
      `Fecha: ${new Date().toLocaleDateString()}`,
      ''
    ];

    if (live.effectiveRawText) {
      lines.push('## Texto Bíblico Estudiado', live.effectiveRawText.trim(), '');
    }

    // Tablero de coherencia
    const coreIssue = live.mk?.coreIssue?.trim() || '';
    const mainIdea = live.ph?.savor?.mainIdea?.trim() || '';
    const arcMain = live.ar?.mainSummary?.trim() || '';
    const dgNote = live.dg?.summaryNote?.trim() || '';
    const mpNote = live.mp?.summaryNote?.trim() || '';

    if (state.include.coherence && (coreIssue || mainIdea || arcMain || dgNote || mpNote)) {
      lines.push('## Resumen de Coherencia Exegética');
      if (coreIssue) lines.push(`- **Asunto Central (Markup):** ${coreIssue}`);
      if (mainIdea) lines.push(`- **Idea Principal (DIALS):** ${mainIdea}`);
      if (arcMain) lines.push(`- **Punto Principal del Argumento (Arcing):** ${arcMain}`);
      if (mpNote) lines.push(`- **Síntesis Gramatical Inicial (Morfología):** ${mpNote}`);
      if (dgNote) lines.push(`- **Síntesis Sintáctica (Diagramming):** ${dgNote}`);
      lines.push('');
    }

    // 1. Morfología
    if (state.include.morphology && live.stats.mp.active) {
      lines.push('## 1. Morfología (9 Colores Gramaticales)');
      const pal = getColorPalette();
      const grouped = new Map();
      pal.forEach(c => grouped.set(c.id, []));
      (live.mp.verses || []).forEach((v, vIdx) => {
        const words = String(v.text || '').trim().split(/\s+/).filter(Boolean);
        words.forEach((rw, wIdx) => {
          const mk = live.mp.wordColors?.[`${vIdx}:${wIdx}`];
          if (mk && grouped.has(mk.catId)) {
            grouped.get(mk.catId).push(`${rw.replace(/^[,.;:!?«"“‘'(\[]+|[,.;:!?»"”’')\]]+$/g, '')} (v.${v.verse})`);
          }
        });
      });
      pal.forEach(c => {
        const arr = grouped.get(c.id) || [];
        if (arr.length) lines.push(`- **${c.label} (${arr.length}):** ${arr.join(', ')}`);
      });
      (live.mp.manualNotes || []).forEach(m => {
        if (m.word || m.note) lines.push(`- Apunte [v.${m.verse || ''}] «${m.word || ''}»: ${m.note || ''}`);
      });
      if (mpNote) lines.push(`- **Síntesis:** ${mpNote}`);
      lines.push('');
    }

    // 2. Markup (7 Lentes)
    if (state.include.markup && live.stats.mk.active) {
      lines.push('## 2. Estudio Markup (Los 7 Lentes)');
      const MK = window.MARKUP_KNOWLEDGE;
      if (live.mk.contextBefore) lines.push(`- **Contexto Precedente:** ${live.mk.contextBefore}`);
      if (live.mk.contextAfter) lines.push(`- **Contexto Posterior:** ${live.mk.contextAfter}`);
      if (coreIssue) lines.push(`- **Asunto Central (Core Issue):** ${coreIssue}`);
      const lenses = MK ? MK.LENSES : [];
      lenses.forEach(l => {
        const fds = (live.mk.findings || []).filter(f => f.lensId === l.id && (f.text || f.note || f.pairText));
        const lNote = (live.mk.lensNotes && live.mk.lensNotes[l.id] || '').trim();
        if (l.id === 'questions' && (live.mk.questions || []).length) {
          lines.push(`### ${l.shortTitle}`);
          live.mk.questions.forEach((q, i) => {
            lines.push(`${i + 1}. [v.${q.verse || ''}] (${q.qType || ''}) ${q.text}${q.answer ? ` → Resp: ${q.answer}` : ''}`);
          });
        } else if (fds.length || lNote) {
          lines.push(`### ${l.shortTitle}`);
          fds.forEach(f => {
            const tm = MK ? MK.getTagMeta(f.tagId) : null;
            const pair = f.pairText ? ` ${f.tagId === 'att_simile' ? '≈' : '↔'} «${f.pairText}»` : '';
            const cat = f.category ? ` [${f.category}]` : '';
            lines.push(`- [v.${f.verse || ''}] ${tm ? tm.label : f.tagId}${cat}: «${f.text || ''}»${pair}${f.note ? ` — ${f.note}` : ''}`);
          });
          if (lNote) lines.push(`- *Cuaderno:* ${lNote}`);
        }
      });
      lines.push('');
    }

    // 3. Fraseo DIALS
    if (state.include.phrasing && live.stats.ph.active) {
      lines.push('## 3. Fraseo DIALS (Árbol de Frases y Relaciones)');
      const PK = window.PHRASING_KNOWLEDGE;
      (live.ph.lines || []).forEach(ln => {
        const indent = '  '.repeat(ln.indent || 0);
        const pt = PK && PK.getPhraseType ? PK.getPhraseType(ln.type) : null;
        const rel = PK && PK.getRelationship ? PK.getRelationship(ln.rel) : null;
        const gen = PK && PK.getGenitive ? PK.getGenitive(ln.genRel) : null;
        const meta = [
          pt ? pt.es : (ln.type || ''),
          ln.type === 'Genitive' && gen ? `Gen: ${gen.es}` : (rel ? rel.es : (ln.rel || ''))
        ].filter(Boolean).join(' · ');
        lines.push(`${indent}- [v.${ln.verse}] ${ln.text}${meta ? `  [${meta}]` : ''}`);
        if (ln.wordMarks) {
          Object.entries(ln.wordMarks).forEach(([wi, m]) => {
            if (m && m.note) {
              const w = String(ln.text || '').trim().split(/\s+/)[Number(wi)] || '';
              lines.push(`${indent}    *Nota sobre «${w}»:* ${m.note}`);
            }
          });
        }
      });
      lines.push('');
    }

    // 4. Arcing
    if (state.include.arcing && live.stats.ar.active) {
      lines.push('## 4. Arqueo / Arcing (Lógica del Discurso)');
      const AK = window.ARCING_KNOWLEDGE;
      (live.ar.propositions || []).forEach(p => {
        lines.push(`- **${p.label}** (v.${p.verse}): ${p.text}`);
      });
      if ((live.ar.arcs || []).length) {
        lines.push('### Arcos Lógicos');
        live.ar.arcs.forEach(a => {
          const r = AK && AK.getRelation ? AK.getRelation(a.relId) : null;
          const pA = live.ar.propositions[a.startIdx]?.label || a.startIdx;
          const pS = live.ar.propositions[a.splitIdx]?.label || a.splitIdx;
          const pB = live.ar.propositions[a.endIdx]?.label || a.endIdx;
          const top = a.startIdx === a.splitIdx ? pA : `${pA}–${pS}`;
          const bot = (a.splitIdx + 1) === a.endIdx ? pB : `${live.ar.propositions[a.splitIdx + 1]?.label || ''}–${pB}`;
          lines.push(`- (${top}) ⌒ (${bot}): **${r ? `${r.code} — ${r.es}` : a.relId}**${a.note ? ` (${a.note})` : ''}`);
        });
      }
      if (arcMain) lines.push(`- **Punto Principal:** ${arcMain}`);
      if (live.ar.application) lines.push(`- **Aplicación (Arcing):** ${live.ar.application}`);
      lines.push('');
    }

    // 5. Diagramming
    if (state.include.diagramming && live.stats.dg.active) {
      lines.push('## 5. Diagramming (Sintaxis Reed-Kellogg)');
      lines.push(`- Piezas diagramadas: ${live.stats.dg.nodes}`);
      if (dgNote) lines.push(`- **Síntesis Gramatical:** ${dgNote}`);
      lines.push('');
    }

    // 6. Cierre Inductivo (Paráfrasis, Saborear, Bosquejo, My Bible)
    if (state.include.paraphrase && state.paraphrase.trim()) {
      lines.push('## ✍️ Mi Paráfrasis Personal', state.paraphrase.trim(), '');
    }
    if (state.include.savor && (state.savor.head || state.savor.heart || state.savor.hands)) {
      lines.push('## 🔥 Saborear (Savor)');
      if (state.savor.head) lines.push(`- **🧠 Cabeza (Verdad):** ${state.savor.head}`);
      if (state.savor.heart) lines.push(`- **❤️ Corazón (Adoración/Afecto):** ${state.savor.heart}`);
      if (state.savor.hands) lines.push(`- **🤲 Manos (Obediencia):** ${state.savor.hands}`);
      lines.push('');
    }
    if (state.include.outline && (state.outline.thesis || state.outline.points.length)) {
      lines.push('## 🎤 Bosquejo de Enseñanza / Predicación');
      if (state.outline.thesis) lines.push(`**Tesis / Proposición Central:** ${state.outline.thesis}`, '');
      state.outline.points.forEach((p, idx) => {
        lines.push(`### ${p.title || `Punto ${idx + 1}`}${p.ref ? ` (${p.ref})` : ''}`);
        if (p.detail) lines.push(p.detail);
        if (p.application) lines.push(`*Aplicación:* ${p.application}`);
        lines.push('');
      });
    }
    if (state.include.myBible && state.myBibleNotes.trim()) {
      lines.push('## 📖 Notas Permanentes para My Bible', state.myBibleNotes.trim(), '');
    }
    if (state.generalNotes.trim()) {
      lines.push('## 📝 Notas Adicionales / Bibliografía', state.generalNotes.trim(), '');
    }

    return lines.join('\n');
  }

  function copyMarkdownReport() {
    const md = buildPlainMarkdownReport();
    navigator.clipboard?.writeText(md)
      .then(() => {
        if (window.EBIWorkspaceBridge?.showToast) window.EBIWorkspaceBridge.showToast('📋 Compendio completo copiado al portapapeles (listo para Word / Notion)');
      })
      .catch(() => alert(md.slice(0, 1800)));
  }

  function sendCompendiumToAiAssistant() {
    const md = buildPlainMarkdownReport();
    const promptPrefix =
      'ACTÚA COMO MI TUTOR EXEGÉTICO DOCTORAL (Método John Piper & Biblearc). ' +
      'He completado mi propio estudio inductivo en los módulos de la Mesa de Trabajo. ' +
      'Por favor: 1) Audita la coherencia entre mi Asunto Central, Fraseo DIALS, Arcing y Doctrina; ' +
      '2) Señala aciertos y posibles matices o correcciones ancladas al texto original; ' +
      '3) Sugiere 2–3 preguntas profundas de reflexión y mejoras para mi Bosquejo y Aplicación.\n\n' +
      '=== MI COMPENDIO EXEGÉTICO ===\n\n';
    const aiInput = document.getElementById('aiInput');
    if (aiInput) {
      aiInput.value = promptPrefix + md;
      aiInput.focus();
    }
    if (typeof window.goToShortcut === 'function') window.goToShortcut('mesaInteractiva', 'mesa-ai');
    if (window.EBIWorkspaceBridge?.showToast) {
      window.EBIWorkspaceBridge.showToast('🧠 Compendio completo enviado al Asistente Exegético IA');
    }
  }

  function exportJson() {
    const live = gatherLiveData();
    const payload = {
      schema: 'ebi-compendium-v1',
      savedAt: new Date().toISOString(),
      passageRef: live.effectiveRef,
      compendium: state
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `compendio_${live.effectiveRef.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ==========================================================================
  // CONSTRUCCIÓN DE BLOQUES HTML LIMPIOS PARA PDF MULTIPÁGINA / IMPRESIÓN / HTML
  // ==========================================================================
  function buildPrintableBlocks(live) {
    const blocks = [];
    const title = (state.customTitle || '').trim() || `Compendio Exegético Completo`;

    // Bloque 0: Portada / Encabezado Académico
    blocks.push(`
      <div class="cp-pdf-block" style="border-bottom:2.5px solid #1e3c72;padding-bottom:12px;margin-bottom:16px;">
        <div style="font-size:11px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;color:#1d4ed8;">
          Estudio Bíblico Inductivo · Método John Piper &amp; Biblearc · Compendio Final
        </div>
        <h1 style="margin:5px 0 4px;font-size:22px;color:#0f172a;">📖 ${esc(title)}</h1>
        <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;font-size:12.5px;color:#475569;">
          <span><strong>Pasaje:</strong> ${esc(live.effectiveRef)}</span>
          <span><strong>Fecha:</strong> ${esc(new Date().toLocaleDateString())}</span>
        </div>
      </div>
    `);

    // Bloque 1: Coherencia Exegética
    const coreIssue = live.mk?.coreIssue?.trim() || '';
    const mainIdea = live.ph?.savor?.mainIdea?.trim() || '';
    const arcMain = live.ar?.mainSummary?.trim() || '';
    const dgNote = live.dg?.summaryNote?.trim() || '';
    const mpNote = live.mp?.summaryNote?.trim() || '';

    if (state.include.coherence && (coreIssue || mainIdea || arcMain || dgNote || mpNote)) {
      blocks.push(`
        <div class="cp-pdf-block" style="border:1.5px solid #bfdbfe;background:#f0f9ff;border-radius:10px;padding:13px 16px;margin-bottom:14px;">
          <h2 style="margin:0 0 8px;font-size:14.5px;color:#1e3c72;">🧭 Tablero de Coherencia Exegética</h2>
          ${coreIssue ? `<div style="margin-bottom:5px;font-size:12.8px;"><strong>🎯 Asunto Central (Markup):</strong> ${esc(coreIssue)}</div>` : ''}
          ${mainIdea ? `<div style="margin-bottom:5px;font-size:12.8px;"><strong>📐 Idea Principal (Fraseo DIALS):</strong> ${esc(mainIdea)}</div>` : ''}
          ${arcMain ? `<div style="margin-bottom:5px;font-size:12.8px;"><strong>🏹 Punto Principal del Argumento (Arcing):</strong> ${esc(arcMain)}</div>` : ''}
          ${mpNote ? `<div style="margin-bottom:5px;font-size:12.8px;"><strong>🎨 Síntesis Gramatical (Morfología):</strong><div style="margin-top:3px;">${renderRich(mpNote)}</div></div>` : ''}
          ${dgNote ? `<div style="font-size:12.8px;"><strong>🔬 Síntesis Sintáctica (Diagramming):</strong> ${esc(dgNote)}</div>` : ''}
        </div>
      `);
    }

    // Bloque 2: 1. Morfología (9 Colores)
    if (state.include.morphology && live.stats.mp.active) {
      const pal = getColorPalette();
      const byId = {};
      pal.forEach(c => { byId[c.id] = c; });
      const versesHtml = (live.mp.verses || []).map((v, vIdx) => {
        const words = String(v.text || '').trim().split(/\s+/).filter(Boolean);
        const wHtml = words.map((rw, wIdx) => {
          const mk = live.mp.wordColors?.[`${vIdx}:${wIdx}`];
          const cat = mk ? byId[mk.catId] : null;
          if (!cat) return `<span>${esc(rw)}</span>`;
          const darkTxt = cat.hex.toLowerCase() === '#eab308' || cat.hex.toLowerCase() === '#ffc107';
          return `<span style="background:${cat.hex};color:${darkTxt ? '#0f172a' : '#fff'};padding:1px 4px;border-radius:3px;font-weight:700;">${esc(rw)}</span>`;
        }).join(' ');
        return `<div style="margin-bottom:6px;font-size:13.5px;line-height:1.9;"><strong style="color:#1e3c72;margin-right:5px;">v.${esc(v.verse)}</strong>${wHtml}</div>`;
      }).join('');

      const grouped = new Map();
      pal.forEach(c => grouped.set(c.id, []));
      (live.mp.verses || []).forEach((v, vIdx) => {
        String(v.text || '').trim().split(/\s+/).filter(Boolean).forEach((rw, wIdx) => {
          const mk = live.mp.wordColors?.[`${vIdx}:${wIdx}`];
          if (mk && grouped.has(mk.catId)) {
            grouped.get(mk.catId).push(`${rw.replace(/^[,.;:!?«"“‘'(\[]+|[,.;:!?»"”’')\]]+$/g, '')} (v.${v.verse})`);
          }
        });
      });

      const catRows = pal.map(c => {
        const arr = grouped.get(c.id) || [];
        if (!arr.length) return '';
        return `<div style="padding:5px 9px;border-left:4px solid ${c.hex};background:#f8fafc;border-radius:5px;font-size:12px;">
          <strong style="color:${c.hex};">${esc(c.label)} (${arr.length}):</strong> ${esc(arr.join(', '))}
        </div>`;
      }).filter(Boolean).join('');

      blocks.push(`
        <div class="cp-pdf-block" style="border:1px solid #cbd5e1;border-radius:10px;padding:13px 16px;margin-bottom:14px;">
          <h2 style="margin:0 0 8px;font-size:14.5px;color:#1e3c72;">🎨 1. Morfología (Los 9 Colores Gramaticales)</h2>
          <div style="margin-bottom:10px;">${versesHtml}</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">${catRows}</div>
          ${(live.mp.manualNotes || []).length ? `
            <div style="margin-top:9px;font-size:12px;">
              <strong>Apuntes morfológicos manuales:</strong>
              ${live.mp.manualNotes.map(m => `<div style="margin-top:3px;">• [v.${esc(m.verse)}] <strong>«${esc(m.word)}»</strong>: ${esc(m.note)}</div>`).join('')}
            </div>
          ` : ''}
        </div>
      `);
    }

    // Bloque 3: 2. Estudio Markup (7 Lentes)
    if (state.include.markup && live.stats.mk.active) {
      const MK = window.MARKUP_KNOWLEDGE;
      const lenses = MK ? MK.LENSES : [];
      const lensBlocksHtml = lenses.map(l => {
        const fds = (live.mk.findings || []).filter(f => f.lensId === l.id && (f.text || f.note || f.pairText));
        const lNote = (live.mk.lensNotes && live.mk.lensNotes[l.id] || '').trim();
        if (l.id === 'questions' && (live.mk.questions || []).length) {
          return `
            <div style="margin-bottom:8px;padding:8px 10px;border-left:4px solid ${l.color};background:#f8fafc;border-radius:6px;">
              <strong style="font-size:12.5px;color:${l.color};">${l.icon} ${esc(l.shortTitle)} (${live.mk.questions.length})</strong>
              ${live.mk.questions.map((q, i) => `<div style="font-size:12px;margin-top:4px;"><strong>P${i + 1} [v.${esc(q.verse)}]:</strong> ${esc(q.text)}${q.answer ? ` <span style="color:#15803d;">→ ${esc(q.answer)}</span>` : ''}</div>`).join('')}
            </div>
          `;
        }
        if (!fds.length && !lNote) return '';
        return `
          <div style="margin-bottom:8px;padding:8px 10px;border-left:4px solid ${l.color};background:#f8fafc;border-radius:6px;">
            <strong style="font-size:12.5px;color:${l.color};">${l.icon} ${esc(l.shortTitle)} (${fds.length})</strong>
            ${fds.map(f => {
              const tm = MK ? MK.getTagMeta(f.tagId) : null;
              const pair = f.pairText ? ` ${f.tagId === 'att_simile' ? '≈' : '↔'} «${esc(f.pairText)}»` : '';
              const cat = f.category ? ` <em>[${esc(f.category)}]</em>` : '';
              return `<div style="font-size:12px;margin-top:3px;">• <strong>[v.${esc(f.verse)}] ${esc(tm ? tm.label : f.tagId)}</strong>${cat}: «${esc(f.text)}»${pair}${f.note ? ` — ${esc(f.note)}` : ''}</div>`;
            }).join('')}
            ${lNote ? `<div style="font-size:11.8px;color:#475569;margin-top:4px;"><em>Cuaderno:</em> ${renderRich(lNote)}</div>` : ''}
          </div>
        `;
      }).filter(Boolean).join('');

      blocks.push(`
        <div class="cp-pdf-block" style="border:1px solid #cbd5e1;border-radius:10px;padding:13px 16px;margin-bottom:14px;">
          <h2 style="margin:0 0 8px;font-size:14.5px;color:#1e3c72;">🔭 2. Estudio Markup (Los 7 Lentes)</h2>
          ${live.mk.contextBefore ? `<div style="font-size:12px;margin-bottom:5px;"><strong>⬅ Contexto Precedente:</strong> ${esc(live.mk.contextBefore)}</div>` : ''}
          ${live.mk.contextAfter ? `<div style="font-size:12px;margin-bottom:8px;"><strong>➡ Contexto Posterior:</strong> ${esc(live.mk.contextAfter)}</div>` : ''}
          ${lensBlocksHtml || '<div style="font-size:12px;color:#64748b;">Hallazgos marcados en el lienzo de Markup.</div>'}
        </div>
      `);
    }

    // Bloque 4: 3. Fraseo DIALS
    if (state.include.phrasing && live.stats.ph.active) {
      const PK = window.PHRASING_KNOWLEDGE;
      const rows = (live.ph.lines || []).map(ln => {
        const pt = PK && PK.getPhraseType ? PK.getPhraseType(ln.type) : null;
        const rel = PK && PK.getRelationship ? PK.getRelationship(ln.rel) : null;
        const gen = PK && PK.getGenitive ? PK.getGenitive(ln.genRel) : null;
        const pad = 10 + (ln.indent || 0) * 24;
        const badgePt = pt ? `<span style="border:1px solid ${pt.color};color:${pt.color};padding:0 5px;border-radius:4px;font-size:10.5px;font-weight:700;margin-left:6px;">${esc(pt.short || pt.es)}</span>` : '';
        const badgeRel = ln.type === 'Genitive' && gen
          ? `<span style="background:#dbeafe;color:#1d4ed8;padding:0 5px;border-radius:4px;font-size:10.5px;font-weight:700;margin-left:4px;">🟦 ${esc(gen.es.replace(/^\d+\.\s*/, ''))}</span>`
          : (rel ? `<span style="background:#fef3c7;color:#92400e;padding:0 5px;border-radius:4px;font-size:10.5px;font-weight:700;margin-left:4px;">🟨 ${esc(rel.es)}</span>` : '');
        return `<div style="padding:3px 6px 3px ${pad}px;border-bottom:1px dashed #e2e8f0;font-size:12.5px;">
          <strong style="color:#64748b;font-size:11px;margin-right:5px;">v.${esc(ln.verse)}</strong>
          <span>${esc(ln.text)}</span>${badgePt}${badgeRel}
        </div>`;
      }).join('');

      blocks.push(`
        <div class="cp-pdf-block" style="border:1px solid #cbd5e1;border-radius:10px;padding:13px 16px;margin-bottom:14px;">
          <h2 style="margin:0 0 8px;font-size:14.5px;color:#1e3c72;">📐 3. Fraseo DIALS (Estructura, 9 Tipos y Relaciones)</h2>
          ${rows}
        </div>
      `);
    }

    // Bloque 5: 4. Arqueo / Arcing
    if (state.include.arcing && live.stats.ar.active) {
      const AK = window.ARCING_KNOWLEDGE;
      const propRows = (live.ar.propositions || []).map(p =>
        `<div style="font-size:12.3px;margin-bottom:3px;"><strong>${esc(p.label)}</strong> <small style="color:#64748b;">(v.${esc(p.verse)})</small> ${esc(p.text)}</div>`
      ).join('');
      const arcRows = (live.ar.arcs || []).map(a => {
        const r = AK && AK.getRelation ? AK.getRelation(a.relId) : null;
        const pA = live.ar.propositions[a.startIdx]?.label || a.startIdx;
        const pS = live.ar.propositions[a.splitIdx]?.label || a.splitIdx;
        const pB = live.ar.propositions[a.endIdx]?.label || a.endIdx;
        const top = a.startIdx === a.splitIdx ? pA : `${pA}–${pS}`;
        const bot = (a.splitIdx + 1) === a.endIdx ? pB : `${live.ar.propositions[a.splitIdx + 1]?.label || ''}–${pB}`;
        return `<div style="font-size:12px;margin-top:3px;">• (${esc(top)}) ⌒ (${esc(bot)}): <strong style="color:#1e3c72;">${esc(r ? `${r.code} — ${r.es}` : a.relId)}</strong>${a.note ? ` — ${esc(a.note)}` : ''}</div>`;
      }).join('');

      blocks.push(`
        <div class="cp-pdf-block" style="border:1px solid #cbd5e1;border-radius:10px;padding:13px 16px;margin-bottom:14px;">
          <h2 style="margin:0 0 8px;font-size:14.5px;color:#1e3c72;">🏹 4. Arqueo / Arcing (Flujo Lógico del Argumento)</h2>
          <div style="margin-bottom:8px;">${propRows}</div>
          ${arcRows ? `<div style="padding:7px 10px;background:#f8fafc;border-radius:6px;margin-bottom:7px;"><strong style="font-size:12px;">Relaciones Lógicas:</strong>${arcRows}</div>` : ''}
          ${arcMain ? `<div style="font-size:12.5px;"><strong>🎯 Punto Principal:</strong> ${esc(arcMain)}</div>` : ''}
          ${live.ar.application ? `<div style="font-size:12.2px;margin-top:4px;"><strong>🤲 Aplicación:</strong> ${esc(live.ar.application)}</div>` : ''}
        </div>
      `);
    }

    // Bloque 6: 5. Diagramming
    if (state.include.diagramming && live.stats.dg.active) {
      const svgMarkup = getDiagramSvgMarkup(live.dg);
      blocks.push(`
        <div class="cp-pdf-block" style="border:1px solid #cbd5e1;border-radius:10px;padding:13px 16px;margin-bottom:14px;">
          <h2 style="margin:0 0 8px;font-size:14.5px;color:#1e3c72;">🔬 5. Diagramming (Sintaxis Reed-Kellogg)</h2>
          ${svgMarkup ? `<div style="border:1px solid #e2e8f0;border-radius:8px;padding:8px;background:#fff;margin-bottom:8px;overflow:hidden;">${svgMarkup}</div>` : `<div style="font-size:12px;color:#64748b;margin-bottom:6px;">${live.stats.dg.nodes} piezas diagramadas.</div>`}
          ${dgNote ? `<div style="font-size:12.5px;"><strong>Síntesis Gramatical:</strong> ${esc(dgNote)}</div>` : ''}
        </div>
      `);
    }

    // Bloque 7: Paráfrasis + Saborear
    if ((state.include.paraphrase && state.paraphrase.trim()) || (state.include.savor && (state.savor.head || state.savor.heart || state.savor.hands))) {
      blocks.push(`
        <div class="cp-pdf-block" style="border:1.5px solid #fde68a;background:#fffbeb;border-radius:10px;padding:13px 16px;margin-bottom:14px;">
          ${state.include.paraphrase && state.paraphrase.trim() ? `
            <h2 style="margin:0 0 6px;font-size:14.5px;color:#92400e;">✍️ Mi Paráfrasis Personal</h2>
            <div style="margin:0 0 10px;font-size:13px;line-height:1.65;">${renderRich(state.paraphrase.trim())}</div>
          ` : ''}
          ${state.include.savor && (state.savor.head || state.savor.heart || state.savor.hands) ? `
            <h2 style="margin:0 0 6px;font-size:14.5px;color:#92400e;">🔥 Saborear (Savor)</h2>
            ${state.savor.head ? `<div style="font-size:12.5px;margin-bottom:4px;"><strong>🧠 Cabeza (Verdad):</strong> ${esc(state.savor.head)}</div>` : ''}
            ${state.savor.heart ? `<div style="font-size:12.5px;margin-bottom:4px;"><strong>❤️ Corazón (Afecto / Adoración):</strong> ${esc(state.savor.heart)}</div>` : ''}
            ${state.savor.hands ? `<div style="font-size:12.5px;"><strong>🤲 Manos (Obediencia):</strong> ${esc(state.savor.hands)}</div>` : ''}
          ` : ''}
        </div>
      `);
    }

    // Bloque 8: Bosquejo de Enseñanza + My Bible
    if ((state.include.outline && (state.outline.thesis || state.outline.points.length)) || (state.include.myBible && state.myBibleNotes.trim()) || state.generalNotes.trim()) {
      blocks.push(`
        <div class="cp-pdf-block" style="border:1.5px solid #bbf7d0;background:#f0fdf4;border-radius:10px;padding:13px 16px;margin-bottom:14px;">
          ${state.include.outline && (state.outline.thesis || state.outline.points.length) ? `
            <h2 style="margin:0 0 8px;font-size:14.5px;color:#166534;">🎤 Bosquejo de Enseñanza / Predicación</h2>
            ${state.outline.thesis ? `<div style="font-size:13px;margin-bottom:8px;padding:7px 10px;background:#ffffff;border-left:4px solid #16a34a;border-radius:5px;"><strong>Tesis Central:</strong> ${esc(state.outline.thesis)}</div>` : ''}
            ${state.outline.points.map((p, i) => `
              <div style="margin-bottom:8px;padding:7px 10px;background:#ffffff;border:1px solid #dcfce7;border-radius:6px;">
                <div style="font-weight:800;font-size:13px;color:#14532d;">${esc(p.title || `Punto ${i + 1}`)} ${p.ref ? `<span style="font-size:11.5px;color:#15803d;">(${esc(p.ref)})</span>` : ''}</div>
                ${p.detail ? `<div style="font-size:12.2px;margin-top:3px;white-space:pre-wrap;">${esc(p.detail)}</div>` : ''}
                ${p.application ? `<div style="font-size:12px;margin-top:3px;color:#0f766e;"><strong>Aplicación:</strong> ${esc(p.application)}</div>` : ''}
              </div>
            `).join('')}
          ` : ''}
          ${state.include.myBible && state.myBibleNotes.trim() ? `
            <h2 style="margin:10px 0 5px;font-size:14px;color:#166534;">📖 Notas Permanentes para My Bible</h2>
            <div style="font-size:12.5px;line-height:1.6;">${renderRich(state.myBibleNotes.trim())}</div>
          ` : ''}
          ${state.generalNotes.trim() ? `
            <h2 style="margin:10px 0 5px;font-size:13.5px;color:#334155;">📝 Notas Adicionales / Comentarios</h2>
            <div style="font-size:12.2px;line-height:1.6;">${renderRich(state.generalNotes.trim())}</div>
          ` : ''}
        </div>
      `);
    }

    return blocks;
  }

  // Exportación directa a archivo .PDF A4 multipágina (bloque por bloque para evitar cortes de texto!)
  async function exportPdfDirect(orientation) {
    if (exportBusy) return;
    const isLandscape = orientation === 'landscape';
    if (typeof window.html2canvas !== 'function' || !(window.jspdf && window.jspdf.jsPDF)) {
      exportPrintablePdfWindow();
      return;
    }

    exportBusy = true;
    render();

    const live = gatherLiveData();
    const blocks = buildPrintableBlocks(live);
    const renderWidth = isLandscape ? 1120 : 820;

    const host = document.createElement('div');
    host.style.cssText = `position:fixed;left:-99999px;top:0;width:${renderWidth}px;background:#ffffff;color:#0f172a;padding:12px;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;`;
    document.body.appendChild(host);

    try {
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({ orientation: isLandscape ? 'l' : 'p', unit: 'mm', format: 'a4' });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const marginX = 12;
      const marginTop = 14;
      const marginBot = 14;
      const usableW = pageW - marginX * 2;
      const usableH = pageH - marginTop - marginBot;

      let cursorY = marginTop;
      let pageNum = 1;

      const drawFooter = (pNum) => {
        pdf.setFontSize(8.5);
        pdf.setTextColor(100, 116, 139);
        pdf.text(`Compendio Exegético EBI · ${live.effectiveRef}`, marginX, pageH - 6);
        pdf.text(`Página ${pNum}`, pageW - marginX, pageH - 6, { align: 'right' });
      };

      for (let i = 0; i < blocks.length; i++) {
        host.innerHTML = blocks[i];
        const target = host.firstElementChild || host;
        const canvas = await window.html2canvas(target, { scale: 2, backgroundColor: '#ffffff', useCORS: true });
        const imgW = usableW;
        const imgH = (canvas.height * imgW) / canvas.width;

        // Si el bloque cabe entero en una página pero no en el espacio restante, saltar de página limpiamente
        if (imgH <= usableH && cursorY + imgH > pageH - marginBot && cursorY > marginTop) {
          drawFooter(pageNum);
          pdf.addPage();
          pageNum++;
          cursorY = marginTop;
        }

        if (imgH <= usableH) {
          pdf.addImage(canvas.toDataURL('image/png'), 'PNG', marginX, cursorY, imgW, imgH);
          cursorY += imgH + 3.5;
        } else {
          // Bloque muy largo: rebanarlo proporcionalmente en páginas
          const slicePxH = Math.floor((usableH / imgH) * canvas.height);
          let offsetPx = 0;
          while (offsetPx < canvas.height) {
            if (cursorY > marginTop) {
              drawFooter(pageNum);
              pdf.addPage();
              pageNum++;
              cursorY = marginTop;
            }
            const curPxH = Math.min(slicePxH, canvas.height - offsetPx);
            const sliceCanvas = document.createElement('canvas');
            sliceCanvas.width = canvas.width;
            sliceCanvas.height = curPxH;
            const sctx = sliceCanvas.getContext('2d');
            sctx.fillStyle = '#ffffff';
            sctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
            sctx.drawImage(canvas, 0, offsetPx, canvas.width, curPxH, 0, 0, canvas.width, curPxH);
            const curMmH = (curPxH * imgW) / canvas.width;
            pdf.addImage(sliceCanvas.toDataURL('image/png'), 'PNG', marginX, cursorY, imgW, curMmH);
            cursorY += curMmH + 3.5;
            offsetPx += curPxH;
          }
        }
      }

      drawFooter(pageNum);
      const slug = live.effectiveRef.replace(/[^a-z0-9]+/gi, '_').toLowerCase();
      pdf.save(`compendio_ebi_${slug}.pdf`);
      if (window.EBIWorkspaceBridge?.showToast) {
        window.EBIWorkspaceBridge.showToast(`📄 PDF Multipágina exportado (${pageNum} pág.)`);
      }
    } catch (err) {
      alert('Error generando PDF directo: ' + err.message + '. Puedes usar «Imprimir / PDF Vectorial».');
    } finally {
      host.remove();
      exportBusy = false;
      render();
    }
  }

  function buildStandaloneHtmlDoc(live, autoPrint) {
    const blocks = buildPrintableBlocks(live).join('\n');
    const title = (state.customTitle || '').trim() || `Compendio Exegético · ${live.effectiveRef}`;
    return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(title)}</title>
<style>
  @page { size: A4; margin: 14mm; }
  body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 24px; }
  .sheet { max-width: 860px; margin: 0 auto; background: #ffffff; padding: 28px 34px; border-radius: 14px; box-shadow: 0 4px 24px rgba(15,23,42,0.08); }
  .cp-pdf-block { page-break-inside: avoid; break-inside: avoid; }
  .print-bar { max-width: 860px; margin: 0 auto 14px; display: flex; justify-content: flex-end; gap: 8px; }
  .print-bar button { padding: 8px 14px; border-radius: 8px; border: 1px solid #cbd5e1; background: #1e3c72; color: #fff; font-weight: 700; cursor: pointer; }
  @media print {
    body { background: #fff; padding: 0; }
    .sheet { box-shadow: none; padding: 0; max-width: 100%; }
    .print-bar { display: none !important; }
  }
</style>
</head>
<body>
  <div class="print-bar">
    <button onclick="window.print()">🖨️ Imprimir / Guardar como PDF Vectorial</button>
  </div>
  <div class="sheet">${blocks}</div>
  ${autoPrint ? '<script>window.onload = function(){ setTimeout(function(){ window.print(); }, 260); };</script>' : ''}
</body>
</html>`;
  }

  function exportPrintablePdfWindow() {
    const live = gatherLiveData();
    const w = window.open('', '_blank');
    if (!w) {
      alert('Tu navegador bloqueó la ventana emergente de impresión. Usa «Exportar PDF Directo (.pdf)» o permite ventanas emergentes.');
      return;
    }
    w.document.open();
    w.document.write(buildStandaloneHtmlDoc(live, true));
    w.document.close();
  }

  function exportStandaloneHtml() {
    const live = gatherLiveData();
    const htmlDoc = buildStandaloneHtmlDoc(live, false);
    const blob = new Blob([htmlDoc], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `compendio_ebi_${live.effectiveRef.replace(/[^a-z0-9]+/gi, '_').toLowerCase()}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ==========================================================================
  // RENDERIZADO DEL MÓDULO 6: COMPENDIO Y BOSQUEJO
  // ==========================================================================
  function render() {
    const root = getRootEl();
    if (!root) return;

    const live = gatherLiveData();
    const completedCount = [live.stats.mp.active, live.stats.mk.active, live.stats.ph.active, live.stats.ar.active, live.stats.dg.active].filter(Boolean).length;
    const coreIssue = live.mk?.coreIssue?.trim() || '';
    const mainIdea = live.ph?.savor?.mainIdea?.trim() || '';
    const arcMain = live.ar?.mainSummary?.trim() || '';
    const dgNote = live.dg?.summaryNote?.trim() || '';
    const mpNote = live.mp?.summaryNote?.trim() || '';

    const pal = getColorPalette();
    const byId = {};
    pal.forEach(c => { byId[c.id] = c; });

    // Vista previa 1: Morfología
    let mpPreviewHtml = '<div class="cp-empty">Aún no has marcado palabras en <strong>1. Morfología (9 Colores)</strong>. <button type="button" class="st-link-btn" onclick="goToShortcut(\'mesaInteractiva\',\'mesa-morfologia\')">Abrir Paso 1 →</button></div>';
    if (live.stats.mp.active) {
      const grouped = new Map();
      pal.forEach(c => grouped.set(c.id, []));
      (live.mp.verses || []).forEach((v, vIdx) => {
        String(v.text || '').trim().split(/\s+/).filter(Boolean).forEach((rw, wIdx) => {
          const mk = live.mp.wordColors?.[`${vIdx}:${wIdx}`];
          if (mk && grouped.has(mk.catId)) {
            grouped.get(mk.catId).push({ w: rw.replace(/^[,.;:!?«"“‘'(\[]+|[,.;:!?»"”’')\]]+$/g, ''), v: v.verse });
          }
        });
      });
      mpPreviewHtml = `
        <div class="cp-morph-grid">
          ${pal.map(c => {
            const arr = grouped.get(c.id) || [];
            if (!arr.length) return '';
            return `<div class="cp-mini-card" style="border-left:4px solid ${c.hex};">
              <strong style="color:${c.hex};font-size:0.78rem;">${esc(c.label)} (${arr.length})</strong>
              <div style="font-size:0.79rem;margin-top:3px;line-height:1.45;">${arr.map(x => `«${esc(x.w)}» <small style="opacity:0.7;">v.${esc(x.v)}</small>`).join(' · ')}</div>
            </div>`;
          }).filter(Boolean).join('')}
        </div>
        ${(live.mp.manualNotes || []).length ? `
          <div style="margin-top:8px;font-size:0.81rem;">
            <strong>Apuntes manuales:</strong>
            ${live.mp.manualNotes.map(m => `<div style="margin-top:3px;">• [v.${esc(m.verse)}] <strong>«${esc(m.word)}»</strong>: ${esc(m.note)}</div>`).join('')}
          </div>
        ` : ''}
        ${mpNote ? `<div class="cp-synth-note"><strong>Síntesis Gramatical:</strong><div style="margin-top:4px;">${renderRich(mpNote)}</div></div>` : ''}
      `;
    }

    // Vista previa 2: Markup (7 Lentes)
    let mkPreviewHtml = '<div class="cp-empty">Aún no hay hallazgos en <strong>2. Estudio Markup (7 Lentes)</strong>. <button type="button" class="st-link-btn" onclick="goToShortcut(\'mesaInteractiva\',\'mesa-markup\')">Abrir Paso 2 →</button></div>';
    if (live.stats.mk.active) {
      const MK = window.MARKUP_KNOWLEDGE;
      const lenses = MK ? MK.LENSES : [];
      mkPreviewHtml = `
        ${live.mk.contextBefore || live.mk.contextAfter ? `
          <div class="cp-ctx-pair">
            ${live.mk.contextBefore ? `<div class="cp-mini-card"><strong>⬅ Contexto Precedente:</strong><div>${esc(live.mk.contextBefore)}</div></div>` : ''}
            ${live.mk.contextAfter ? `<div class="cp-mini-card"><strong>➡ Contexto Posterior:</strong><div>${esc(live.mk.contextAfter)}</div></div>` : ''}
          </div>
        ` : ''}
        <div class="cp-lens-grid">
          ${lenses.map(l => {
            const fds = (live.mk.findings || []).filter(f => f.lensId === l.id && (f.text || f.note || f.pairText));
            const lNote = (live.mk.lensNotes && live.mk.lensNotes[l.id] || '').trim();
            if (l.id === 'questions' && (live.mk.questions || []).length) {
              return `<div class="cp-mini-card" style="border-left:4px solid ${l.color};">
                <strong style="color:${l.color};">${l.icon} ${esc(l.shortTitle)} (${live.mk.questions.length})</strong>
                ${live.mk.questions.map((q, i) => `<div class="cp-row-line"><strong>P${i + 1} [v.${esc(q.verse)}]:</strong> ${esc(q.text)}${q.answer ? ` <span style="color:#16a34a;">→ ${esc(q.answer)}</span>` : ''}</div>`).join('')}
              </div>`;
            }
            if (!fds.length && !lNote) return '';
            return `<div class="cp-mini-card" style="border-left:4px solid ${l.color};">
              <strong style="color:${l.color};">${l.icon} ${esc(l.shortTitle)} (${fds.length})</strong>
              ${fds.map(f => {
                const tm = MK ? MK.getTagMeta(f.tagId) : null;
                const pair = f.pairText ? ` ${f.tagId === 'att_simile' ? '≈' : '↔'} «${esc(f.pairText)}»` : '';
                const cat = f.category ? ` <em>[${esc(f.category)}]</em>` : '';
                return `<div class="cp-row-line">• <strong>[v.${esc(f.verse)}] ${esc(tm ? tm.label : f.tagId)}</strong>${cat}: «${esc(f.text)}»${pair}${f.note ? ` — ${esc(f.note)}` : ''}</div>`;
              }).join('')}
              ${lNote ? `<div class="cp-row-line" style="opacity:0.82;"><em>Cuaderno:</em> ${renderRich(lNote)}</div>` : ''}
            </div>`;
          }).filter(Boolean).join('') || '<div class="cp-empty">Hay palabras subrayadas en Markup; abre el Paso 2 para completar notas.</div>'}
        </div>
      `;
    }

    // Vista previa 3: Fraseo DIALS
    let phPreviewHtml = '<div class="cp-empty">Aún no hay árbol de frases en <strong>3. Fraseo DIALS</strong>. <button type="button" class="st-link-btn" onclick="goToShortcut(\'mesaInteractiva\',\'mesa-herramientas\')">Abrir Paso 3 →</button></div>';
    if (live.stats.ph.active) {
      const PK = window.PHRASING_KNOWLEDGE;
      phPreviewHtml = `
        <div class="cp-dials-tree">
          ${(live.ph.lines || []).map(ln => {
            const pt = PK && PK.getPhraseType ? PK.getPhraseType(ln.type) : null;
            const rel = PK && PK.getRelationship ? PK.getRelationship(ln.rel) : null;
            const gen = PK && PK.getGenitive ? PK.getGenitive(ln.genRel) : null;
            return `<div class="cp-dials-row" style="padding-left:${10 + (ln.indent || 0) * 22}px;">
              <span class="st-v-tag">v.${esc(ln.verse)}</span>
              <span>${esc(ln.text)}</span>
              ${pt ? `<span class="st-type-pill" style="border-color:${pt.color};color:${pt.color};">${esc(pt.short || pt.es)}</span>` : ''}
              ${ln.type === 'Genitive' && gen ? `<span class="st-rel-pill gen">🟦 ${esc(gen.es.replace(/^\d+\.\s*/, ''))}</span>` : (rel ? `<span class="st-rel-pill">🟨 ${esc(rel.es)}</span>` : '')}
            </div>`;
          }).join('')}
        </div>
      `;
    }

    // Vista previa 4: Arcing
    let arPreviewHtml = '<div class="cp-empty">Aún no hay arcos lógicos en <strong>4. Arqueo / Arcing</strong>. <button type="button" class="st-link-btn" onclick="goToShortcut(\'mesaInteractiva\',\'mesa-arcing\')">Abrir Paso 4 →</button></div>';
    if (live.stats.ar.active) {
      const AK = window.ARCING_KNOWLEDGE;
      arPreviewHtml = `
        <div class="cp-arc-list">
          ${(live.ar.propositions || []).map(p => `<div class="cp-row-line"><strong>${esc(p.label)}</strong> <small>(v.${esc(p.verse)})</small> ${esc(p.text)}</div>`).join('')}
        </div>
        ${(live.ar.arcs || []).length ? `
          <div class="cp-mini-card" style="margin-top:8px;">
            <strong>Arcos Lógicos (${live.ar.arcs.length}):</strong>
            ${live.ar.arcs.map(a => {
              const r = AK && AK.getRelation ? AK.getRelation(a.relId) : null;
              const pA = live.ar.propositions[a.startIdx]?.label || a.startIdx;
              const pS = live.ar.propositions[a.splitIdx]?.label || a.splitIdx;
              const pB = live.ar.propositions[a.endIdx]?.label || a.endIdx;
              const top = a.startIdx === a.splitIdx ? pA : `${pA}–${pS}`;
              const bot = (a.splitIdx + 1) === a.endIdx ? pB : `${live.ar.propositions[a.splitIdx + 1]?.label || ''}–${pB}`;
              return `<div class="cp-row-line">• (${esc(top)}) ⌒ (${esc(bot)}): <strong>${esc(r ? `${r.code} — ${r.es}` : a.relId)}</strong>${a.note ? ` — ${esc(a.note)}` : ''}</div>`;
            }).join('')}
          </div>
        ` : ''}
        ${arcMain ? `<div class="cp-synth-note"><strong>🎯 Punto Principal:</strong> ${esc(arcMain)}</div>` : ''}
      `;
    }

    // Vista previa 5: Diagramming
    const dgSvg = getDiagramSvgMarkup(live.dg);
    let dgPreviewHtml = '<div class="cp-empty">Aún no hay diagrama en <strong>5. Diagramming</strong>. <button type="button" class="st-link-btn" onclick="goToShortcut(\'mesaInteractiva\',\'mesa-diagramming\')">Abrir Paso 5 →</button></div>';
    if (live.stats.dg.active) {
      dgPreviewHtml = `
        ${dgSvg ? `<div class="cp-svg-preview">${dgSvg}</div>` : `<div style="font-size:0.82rem;opacity:0.8;">${live.stats.dg.nodes} piezas diagramadas (abre Paso 5 una vez si deseas incrustar la imagen SVG aquí y en el PDF).</div>`}
        ${dgNote ? `<div class="cp-synth-note"><strong>Síntesis Sintáctica:</strong> ${esc(dgNote)}</div>` : ''}
      `;
    }

    const renderDigestSection = (key, icon, title, badgeTxt, active, bodyHtml, tabTarget) => `
      <div class="st-card cp-digest-card ${state.include[key] ? '' : 'is-excluded'}">
        <div class="cp-digest-head">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;cursor:pointer;" onclick="CompendiumStudio.toggleOpenSection('${key}')">
            <span style="font-size:0.85rem;opacity:0.8;">${state.openSections[key] ? '▾' : '▸'}</span>
            <h4 style="margin:0;">${icon} ${title}</h4>
            <span class="st-meta-chip ${active ? 'ok' : ''}">${esc(badgeTxt)}</span>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <label class="cp-inc-chk" title="Incluir o excluir esta sección al exportar PDF / HTML / Word">
              <input type="checkbox" ${state.include[key] ? 'checked' : ''} onchange="CompendiumStudio.toggleInclude('${key}', this.checked)" /> Incluir en PDF
            </label>
            <button type="button" class="st-btn secondary st-xs" onclick="goToShortcut('mesaInteractiva','${tabTarget}')">Editar →</button>
          </div>
        </div>
        ${state.openSections[key] ? `<div class="cp-digest-body">${bodyHtml}</div>` : ''}
      </div>
    `;

    root.innerHTML = `
      <div class="st-shell st-exec cp-shell" onclick="if(!event.target.closest('.st-dropdown')) CompendiumStudio.closeExportMenu()">
        <div class="st-header st-exec-header">
          <div class="st-exec-title">
            <div class="st-kicker">Paso 6 · Expediente Exegético Maestro · Pasos 1–5 + Paráfrasis + Saborear + Bosquejo + My Bible</div>
            <h3 class="st-main-title">📖 Compendio del Estudio · ${esc(live.effectiveRef)}</h3>
            <div class="st-sub-meta">
              <span class="st-meta-chip ${completedCount >= 3 ? 'ok' : ''}">${completedCount}/5 módulos con hallazgos</span>
              <span class="st-meta-chip">${state.outline.points.length} punto(s) de bosquejo</span>
              <span class="st-meta-chip">Guardado integrado en GitHub y PC (.json)</span>
            </div>
          </div>
          <div class="st-exec-right">
            <div class="st-top-controls">
              <button type="button" class="st-btn secondary st-sm" onclick="CompendiumStudio.render()" title="Volver a leer en vivo los últimos cambios de los 5 módulos">🔄 Actualizar</button>
              <button type="button" class="st-btn primary st-sm" onclick="CompendiumStudio.exportPdfDirect('portrait')" ${exportBusy ? 'disabled' : ''} title="Descargar ahora mismo el Compendio Completo en PDF A4 Multipágina">
                ${exportBusy ? '⏳ Generando PDF…' : '📄 Exportar PDF'}
              </button>
              <div class="st-dropdown ${exportMenuOpen ? 'open' : ''}">
                <button type="button" class="st-btn secondary st-sm" onclick="event.stopPropagation(); CompendiumStudio.toggleExportMenu()">Más formatos ▾</button>
                ${exportMenuOpen ? `
                  <div class="st-dropdown-menu" onclick="event.stopPropagation(); CompendiumStudio.closeExportMenu()">
                    <button type="button" onclick="CompendiumStudio.exportPdfDirect('portrait')">📄 PDF Vertical (Descarga directa .pdf)</button>
                    <button type="button" onclick="CompendiumStudio.exportPdfDirect('landscape')">📄 PDF Horizontal (Descarga directa .pdf)</button>
                    <button type="button" onclick="CompendiumStudio.exportPrintablePdfWindow()">🖨️ Imprimir / PDF Vectorial (texto seleccionable)</button>
                    <button type="button" onclick="CompendiumStudio.exportStandaloneHtml()">🌐 Documento HTML Autónomo</button>
                    <button type="button" onclick="CompendiumStudio.copyMarkdownReport()">📋 Copiar para Word / Markdown</button>
                    <button type="button" onclick="CompendiumStudio.exportJson()">⬇ Archivo JSON (solo Compendio)</button>
                    <div class="st-dropdown-sep"></div>
                    <button type="button" onclick="if(window.EBIStudiesStore) EBIStudiesStore.saveStudy('packs')">🐙 Guardar TODO en GitHub</button>
                    <button type="button" onclick="if(window.EBIStudiesStore) EBIStudiesStore.exportPackToDisk('packs')">💻 Guardar TODO en PC (.json)</button>
                  </div>
                ` : ''}
              </div>
              <button type="button" class="st-btn success st-sm" onclick="CompendiumStudio.sendCompendiumToAiAssistant()" title="Enviar todo tu Compendio al Asistente IA para auditoría doctoral">🧠 Auditar con IA</button>
              <button type="button" class="st-btn secondary st-sm mesa-danger-btn" onclick="if(window.EBIStudiesStore) EBIStudiesStore.clearCurrentTab('mesa-compendio')" title="Limpiar solo los campos editables del Compendio">🧹 Borrar módulo</button>
            </div>
          </div>
        </div>

        ${statusNotice ? `
          <div class="mk-scan-toast ${esc(statusNotice.tone || 'ok')}" style="margin-bottom:10px;">
            <span>${esc(statusNotice.text)}</span>
            <button type="button" class="mk-scan-toast-close" onclick="CompendiumStudio.dismissNotice()">✕</button>
          </div>
        ` : ''}

        <!-- BARRA DE PROGRESO DE LOS 5 MÓDULOS -->
        <div class="cp-progress-strip">
          <button type="button" class="cp-prog-pill ${live.stats.mp.active ? 'done' : ''}" onclick="goToShortcut('mesaInteractiva','mesa-morfologia')">${live.stats.mp.active ? '✓' : '○'} 1. Morfología (${live.stats.mp.colors})</button>
          <button type="button" class="cp-prog-pill ${live.stats.mk.active ? 'done' : ''}" onclick="goToShortcut('mesaInteractiva','mesa-markup')">${live.stats.mk.active ? '✓' : '○'} 2. Markup (${live.stats.mk.findings + live.stats.mk.questions})</button>
          <button type="button" class="cp-prog-pill ${live.stats.ph.active ? 'done' : ''}" onclick="goToShortcut('mesaInteractiva','mesa-herramientas')">${live.stats.ph.active ? '✓' : '○'} 3. DIALS (${live.stats.ph.lines} fr.)</button>
          <button type="button" class="cp-prog-pill ${live.stats.ar.active ? 'done' : ''}" onclick="goToShortcut('mesaInteractiva','mesa-arcing')">${live.stats.ar.active ? '✓' : '○'} 4. Arcing (${live.stats.ar.arcs} arc.)</button>
          <button type="button" class="cp-prog-pill ${live.stats.dg.active ? 'done' : ''}" onclick="goToShortcut('mesaInteractiva','mesa-diagramming')">${live.stats.dg.active ? '✓' : '○'} 5. Diagramming (${live.stats.dg.nodes})</button>
        </div>

        <!-- TABLERO DE COHERENCIA EXEGÉTICA -->
        <div class="st-card cp-coherence-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
            <h4 style="margin:0;">🧭 Tablero de Coherencia Exegética (Vista 360° del Mensaje del Autor)</h4>
            <input type="text" class="st-input" style="max-width:340px;font-weight:700;" value="${esc(state.customTitle)}"
              placeholder="Título personalizado del estudio / sermón (opcional)…"
              onchange="CompendiumStudio.setField('customTitle', this.value)" />
          </div>
          <div class="cp-coherence-grid">
            <div class="cp-coh-box">
              <span class="cp-coh-lbl">🎯 Asunto Central (2. Markup)</span>
              <div class="cp-coh-val">${coreIssue ? esc(coreIssue) : '<em>Sin redactar aún en Markup (Lente 3)</em>'}</div>
            </div>
            <div class="cp-coh-box">
              <span class="cp-coh-lbl">📐 Idea Principal (3. DIALS)</span>
              <div class="cp-coh-val">${mainIdea ? esc(mainIdea) : '<em>Sin redactar aún en DIALS (Pase 5)</em>'}</div>
            </div>
            <div class="cp-coh-box">
              <span class="cp-coh-lbl">🏹 Punto Principal (4. Arcing)</span>
              <div class="cp-coh-val">${arcMain ? esc(arcMain) : '<em>Sin redactar aún en Arcing (Paso 3)</em>'}</div>
            </div>
            <div class="cp-coh-box">
              <span class="cp-coh-lbl">🔬 Síntesis Gramatical (1 y 5)</span>
              <div class="cp-coh-val">${(dgNote || mpNote) ? esc(dgNote || mpNote) : '<em>Sin nota gramatical aún</em>'}</div>
            </div>
          </div>
        </div>

        <!-- DOS COLUMNAS PRINCIPALES: IZQ = COMPILACIÓN VIVA 1-5 · DER = CIERRE INDUCTIVO EDITABLE -->
        <div class="cp-main-grid">
          <div class="cp-left-col">
            <div class="cp-col-header">📚 Hallazgos Reunidos Automáticamente (Pasos 1–5)</div>
            ${renderDigestSection('morphology', '🎨', '1. Morfología (9 Colores)', `${live.stats.mp.colors} palabras`, live.stats.mp.active, mpPreviewHtml, 'mesa-morfologia')}
            ${renderDigestSection('markup', '🔭', '2. Estudio Markup (7 Lentes)', `${live.stats.mk.findings} hallazgos · ${live.stats.mk.questions} preg.`, live.stats.mk.active, mkPreviewHtml, 'mesa-markup')}
            ${renderDigestSection('phrasing', '📐', '3. Fraseo DIALS', `${live.stats.ph.lines} frases · ${live.stats.ph.rels} rels.`, live.stats.ph.active, phPreviewHtml, 'mesa-herramientas')}
            ${renderDigestSection('arcing', '🏹', '4. Arqueo / Arcing', `${live.stats.ar.props} prop. · ${live.stats.ar.arcs} arcos`, live.stats.ar.active, arPreviewHtml, 'mesa-arcing')}
            ${renderDigestSection('diagramming', '🔬', '5. Diagramming (Reed-Kellogg)', `${live.stats.dg.nodes} piezas`, live.stats.dg.active, dgPreviewHtml, 'mesa-diagramming')}
          </div>

          <div class="cp-right-col">
            <div class="cp-col-header">✍️ Cierre Inductivo Editable (Pasos 6 y 7 · Guardado en el Compendio)</div>

            <!-- PARÁFRASIS PERSONAL -->
            <div class="st-card cp-edit-card">
              <div class="cp-edit-head">
                <h4 style="margin:0;">✍️ Mi Paráfrasis Personal (Paso 6.2)</h4>
                <label class="cp-inc-chk"><input type="checkbox" ${state.include.paraphrase ? 'checked' : ''} onchange="CompendiumStudio.toggleInclude('paraphrase', this.checked)" /> PDF</label>
              </div>
              <textarea class="st-input" rows="4" placeholder="Reescribe el pasaje en tus propias palabras reflejando el flujo lógico y el énfasis exacto que descubriste en los pasos 1–5…"
                onchange="CompendiumStudio.setField('paraphrase', this.value)">${esc(state.paraphrase)}</textarea>
            </div>

            <!-- SABOREAR (SAVOR) -->
            <div class="st-card cp-edit-card">
              <div class="cp-edit-head">
                <h4 style="margin:0;">🔥 Saborear — Savor (Paso 7.2)</h4>
                <div style="display:flex;gap:6px;align-items:center;">
                  <button type="button" class="st-btn secondary st-xs" onclick="CompendiumStudio.syncSavorFromDials()" title="Traer Cabeza, Corazón y Manos desde Fraseo DIALS Pase 5">📥 Traer de DIALS</button>
                  <label class="cp-inc-chk"><input type="checkbox" ${state.include.savor ? 'checked' : ''} onchange="CompendiumStudio.toggleInclude('savor', this.checked)" /> PDF</label>
                </div>
              </div>
              <label class="st-lbl">🧠 Cabeza (¿Qué verdad fundamental debo creer y recordar?)</label>
              <textarea class="st-input" rows="2" onchange="CompendiumStudio.setField('savor.head', this.value)">${esc(state.savor.head)}</textarea>
              <label class="st-lbl" style="margin-top:7px;">❤️ Corazón (¿Cómo despierta esto gratitud, arrepentimiento y adoración?)</label>
              <textarea class="st-input" rows="2" onchange="CompendiumStudio.setField('savor.heart', this.value)">${esc(state.savor.heart)}</textarea>
              <label class="st-lbl" style="margin-top:7px;">🤲 Manos (¿Qué paso concreto de obediencia tomaré esta semana?)</label>
              <textarea class="st-input" rows="2" onchange="CompendiumStudio.setField('savor.hands', this.value)">${esc(state.savor.hands)}</textarea>
            </div>

            <!-- BOSQUEJO DE ENSEÑANZA / PREDICACIÓN -->
            <div class="st-card cp-edit-card">
              <div class="cp-edit-head">
                <h4 style="margin:0;">🎤 Bosquejo de Enseñanza / Sermón (Paso 7.3)</h4>
                <div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap;">
                  <button type="button" class="st-btn secondary st-xs" onclick="CompendiumStudio.autoDraftOutlineFromModules()" title="Generar borrador de puntos a partir de tus líneas principales de DIALS, Arcing o Markup">🪄 Pre-llenar</button>
                  <button type="button" class="st-btn primary st-xs" onclick="CompendiumStudio.addOutlinePoint()">+ Punto</button>
                  <label class="cp-inc-chk"><input type="checkbox" ${state.include.outline ? 'checked' : ''} onchange="CompendiumStudio.toggleInclude('outline', this.checked)" /> PDF</label>
                </div>
              </div>
              <label class="st-lbl">Proposición / Tesis Central del Mensaje (1 oración)</label>
              <input type="text" class="st-input" style="margin-bottom:9px;font-weight:600;" value="${esc(state.outline.thesis)}"
                placeholder="Ej. Porque el Padre nos rescató de las tinieblas al reino de su Hijo, vivimos en gratitud y libertad…"
                onchange="CompendiumStudio.setField('outline.thesis', this.value)" />

              ${state.outline.points.length ? state.outline.points.map((p, idx) => `
                <div class="cp-outline-item">
                  <div style="display:flex;gap:5px;align-items:center;margin-bottom:5px;">
                    <input type="text" class="st-input" style="flex:1;font-weight:700;" value="${esc(p.title)}"
                      placeholder="Título del punto ${idx + 1}…" onchange="CompendiumStudio.updateOutlinePoint('${esc(p.id)}','title',this.value)" />
                    <input type="text" class="st-input" style="width:78px;" value="${esc(p.ref)}"
                      placeholder="v.13" onchange="CompendiumStudio.updateOutlinePoint('${esc(p.id)}','ref',this.value)" />
                    <button type="button" class="st-btn secondary st-xs" onclick="CompendiumStudio.moveOutlinePoint('${esc(p.id)}',-1)" ${idx === 0 ? 'disabled' : ''}>↑</button>
                    <button type="button" class="st-btn secondary st-xs" onclick="CompendiumStudio.moveOutlinePoint('${esc(p.id)}',1)" ${idx === state.outline.points.length - 1 ? 'disabled' : ''}>↓</button>
                    <button type="button" class="st-btn secondary st-xs" onclick="CompendiumStudio.deleteOutlinePoint('${esc(p.id)}')">✕</button>
                  </div>
                  <textarea class="st-input" rows="2" placeholder="Explicación exegética / subpuntos…"
                    onchange="CompendiumStudio.updateOutlinePoint('${esc(p.id)}','detail',this.value)">${esc(p.detail)}</textarea>
                  <input type="text" class="st-input" style="margin-top:5px;font-size:0.81rem;" value="${esc(p.application)}"
                    placeholder="Ilustración o aplicación práctica para este punto…"
                    onchange="CompendiumStudio.updateOutlinePoint('${esc(p.id)}','application',this.value)" />
                </div>
              `).join('') : `
                <div class="cp-empty">Pulsa <strong>🪄 Pre-llenar</strong> para crear tu bosquejo automáticamente desde tus hallazgos de DIALS/Arcing, o pulsa <strong>+ Punto</strong> para armarlo manualmente.</div>
              `}
            </div>

            <!-- MY BIBLE Y NOTAS PERMANENTES -->
            <div class="st-card cp-edit-card">
              <div class="cp-edit-head">
                <h4 style="margin:0;">📖 Notas Permanentes · My Bible (Paso 7.1)</h4>
                <label class="cp-inc-chk"><input type="checkbox" ${state.include.myBible ? 'checked' : ''} onchange="CompendiumStudio.toggleInclude('myBible', this.checked)" /> PDF</label>
              </div>
              <textarea class="st-input" rows="3" placeholder="Resume en 3–5 viñetas breves lo esencial que quieres recordar de por vida cada vez que vuelvas a este pasaje…"
                onchange="CompendiumStudio.setField('myBibleNotes', this.value)">${esc(state.myBibleNotes)}</textarea>
              <label class="st-lbl" style="margin-top:8px;">📝 Notas Adicionales / Comentarios Contrastados (opcional)</label>
              <textarea class="st-input" rows="2" placeholder="Citas de comentarios bíblicos, paralelos o notas pastorales…"
                onchange="CompendiumStudio.setField('generalNotes', this.value)">${esc(state.generalNotes)}</textarea>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  loadStorage();
  document.addEventListener('DOMContentLoaded', render);

  return {
    render,
    resetModule,
    loadExternalPassage,
    getState: () => state,
    setField,
    toggleInclude,
    toggleOpenSection,
    syncSavorFromDials,
    autoDraftOutlineFromModules,
    addOutlinePoint,
    updateOutlinePoint,
    deleteOutlinePoint,
    moveOutlinePoint,
    buildPlainMarkdownReport,
    copyMarkdownReport,
    sendCompendiumToAiAssistant,
    exportPdfDirect,
    exportPrintablePdfWindow,
    exportStandaloneHtml,
    exportJson,
    toggleExportMenu: () => { exportMenuOpen = !exportMenuOpen; render(); },
    closeExportMenu: () => { if (exportMenuOpen) { exportMenuOpen = false; render(); } },
    dismissNotice: () => { statusNotice = null; render(); }
  };
})();
