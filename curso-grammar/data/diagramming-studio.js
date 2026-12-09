// ============================================================================
// TALLER INTERACTIVO DE DIAGRAMACIÓN GRAMATICAL (DIAGRAMMING — PASO 4)
// Design System Ejecutivo unificado (.st-shell.st-exec) idéntico a Markup, DIALS y Arcing
//  - Paso 0: Pasaje (9 Biblias locales vía ExegesisBibleStore · Cargar en blanco o Auto-Diagramar)
//  - Paso 1: Lienzo SVG Interactivo (19 piezas BASDIAG/QUICKR + Banco de Palabras + Arrastre)
//  - Paso 2: Verificación Sintáctica, Notas y Exportación (SVG / PNG / PDF V/H / JSON)
//  - Conectado al Bus Unificado EBIWorkspaceBridge (Pizarra ↔ Markup ↔ DIALS ↔ Arcing ↔ Diagramming ↔ IA)
// ============================================================================
window.DiagrammingStudio = (function () {
  const STUDIO_KEY = 'ebi_diagramming_studio_v1';
  const SAVED_KEY = 'ebi_diagramming_saved_list_v1';
  const SNAP = 12;

  const GK = window.GRAMMAR_KNOWLEDGE;
  const Engine = window.GrammarOfflineEngine;

  const STEPS = [
    { num: 0, id: 'setup', shortTitle: '0. Pasaje', title: 'Elegir Pasaje (9 Biblias Locales o Texto Propio)' },
    { num: 1, id: 'canvas', shortTitle: '1. Diagramar', title: 'Construir Diagrama Reed-Kellogg / BASDIAG' },
    { num: 2, id: 'verify', shortTitle: '2. Verificar y Exportar', title: 'Revisión Sintáctica, Contabilidad Léxica y Exportación' }
  ];

  let returnToStudioFlag = false;
  let undoStack = [];
  let exportMenuOpen = false;
  let ctxState = null;
  let aiBusy = false;
  let exportBusy = false;
  let dragCtx = null;
  let lastCrossNotice = null; // null | { tone: 'ok'|'info'|'warn', text: string }
  let reviewWarnNodes = {}; // nodeId -> string

  const defaultSample = GK.SAMPLE_DIAGRAMS[0];
  let state = {
    mode: 'offline', // 'offline' | 'copilot' | 'autopilot'
    currentStep: 1,  // 0=Pasaje, 1=Diagramar, 2=Verificar
    paletteGroup: 'base', // 'base' | 'terrace' | 'advanced' | 'all'
    rightTab: 'inspector', // 'inspector' | 'ref' | 'tutor'
    showTags: true,
    showGrid: true,
    colorByRole: false,
    zoom: 1.0,
    passageRef: defaultSample.ref,
    bibleMeta: Object.assign({}, defaultSample.bibleMeta),
    rawText: defaultSample.rawText,
    nodes: JSON.parse(JSON.stringify(defaultSample.nodes)),
    selectedNodeId: defaultSample.nodes[1] ? defaultSample.nodes[1].id : (defaultSample.nodes[0] && defaultSample.nodes[0].id) || null,
    selectedSlotIdx: 0,
    summaryNote: '',
    feedback: null,
    savedModalOpen: false
  };

  function getRootEl() {
    return document.getElementById('diagrammingStudioMount');
  }

  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function snap(v) {
    return Math.round(v / SNAP) * SNAP;
  }

  function uid() {
    return 'dg_' + Math.random().toString(36).slice(2, 8);
  }

  function pushUndo() {
    undoStack.push(JSON.stringify({ nodes: state.nodes, rawText: state.rawText, passageRef: state.passageRef }));
    if (undoStack.length > 35) undoStack.shift();
  }

  function undo() {
    if (!undoStack.length) return;
    try {
      const prev = JSON.parse(undoStack.pop());
      state.nodes = prev.nodes || [];
      state.rawText = prev.rawText || state.rawText;
      state.passageRef = prev.passageRef || state.passageRef;
      saveStorage();
      render();
    } catch (e) {}
  }

  function loadStorage() {
    try {
      const raw = localStorage.getItem(STUDIO_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && Array.isArray(p.nodes)) {
          state = Object.assign(state, p);
          if (typeof state.currentStep !== 'number') state.currentStep = 1;
          if (!state.paletteGroup) state.paletteGroup = 'base';
        }
      }
    } catch (e) {}
  }

  function saveStorage() {
    try {
      const copy = Object.assign({}, state, { savedModalOpen: false });
      localStorage.setItem(STUDIO_KEY, JSON.stringify(copy));
    } catch (e) {}
  }

  function getSavedList() {
    try { return JSON.parse(localStorage.getItem(SAVED_KEY) || '[]') || []; } catch (e) { return []; }
  }

  function setSavedList(list) {
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(list)); } catch (e) {}
  }

  // ==========================================================================
  // API KEYS GLOBALES (Sincronizado con Configuración Global -> IA y APIs)
  // ==========================================================================
  function getGlobalAiSettings() {
    const freeKey = (localStorage.getItem('geminiExtApiKeyFree') || '').trim();
    const paidKey = (localStorage.getItem('geminiExtApiKeyPaid') || '').trim();
    const modelFree = (localStorage.getItem('geminiModelFree') || 'gemini-2.5-flash').trim();
    const modelPaid = (localStorage.getItem('geminiModelPaid') || 'gemini-2.5-pro').trim();
    const apiMode = localStorage.getItem('geminiApiMode') || 'free';
    const primary = apiMode === 'paid'
      ? (paidKey ? { key: paidKey, model: modelPaid, tier: 'Pago' } : (freeKey ? { key: freeKey, model: modelFree, tier: 'Gratis' } : null))
      : (freeKey ? { key: freeKey, model: modelFree, tier: 'Gratis' } : (paidKey ? { key: paidKey, model: modelPaid, tier: 'Pago' } : null));
    const fallback = (primary && primary.tier === 'Gratis' && paidKey)
      ? { key: paidKey, model: modelPaid, tier: 'Pago' }
      : ((primary && primary.tier === 'Pago' && freeKey) ? { key: freeKey, model: modelFree, tier: 'Gratis' } : null);
    return { ready: !!primary, primary, fallback, apiMode, label: primary ? `Gemini ${primary.tier} (${primary.model})` : 'Configurar API Key Global' };
  }

  async function callAi(prompt, expectJson) {
    const g = getGlobalAiSettings();
    if (!g.ready) throw new Error('Configura tu API Key en «⚙️ Configuración Global → IA y APIs».');
    const attempts = [g.primary].concat(g.fallback ? [g.fallback] : []);
    let lastErr = null;
    for (const cfg of attempts) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent?key=${encodeURIComponent(cfg.key)}`;
        const body = {
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: expectJson
            ? { temperature: 0.2, responseMimeType: 'application/json' }
            : { temperature: 0.35 }
        };
        const resp = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const data = await resp.json();
        const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        if (!txt) throw new Error('Respuesta vacía de Gemini');
        return txt;
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('No se pudo conectar con Gemini.');
  }

  // ==========================================================================
  // CARGA DE PASAJES (9 BIBLIAS LOCALES VÍA ExegesisBibleStore — SIN FALLOS)
  // Permite cargar EN BLANCO (para hacerlo tú mismo) o AUTO-DIAGRAMADO
  // ==========================================================================
  const BOOKS_LIST = [
    ['Génesis','AT','Gn'],['Éxodo','AT','Ex'],['Levítico','AT','Lv'],['Números','AT','Nm'],['Deuteronomio','AT','Dt'],
    ['Josué','AT','Jos'],['Jueces','AT','Jue'],['Rut','AT','Rt'],['1 Samuel','AT','1S'],['2 Samuel','AT','2S'],
    ['1 Reyes','AT','1R'],['2 Reyes','AT','2R'],['1 Crónicas','AT','1Cr'],['2 Crónicas','AT','2Cr'],['Esdras','AT','Esd'],
    ['Nehemías','AT','Neh'],['Ester','AT','Est'],['Job','AT','Job'],['Salmos','AT','Sal'],['Proverbios','AT','Pr'],
    ['Eclesiastés','AT','Ec'],['Cantares','AT','Cnt'],['Isaías','AT','Is'],['Jeremías','AT','Jer'],['Lamentaciones','AT','Lm'],
    ['Ezequiel','AT','Ez'],['Daniel','AT','Dn'],['Oseas','AT','Os'],['Joel','AT','Jl'],['Amós','AT','Am'],
    ['Abdías','AT','Abd'],['Jonás','AT','Jon'],['Miqueas','AT','Mi'],['Nahum','AT','Nah'],['Habacuc','AT','Hab'],
    ['Sofonías','AT','Sof'],['Hageo','AT','Ha'],['Zacarías','AT','Zac'],['Malaquías','AT','Mal'],
    ['Mateo','NT','Mt'],['Marcos','NT','Mr'],['Lucas','NT','Lc'],['Juan','NT','Jn'],['Hechos','NT','Hch'],
    ['Romanos','NT','Ro'],['1 Corintios','NT','1Co'],['2 Corintios','NT','2Co'],['Gálatas','NT','Ga'],['Efesios','NT','Ef'],
    ['Filipenses','NT','Fil'],['Colosenses','NT','Col'],['1 Tesalonicenses','NT','1Ts'],['2 Tesalonicenses','NT','2Ts'],
    ['1 Timoteo','NT','1Ti'],['2 Timoteo','NT','2Ti'],['Tito','NT','Tit'],['Filemón','NT','Flm'],['Hebreos','NT','He'],
    ['Santiago','NT','Stg'],['1 Pedro','NT','1P'],['2 Pedro','NT','2P'],['1 Juan','NT','1Jn'],['2 Juan','NT','2Jn'],
    ['3 Juan','NT','3Jn'],['Judas','NT','Jud'],['Apocalipsis','NT','Ap']
  ];
  const VERSIONS = ['LBLA', 'NBLA', 'RVR1960', 'NVI', 'NTV', 'RVC', 'DHH94I', 'DHHS94', 'TLAI'];

  function loadNewPassage(ref, rawText, bibleMeta, autoBuild) {
    const clean = String(rawText || '').trim();
    if (!clean) return;
    pushUndo();
    state.passageRef = ref || 'Pasaje Bíblico';
    state.rawText = clean;
    if (bibleMeta) state.bibleMeta = Object.assign({}, bibleMeta);
    if (autoBuild) {
      const upstream = window.EBICrossContext?.buildDiagramFromUpstream?.(state.passageRef, state.rawText);
      if (upstream && Array.isArray(upstream.nodes) && upstream.nodes.length) {
        state.nodes = upstream.nodes;
        lastCrossNotice = {
          tone: 'ok',
          text: `🔗 Auto-diagramado construido usando tu trabajo previo en ${upstream.sourceSummary} (${state.nodes.length} piezas Reed-Kellogg).`
        };
      } else {
        state.nodes = Engine.autoDiagramOffline(clean);
        lastCrossNotice = null;
      }
      state.selectedNodeId = state.nodes[0] ? state.nodes[0].id : null;
    } else {
      // Lienzo limpio para diagramar uno mismo desde el Banco de Palabras
      state.nodes = [];
      state.selectedNodeId = null;
      lastCrossNotice = null;
    }
    state.selectedSlotIdx = 0;
    state.currentStep = 1;
    state.feedback = null;
    if (window.EBIWorkspaceBridge && window.EBIWorkspaceBridge.saveShared) {
      window.EBIWorkspaceBridge.saveShared({ ref: state.passageRef, rawText: state.rawText, bibleMeta: state.bibleMeta });
    }
    saveStorage();
    render();
  }

  function loadExternalPassage(opts) {
    if (!opts || !opts.rawText) return;
    // Si ya tenemos exactamente este mismo texto cargado con piezas, conservar trabajo del usuario
    if (String(state.rawText || '').trim() === String(opts.rawText || '').trim() && state.nodes.length > 0) {
      state.currentStep = 1;
      render();
      return;
    }
    loadNewPassage(opts.ref || 'Pasaje Activo', opts.rawText, opts.bibleMeta || null, !!opts.autoBuild);
  }

  async function loadFromLocalBible(bookName, chapter, vStart, vEnd, version, autoBuild) {
    const ver = version || 'LBLA';
    const bMeta = BOOKS_LIST.find(b => b[0] === bookName) || ['Juan', 'NT', 'Jn'];
    const ch = Math.max(1, parseInt(chapter, 10) || 1);
    const vs = Math.max(1, parseInt(vStart, 10) || 1);
    const ve = Math.max(vs, parseInt(vEnd, 10) || vs);

    if (!window.ExegesisBibleStore || typeof window.ExegesisBibleStore.getVersesForPassage !== 'function') {
      alert('No se pudo acceder al motor de las 9 Biblias locales (ExegesisBibleStore).');
      return;
    }
    const rows = await window.ExegesisBibleStore.getVersesForPassage(ver, bMeta[0], ch, vs, ve);
    if (!rows || !rows.length) {
      alert(`No se encontró ${bMeta[0]} ${ch}:${vs}${ve > vs ? '–' + ve : ''} en la versión ${ver}. Verifica el número de capítulo y versículo.`);
      return;
    }
    const raw = rows.map(r => `${r.verse} ${String(r.text || '').replace(/<[^>]*>/g, '').trim()}`).join('\n');
    const rangeStr = vs === ve ? `${vs}` : `${vs}–${ve}`;
    loadNewPassage(
      `${bMeta[0]} ${ch}:${rangeStr} (${ver})`,
      raw,
      { bookName: bMeta[0], testament: bMeta[1], abbrev: bMeta[2], chapter: ch, vStart: vs, vEnd: ve, version: ver },
      !!autoBuild
    );
  }

  function loadFromBiblePickerUI(autoBuild) {
    const book = document.getElementById('dg-pick-book')?.value || 'Juan';
    const ch = document.getElementById('dg-pick-ch')?.value || '3';
    const vs = document.getElementById('dg-pick-vs')?.value || '16';
    const ve = document.getElementById('dg-pick-ve')?.value || vs;
    const ver = document.getElementById('dg-pick-ver')?.value || 'LBLA';
    loadFromLocalBible(book, ch, vs, ve, ver, !!autoBuild);
  }

  function loadSample(sampleId, blankPractice) {
    const s = GK.SAMPLE_DIAGRAMS.find(x => x.id === sampleId) || GK.SAMPLE_DIAGRAMS[0];
    if (!s) return;
    if (blankPractice) {
      loadNewPassage(s.ref, s.rawText, s.bibleMeta, false);
      return;
    }
    pushUndo();
    state.passageRef = s.ref;
    state.bibleMeta = Object.assign({}, s.bibleMeta);
    state.rawText = s.rawText;
    state.nodes = JSON.parse(JSON.stringify(s.nodes));
    state.selectedNodeId = state.nodes[0] ? state.nodes[0].id : null;
    state.selectedSlotIdx = 0;
    state.currentStep = 1;
    state.feedback = null;
    saveStorage();
    render();
  }

  function importActivePassageFromOtherStudio(autoBuild) {
    let payload = null;
    if (window.EBIWorkspaceBridge) {
      payload = window.EBIWorkspaceBridge.getShared()
        || window.EBIWorkspaceBridge.getPassageFromSource('arcing')
        || window.EBIWorkspaceBridge.getPassageFromSource('phrasing')
        || window.EBIWorkspaceBridge.getPassageFromSource('markup');
    }
    if (!payload || !payload.rawText) {
      alert('No hay un pasaje activo guardado en Pizarra, Markup, Fraseo o Arcing todavía.');
      return;
    }
    loadNewPassage(payload.ref, payload.rawText, payload.bibleMeta, !!autoBuild);
  }

  function applyCustomTextUI(autoBuild) {
    const refEl = document.getElementById('dg-custom-ref');
    const txtEl = document.getElementById('dg-custom-text');
    const txt = (txtEl?.value || '').trim();
    if (!txt) { alert('Escribe o pega un versículo u oración primero.'); return; }
    loadNewPassage((refEl?.value || '').trim() || 'Texto personalizado', txt, state.bibleMeta, !!autoBuild);
  }

  // ==========================================================================
  // MOTOR DE RENDERIZADO SVG (LAS 19 PIEZAS EXACTAS DE BASDIAG.PDF + QUICKR.PDF)
  // ==========================================================================
  function getStrokeColor(node, defaultInk) {
    if (!state.colorByRole) return defaultInk;
    const tag = (node.tags && node.tags[0]) || '';
    return tag ? GK.getTag(tag).color : defaultInk;
  }

  function renderTagBadgeSvg(tagCode, cx, cy, isExport) {
    if (!state.showTags || !tagCode) return '';
    const t = GK.getTag(tagCode);
    const w = Math.max(20, tagCode.length * 6.5 + 8);
    return `
      <g class="dg-tag-pill" pointer-events="none">
        <rect x="${cx - w / 2}" y="${cy - 8}" width="${w}" height="14" rx="4" fill="${t.color}" opacity="${isExport ? '0.92' : '0.88'}"></rect>
        <text x="${cx}" y="${cy + 2.5}" text-anchor="middle" font-size="9" font-weight="800" font-family="system-ui, sans-serif" fill="#ffffff">${esc(tagCode)}</text>
      </g>
    `;
  }

  // Envoltura multilínea automática para textos largos en ranuras SVG (bloques de 2–3 líneas)
  function wrapSvgLines(text, maxPx) {
    const str = String(text || '…').trim() || '…';
    const maxChars = Math.max(10, Math.floor((maxPx || 140) / 7.8));
    if (str.length <= maxChars) return [str];
    const words = str.split(/\s+/);
    const lines = [];
    let cur = '';
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      if (!cur) {
        cur = w;
      } else if ((cur.length + 1 + w.length) <= maxChars) {
        cur += ' ' + w;
      } else {
        lines.push(cur);
        cur = w;
      }
    }
    if (cur) lines.push(cur);
    // Limitar a 4 líneas apiladas como máximo para mantener limpieza visual
    if (lines.length > 4) {
      const tail = lines.slice(3).join(' ');
      lines.length = 3;
      lines.push(tail.length > maxChars ? tail.slice(0, maxChars - 1) + '…' : tail);
    }
    return lines;
  }

  function renderSlotTextSvg(node, slotIdx, x, y, anchor, isSelectedNode, isExport, inkColor, maxPx) {
    const txt = (node.slots && node.slots[slotIdx] !== undefined) ? node.slots[slotIdx] : '';
    const isAct = !isExport && isSelectedNode && state.selectedSlotIdx === slotIdx;
    const cls = `dg-slot-text ${isAct ? 'active-slot' : ''}`;
    const fillAttr = isExport ? `fill="${inkColor}"` : '';
    const fontStyle = isExport ? `font-family="Georgia, serif" font-size="14" font-weight="600"` : '';
    const clickAttr = isExport ? '' : `onclick="event.stopPropagation(); DiagrammingStudio.selectSlot('${esc(node.id)}', ${slotIdx})"`;
    const lines = wrapSvgLines(txt || '…', maxPx || 150);
    const lineH = 15.5;
    if (lines.length === 1) {
      return {
        html: `<text x="${x}" y="${y}" text-anchor="${anchor || 'middle'}" class="${cls}" ${fillAttr} ${fontStyle} ${clickAttr}>${esc(lines[0])}</text>`,
        lines: 1,
        topY: y - 14
      };
    }
    const startY = y - (lines.length - 1) * lineH;
    const tspans = lines.map((ln, li) => `<tspan x="${x}" y="${startY + li * lineH}">${esc(ln)}</tspan>`).join('');
    return {
      html: `<text x="${x}" y="${startY}" text-anchor="${anchor || 'middle'}" class="${cls}" ${fillAttr} ${fontStyle} ${clickAttr}>${tspans}</text>`,
      lines: lines.length,
      topY: startY - 14
    };
  }

  // Helper corto que renderiza texto multilínea + etiqueta de parsing siempre encima sin colisión
  function renderSlotWithTag(node, slotIdx, cx, baseY, maxPx, tagCode, anchor, isSelected, isExport, ink) {
    const res = renderSlotTextSvg(node, slotIdx, cx, baseY, anchor || 'middle', isSelected, isExport, ink, maxPx);
    const badge = renderTagBadgeSvg(tagCode, cx, res.topY - 7, isExport);
    return { html: res.html + badge, topY: res.topY - (tagCode && state.showTags ? 16 : 0), lines: res.lines };
  }

  function renderNodeSvg(node, isSelected, opts) {
    const isExport = !!(opts && opts.isExport);
    const dark = !isExport && document.body && document.body.classList.contains('dark-mode');
    const ink = isExport ? '#0f172a' : (dark ? '#e2e8f0' : '#1e293b');
    const stroke = getStrokeColor(node, ink);
    const x = Number(node.x) || 60;
    const y = Number(node.y) || 96;
    const w = Math.max(96, Number(node.width) || 240);
    const sw = isSelected && !isExport ? 2.4 : 1.9;
    const lineAttr = `stroke="${stroke}" stroke-width="${sw}" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
    const dashAttr = `stroke="${stroke}" stroke-width="${Math.max(1.4, sw - 0.3)}" fill="none" stroke-dasharray="5 4" stroke-linecap="round"`;

    let geom = '';
    let bbox = { x: x - 8, y: y - 36, w: w + 16, h: 52 };
    let handlePos = { x: x + w, y: y };
    const t = node.type;
    const s = node.slots || [];
    const tg = node.tags || [];

    if (t === 'clause-sv') {
      const splitX = x + Math.round(w * 0.45);
      const r0 = renderSlotWithTag(node, 0, (x + splitX) / 2, y - 6, (splitX - x) - 10, tg[0], 'middle', isSelected, isExport, ink);
      const r1 = renderSlotWithTag(node, 1, (splitX + x + w) / 2, y - 6, (x + w - splitX) - 10, tg[1], 'middle', isSelected, isExport, ink);
      const barTop = Math.min(y - 22, r0.topY + 8, r1.topY + 8);
      geom += `<line x1="${x}" y1="${y}" x2="${x + w}" y2="${y}" ${lineAttr}></line>`;
      geom += `<line x1="${splitX}" y1="${barTop}" x2="${splitX}" y2="${y + 12}" ${lineAttr}></line>`;
      geom += r0.html + r1.html;
      bbox = { x: x - 8, y: Math.min(y - 36, r0.topY - 4, r1.topY - 4), w: w + 16, h: (y + 16) - Math.min(y - 36, r0.topY - 4, r1.topY - 4) };
    } else if (t === 'clause-svo' || t === 'clause-svpn') {
      // Reparto inteligente de anchos según longitud real de S, V y DO/PN
      const l0 = Math.max(6, Math.min(24, (s[0] || '').length));
      const l1 = Math.max(6, Math.min(18, (s[1] || '').length));
      const l2 = Math.max(8, Math.min(34, (s[2] || '').length));
      const sumL = l0 + l1 + l2;
      const x1 = x + Math.round(w * Math.max(0.22, Math.min(0.42, l0 / sumL)));
      const x2 = x1 + Math.round(w * Math.max(0.20, Math.min(0.36, l1 / sumL)));
      const r0 = renderSlotWithTag(node, 0, (x + x1) / 2, y - 6, (x1 - x) - 10, tg[0], 'middle', isSelected, isExport, ink);
      const r1 = renderSlotWithTag(node, 1, (x1 + x2) / 2, y - 6, (x2 - x1) - 12, tg[1], 'middle', isSelected, isExport, ink);
      const r2 = renderSlotWithTag(node, 2, (x2 + 4 + x + w) / 2, y - 6, (x + w - x2) - 14, tg[2], 'middle', isSelected, isExport, ink);
      const barTop = Math.min(y - 22, r0.topY + 8, r1.topY + 8, r2.topY + 8);
      geom += `<line x1="${x}" y1="${y}" x2="${x + w}" y2="${y}" ${lineAttr}></line>`;
      geom += `<line x1="${x1}" y1="${barTop}" x2="${x1}" y2="${y + 12}" ${lineAttr}></line>`;
      if (t === 'clause-svpn') {
        geom += `<line x1="${x2 - 10}" y1="${barTop + 2}" x2="${x2 + 2}" y2="${y}" ${lineAttr}></line>`;
      } else {
        geom += `<line x1="${x2}" y1="${barTop + 2}" x2="${x2}" y2="${y}" ${lineAttr}></line>`;
      }
      geom += r0.html + r1.html + r2.html;
      const topB = Math.min(y - 36, r0.topY - 4, r1.topY - 4, r2.topY - 4);
      bbox = { x: x - 8, y: topB, w: w + 16, h: (y + 16) - topB };
    } else if (t === 'clause-svoo') {
      const x1 = x + Math.round(w * 0.22);
      const x2 = x + Math.round(w * 0.44);
      const x3 = x + Math.round(w * 0.72);
      const r0 = renderSlotWithTag(node, 0, (x + x1) / 2, y - 6, (x1 - x) - 8, tg[0], 'middle', isSelected, isExport, ink);
      const r1 = renderSlotWithTag(node, 1, (x1 + x2) / 2, y - 6, (x2 - x1) - 8, tg[1], 'middle', isSelected, isExport, ink);
      const r2 = renderSlotWithTag(node, 2, (x2 + x3 - 3) / 2, y - 6, (x3 - x2) - 10, tg[2], 'middle', isSelected, isExport, ink);
      const r3 = renderSlotWithTag(node, 3, (x3 + 3 + x + w) / 2, y - 6, (x + w - x3) - 10, tg[3], 'middle', isSelected, isExport, ink);
      const barTop = Math.min(y - 22, r0.topY + 8, r1.topY + 8, r2.topY + 8, r3.topY + 8);
      geom += `<line x1="${x}" y1="${y}" x2="${x + w}" y2="${y}" ${lineAttr}></line>`;
      geom += `<line x1="${x1}" y1="${barTop}" x2="${x1}" y2="${y + 12}" ${lineAttr}></line>`;
      geom += `<line x1="${x2}" y1="${barTop + 2}" x2="${x2}" y2="${y}" ${lineAttr}></line>`;
      geom += `<line x1="${x3 - 2.5}" y1="${barTop + 2}" x2="${x3 - 2.5}" y2="${y}" ${lineAttr}></line>`;
      geom += `<line x1="${x3 + 2.5}" y1="${barTop + 2}" x2="${x3 + 2.5}" y2="${y}" ${lineAttr}></line>`;
      geom += r0.html + r1.html + r2.html + r3.html;
      const topB = Math.min(y - 36, r0.topY - 4, r1.topY - 4, r2.topY - 4, r3.topY - 4);
      bbox = { x: x - 8, y: topB, w: w + 16, h: (y + 16) - topB };
    } else if (t === 'clause-svoc') {
      const x1 = x + Math.round(w * 0.22);
      const x2 = x + Math.round(w * 0.44);
      const x3 = x + Math.round(w * 0.72);
      const r0 = renderSlotWithTag(node, 0, (x + x1) / 2, y - 6, (x1 - x) - 8, tg[0], 'middle', isSelected, isExport, ink);
      const r1 = renderSlotWithTag(node, 1, (x1 + x2) / 2, y - 6, (x2 - x1) - 8, tg[1], 'middle', isSelected, isExport, ink);
      const r2 = renderSlotWithTag(node, 2, (x2 + x3 - 5) / 2, y - 6, (x3 - x2) - 10, tg[2], 'middle', isSelected, isExport, ink);
      const r3 = renderSlotWithTag(node, 3, (x3 + 4 + x + w) / 2, y - 6, (x + w - x3) - 10, tg[3], 'middle', isSelected, isExport, ink);
      const barTop = Math.min(y - 22, r0.topY + 8, r1.topY + 8, r2.topY + 8, r3.topY + 8);
      geom += `<line x1="${x}" y1="${y}" x2="${x + w}" y2="${y}" ${lineAttr}></line>`;
      geom += `<line x1="${x1}" y1="${barTop}" x2="${x1}" y2="${y + 12}" ${lineAttr}></line>`;
      geom += `<line x1="${x2}" y1="${barTop + 2}" x2="${x2}" y2="${y}" ${lineAttr}></line>`;
      geom += `<line x1="${x3 - 10}" y1="${barTop + 2}" x2="${x3 + 2}" y2="${y}" ${lineAttr}></line>`;
      geom += r0.html + r1.html + r2.html + r3.html;
      const topB = Math.min(y - 36, r0.topY - 4, r1.topY - 4, r2.topY - 4, r3.topY - 4);
      bbox = { x: x - 8, y: topB, w: w + 16, h: (y + 16) - topB };
    } else if (t === 'left-terrace') {
      const dy = 38, dx = 22;
      const r0 = renderSlotWithTag(node, 0, x - dx + w * 0.52, y + dy - 6, w - 16, tg[0], 'middle', isSelected, isExport, ink);
      geom += `<polyline points="${x},${y} ${x - dx},${y + dy} ${x - dx + w},${y + dy}" ${lineAttr}></polyline>`;
      geom += r0.html;
      bbox = { x: x - dx - 6, y: Math.min(y - 4, r0.topY - 4), w: w + 16, h: (y + dy + 10) - Math.min(y - 4, r0.topY - 4) };
      handlePos = { x: x - dx + w, y: y + dy };
    } else if (t === 'prep-phrase') {
      const dy = 40, dx = 22;
      const sx = x - dx + Math.round(w * 0.36);
      const r0 = renderSlotWithTag(node, 0, (x - dx + sx) / 2 + 4, y + dy - 6, (sx - (x - dx)) - 10, tg[0], 'middle', isSelected, isExport, ink);
      const r1 = renderSlotWithTag(node, 1, (sx + x - dx + w) / 2, y + dy - 6, (x - dx + w - sx) - 10, tg[1], 'middle', isSelected, isExport, ink);
      geom += `<polyline points="${x},${y} ${x - dx},${y + dy} ${x - dx + w},${y + dy}" ${lineAttr}></polyline>`;
      geom += `<line x1="${sx}" y1="${Math.min(y + dy - 18, r1.topY + 8)}" x2="${sx}" y2="${y + dy}" ${lineAttr}></line>`;
      geom += r0.html + r1.html;
      bbox = { x: x - dx - 6, y: Math.min(y - 4, r0.topY - 4, r1.topY - 4), w: w + 16, h: (y + dy + 10) - Math.min(y - 4, r0.topY - 4, r1.topY - 4) };
      handlePos = { x: x - dx + w, y: y + dy };
    } else if (t === 'io-terrace') {
      const dy = 38, dx = 22;
      const r0 = renderSlotWithTag(node, 0, x - dx + w * 0.5, y + dy - 6, w - 14, tg[0] || 'IO', 'middle', isSelected, isExport, ink);
      geom += `<line x1="${x}" y1="${y}" x2="${x - dx}" y2="${y + dy}" ${lineAttr}></line>`;
      geom += `<line x1="${x - dx - 16}" y1="${y + dy}" x2="${x - dx + w}" y2="${y + dy}" ${lineAttr}></line>`;
      geom += r0.html;
      bbox = { x: x - dx - 20, y: Math.min(y - 4, r0.topY - 4), w: w + 30, h: (y + dy + 10) - Math.min(y - 4, r0.topY - 4) };
      handlePos = { x: x - dx + w, y: y + dy };
    } else if (t === 'vert-terrace') {
      const dy = 46;
      const hasSecond = !!(s[1] && s[1].trim());
      geom += `<polyline points="${x},${y} ${x},${y + dy} ${x + w},${y + dy}" ${lineAttr}></polyline>`;
      if (hasSecond) {
        const sx = x + Math.round(w * 0.54);
        const r0 = renderSlotWithTag(node, 0, (x + sx) / 2, y + dy - 6, (sx - x) - 10, tg[0], 'middle', isSelected, isExport, ink);
        const r1 = renderSlotWithTag(node, 1, (sx + x + w) / 2, y + dy - 6, (x + w - sx) - 10, tg[1], 'middle', isSelected, isExport, ink);
        geom += `<line x1="${sx}" y1="${Math.min(y + dy - 18, r0.topY + 8, r1.topY + 8)}" x2="${sx}" y2="${y + dy}" ${lineAttr}></line>`;
        geom += r0.html + r1.html;
      } else {
        const r0 = renderSlotWithTag(node, 0, x + w * 0.5, y + dy - 6, w - 14, tg[0] || 'Part', 'middle', isSelected, isExport, ink);
        geom += r0.html;
      }
      bbox = { x: x - 8, y: y - 4, w: w + 16, h: dy + 14 };
      handlePos = { x: x + w, y: y + dy };
    } else if (t === 'inf-terrace') {
      const dy = 46;
      const hasSecond = !!(s[1] && s[1].trim());
      geom += `<polyline points="${x},${y} ${x},${y + dy} ${x + w},${y + dy}" ${lineAttr}></polyline>`;
      geom += `<line x1="${x + 14}" y1="${y + dy - 18}" x2="${x + 14}" y2="${y + dy + 10}" ${lineAttr}></line>`;
      geom += `<line x1="${x + 19}" y1="${y + dy - 18}" x2="${x + 19}" y2="${y + dy + 10}" ${lineAttr}></line>`;
      if (hasSecond) {
        const sx = x + 22 + Math.round((w - 22) * 0.55);
        const r0 = renderSlotWithTag(node, 0, (x + 24 + sx) / 2, y + dy - 6, (sx - x - 28), tg[0] || 'Inf', 'middle', isSelected, isExport, ink);
        const r1 = renderSlotWithTag(node, 1, (sx + x + w) / 2, y + dy - 6, (x + w - sx) - 10, tg[1], 'middle', isSelected, isExport, ink);
        geom += `<line x1="${sx}" y1="${y + dy - 18}" x2="${sx}" y2="${y + dy}" ${lineAttr}></line>`;
        geom += r0.html + r1.html;
      } else {
        const r0 = renderSlotWithTag(node, 0, x + 24 + (w - 24) * 0.5, y + dy - 6, w - 32, tg[0] || 'Inf', 'middle', isSelected, isExport, ink);
        geom += r0.html;
      }
      bbox = { x: x - 8, y: y - 4, w: w + 16, h: dy + 20 };
      handlePos = { x: x + w, y: y + dy };
    } else if (t === 'right-terrace') {
      const dy = 48, diagW = 64;
      const clauseX = x + diagW;
      const clauseW = Math.max(150, w - diagW);
      const svX = clauseX + Math.round(clauseW * 0.42);
      const r0 = renderSlotTextSvg(node, 0, x + diagW * 0.55, y + dy * 0.46, 'middle', isSelected, isExport, ink, 74);
      const r1 = renderSlotWithTag(node, 1, (clauseX + svX) / 2, y + dy - 6, (svX - clauseX) - 10, tg[1], 'middle', isSelected, isExport, ink);
      const r2 = renderSlotWithTag(node, 2, (svX + clauseX + clauseW) / 2, y + dy - 6, (clauseX + clauseW - svX) - 10, tg[2], 'middle', isSelected, isExport, ink);
      geom += `<polyline points="${x},${y} ${clauseX},${y + dy} ${clauseX + clauseW},${y + dy}" ${lineAttr}></polyline>`;
      geom += `<line x1="${svX}" y1="${Math.min(y + dy - 20, r1.topY + 8, r2.topY + 8)}" x2="${svX}" y2="${y + dy + 10}" ${lineAttr}></line>`;
      geom += r0.html + r1.html + r2.html;
      bbox = { x: x - 6, y: y - 4, w: w + 14, h: dy + 18 };
      handlePos = { x: clauseX + clauseW, y: y + dy };
    } else if (t === 'branch-right') {
      const spread = 32, forkX = x + 46;
      const r0 = renderSlotTextSvg(node, 0, forkX + 26, y + 4, 'start', isSelected, isExport, ink, 90);
      const r1 = renderSlotWithTag(node, 1, (forkX + x + w) / 2, y - spread - 6, (x + w - forkX) - 12, tg[1], 'middle', isSelected, isExport, ink);
      const r2 = renderSlotWithTag(node, 2, (forkX + x + w) / 2, y + spread - 6, (x + w - forkX) - 12, tg[2], 'middle', isSelected, isExport, ink);
      geom += `<polyline points="${x},${y} ${forkX},${y - spread} ${x + w},${y - spread}" ${lineAttr}></polyline>`;
      geom += `<polyline points="${x},${y} ${forkX},${y + spread} ${x + w},${y + spread}" ${lineAttr}></polyline>`;
      geom += `<line x1="${forkX + 6}" y1="${y - spread}" x2="${forkX + 6}" y2="${y + spread}" ${dashAttr}></line>`;
      geom += r0.html + r1.html + r2.html;
      bbox = { x: x - 6, y: y - spread - 34, w: w + 14, h: spread * 2 + 46 };
      handlePos = { x: x + w, y: y };
    } else if (t === 'branch-left') {
      const spread = 32, joinX = x + w - 46;
      const r0 = renderSlotTextSvg(node, 0, joinX - 24, y + 4, 'end', isSelected, isExport, ink, 90);
      const r1 = renderSlotWithTag(node, 1, (x + joinX) / 2, y - spread - 6, (joinX - x) - 12, tg[1], 'middle', isSelected, isExport, ink);
      const r2 = renderSlotWithTag(node, 2, (x + joinX) / 2, y + spread - 6, (joinX - x) - 12, tg[2], 'middle', isSelected, isExport, ink);
      geom += `<polyline points="${x},${y - spread} ${joinX},${y - spread} ${x + w},${y}" ${lineAttr}></polyline>`;
      geom += `<polyline points="${x},${y + spread} ${joinX},${y + spread} ${x + w},${y}" ${lineAttr}></polyline>`;
      geom += `<line x1="${joinX - 6}" y1="${y - spread}" x2="${joinX - 6}" y2="${y + spread}" ${dashAttr}></line>`;
      geom += r0.html + r1.html + r2.html;
      bbox = { x: x - 6, y: y - spread - 34, w: w + 14, h: spread * 2 + 46 };
      handlePos = { x: x + w, y: y };
    } else if (t === 'pedestal') {
      const lift = 46, stemX = x + 16, topY = y - lift;
      geom += `<polyline points="${stemX - 8},${y} ${stemX},${y - 12} ${stemX + 8},${y}" ${lineAttr}></polyline>`;
      geom += `<line x1="${stemX}" y1="${y - 12}" x2="${stemX}" y2="${topY}" ${lineAttr}></line>`;
      geom += `<line x1="${stemX}" y1="${topY}" x2="${x + w}" y2="${topY}" ${lineAttr}></line>`;
      const hasThird = !!(s[2] && s[2].trim());
      if (s[0] === '||') {
        geom += `<line x1="${stemX + 12}" y1="${topY - 14}" x2="${stemX + 12}" y2="${topY + 10}" ${lineAttr}></line>`;
        geom += `<line x1="${stemX + 17}" y1="${topY - 14}" x2="${stemX + 17}" y2="${topY + 10}" ${lineAttr}></line>`;
      } else if (s[0]) {
        geom += renderSlotTextSvg(node, 0, stemX + 6, y - 20, 'start', isSelected, isExport, ink, 90).html;
      }
      if (hasThird) {
        const sx = stemX + Math.round((w - 16) * 0.48);
        const r1 = renderSlotWithTag(node, 1, (stemX + 14 + sx) / 2, topY - 6, (sx - stemX - 18), tg[1] || 'S', 'middle', isSelected, isExport, ink);
        const r2 = renderSlotWithTag(node, 2, (sx + x + w) / 2, topY - 6, (x + w - sx) - 10, tg[2], 'middle', isSelected, isExport, ink);
        geom += `<line x1="${sx}" y1="${Math.min(topY - 18, r1.topY + 8, r2.topY + 8)}" x2="${sx}" y2="${topY + 9}" ${lineAttr}></line>`;
        geom += r1.html + r2.html;
      } else {
        geom += renderSlotWithTag(node, 1, (stemX + 16 + x + w) / 2, topY - 6, w - 34, tg[1] || 'S', 'middle', isSelected, isExport, ink).html;
      }
      bbox = { x: x - 4, y: topY - 34, w: w + 12, h: lift + 42 };
      handlePos = { x: x + w, y: topY };
    } else if (t === 'shelf') {
      const drop = 48;
      const r0 = renderSlotWithTag(node, 0, x + w * 0.5, y - 6, w - 12, tg[0], 'middle', isSelected, isExport, ink);
      geom += `<line x1="${x}" y1="${y}" x2="${x + w}" y2="${y}" ${lineAttr}></line>`;
      geom += `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + drop}" ${dashAttr}></line>`;
      geom += r0.html;
      bbox = { x: x - 8, y: Math.min(y - 34, r0.topY - 4), w: w + 16, h: (y + drop + 6) - Math.min(y - 34, r0.topY - 4) };
      handlePos = { x: x + w, y: y };
    } else if (t === 'connector') {
      const dy = 44, dx = 42;
      const sx1 = x + dx + Math.round((w - dx) * 0.34);
      const hasThird = !!(s[2] && s[2].trim());
      const sx2 = x + dx + Math.round((w - dx) * 0.68);
      geom += `<line x1="${x}" y1="${y}" x2="${x + dx}" y2="${y + dy}" ${dashAttr}></line>`;
      geom += `<line x1="${x + dx}" y1="${y + dy}" x2="${x + w}" y2="${y + dy}" ${lineAttr}></line>`;
      geom += `<line x1="${sx1}" y1="${y + dy - 18}" x2="${sx1}" y2="${y + dy + 9}" ${lineAttr}></line>`;
      if (hasThird) {
        const r0 = renderSlotWithTag(node, 0, (x + dx + sx1) / 2, y + dy - 6, (sx1 - x - dx) - 8, tg[0] || 'Rel', 'middle', isSelected, isExport, ink);
        const r1 = renderSlotWithTag(node, 1, (sx1 + sx2) / 2, y + dy - 6, (sx2 - sx1) - 8, tg[1], 'middle', isSelected, isExport, ink);
        const r2 = renderSlotWithTag(node, 2, (sx2 + x + w) / 2, y + dy - 6, (x + w - sx2) - 8, tg[2], 'middle', isSelected, isExport, ink);
        geom += `<line x1="${sx2}" y1="${Math.min(y + dy - 18, r1.topY + 8, r2.topY + 8)}" x2="${sx2}" y2="${y + dy}" ${lineAttr}></line>`;
        geom += r0.html + r1.html + r2.html;
      } else {
        const r0 = renderSlotWithTag(node, 0, (x + dx + sx1) / 2, y + dy - 6, (sx1 - x - dx) - 8, tg[0] || 'Rel', 'middle', isSelected, isExport, ink);
        const r1 = renderSlotWithTag(node, 1, (sx1 + x + w) / 2, y + dy - 6, (x + w - sx1) - 10, tg[1], 'middle', isSelected, isExport, ink);
        geom += r0.html + r1.html;
      }
      bbox = { x: x - 6, y: y - 4, w: w + 14, h: dy + 18 };
      handlePos = { x: x + w, y: y + dy };
    } else if (t === 'appositive') {
      const r0 = renderSlotWithTag(node, 0, (x + 20 + x + w) / 2, y - 6, w - 26, tg[0] || 'App', 'middle', isSelected, isExport, ink);
      geom += `<line x1="${x}" y1="${y - 4}" x2="${x + 14}" y2="${y - 4}" ${lineAttr}></line>`;
      geom += `<line x1="${x}" y1="${y + 2}" x2="${x + 14}" y2="${y + 2}" ${lineAttr}></line>`;
      geom += `<line x1="${x + 20}" y1="${y}" x2="${x + w}" y2="${y}" ${lineAttr}></line>`;
      geom += r0.html;
      bbox = { x: x - 6, y: Math.min(y - 34, r0.topY - 4), w: w + 14, h: (y + 12) - Math.min(y - 34, r0.topY - 4) };
      handlePos = { x: x + w, y: y };
    } else if (t === 'omission') {
      const r0 = renderSlotWithTag(node, 0, x + w * 0.5, y - 6, w - 10, tg[0], 'middle', isSelected, isExport, ink);
      geom += `<line x1="${x}" y1="${y}" x2="${x + w}" y2="${y}" ${lineAttr}></line>`;
      geom += r0.html;
      bbox = { x: x - 6, y: Math.min(y - 34, r0.topY - 4), w: w + 14, h: (y + 12) - Math.min(y - 34, r0.topY - 4) };
      handlePos = { x: x + w, y: y };
    } else if (t === 'indep-brackets') {
      const drop = 34, by = y + drop, bx = x + 28, bw = Math.max(150, w - 28);
      const splitX = bx + Math.round(bw * 0.45);
      const r0 = renderSlotTextSvg(node, 0, (bx + 4 + splitX) / 2, by - 6, 'middle', isSelected, isExport, ink, (splitX - bx - 10));
      const r1 = renderSlotTextSvg(node, 1, (splitX + bx + bw - 4) / 2, by - 6, 'middle', isSelected, isExport, ink, (bx + bw - splitX - 10));
      geom += `<polyline points="${x},${y} ${x},${by} ${bx - 8},${by}" ${dashAttr}></polyline>`;
      geom += `<polyline points="${bx + 2},${by - 24} ${bx - 6},${by - 24} ${bx - 6},${by + 16} ${bx + 2},${by + 16}" ${lineAttr}></polyline>`;
      geom += `<polyline points="${bx + bw - 2},${by - 24} ${bx + bw + 6},${by - 24} ${bx + bw + 6},${by + 16} ${bx + bw - 2},${by + 16}" ${lineAttr}></polyline>`;
      geom += `<line x1="${bx + 4}" y1="${by}" x2="${bx + bw - 4}" y2="${by}" ${lineAttr}></line>`;
      geom += `<line x1="${splitX}" y1="${by - 18}" x2="${splitX}" y2="${by + 10}" ${lineAttr}></line>`;
      geom += r0.html + r1.html;
      bbox = { x: x - 6, y: y - 4, w: w + 18, h: drop + 26 };
      handlePos = { x: bx + bw + 6, y: by };
    }

    const selBox = !isExport
      ? `<rect class="dg-sel-box" x="${bbox.x}" y="${bbox.y}" width="${bbox.w}" height="${bbox.h}" rx="7" fill="transparent" stroke="transparent"></rect>`
      : '';
    const resizeHandle = (!isExport && isSelected)
      ? `<circle class="dg-resize-handle" cx="${handlePos.x}" cy="${handlePos.y}" r="6" fill="#0d9488" stroke="#ffffff" stroke-width="2" data-resize-id="${esc(node.id)}"><title>Arrastra horizontalmente para cambiar el ancho</title></circle>`
      : '';

    const warnMsg = !isExport ? (reviewWarnNodes[node.id] || '') : '';
    const warnHalo = warnMsg
      ? `<rect x="${bbox.x - 3}" y="${bbox.y - 3}" width="${bbox.w + 6}" height="${bbox.h + 6}" rx="9" fill="rgba(234,88,12,0.06)" stroke="#ea580c" stroke-width="2" stroke-dasharray="5 3"><title>⚠️ ${esc(warnMsg)}</title></rect>`
      : '';

    return `
      <g class="dg-node-group ${isSelected && !isExport ? 'selected' : ''} ${warnMsg ? 'ebi-dg-warn' : ''}" data-node-id="${esc(node.id)}"
        ${isExport ? '' : `onpointerdown="DiagrammingStudio.onNodePointerDown(event, '${esc(node.id)}')"`}>
        ${warnHalo}
        ${selBox}
        ${geom}
        ${resizeHandle}
      </g>
    `;
  }

  function computeCanvasSize() {
    let maxX = 860, maxY = 440;
    (state.nodes || []).forEach(n => {
      const right = (Number(n.x) || 0) + (Number(n.width) || 240) + 120;
      const bot = (Number(n.y) || 0) + 140;
      if (right > maxX) maxX = right;
      if (bot > maxY) maxY = bot;
    });
    return { w: maxX, h: maxY };
  }

  function buildFullSvgString(isExport) {
    const dim = computeCanvasSize();
    const scale = isExport ? 1 : (state.zoom || 1);
    const svgW = Math.round(dim.w * scale);
    const svgH = Math.round(dim.h * scale);
    const header = isExport
      ? `<rect x="0" y="0" width="${dim.w}" height="${dim.h}" fill="#ffffff"></rect>
         <text x="28" y="28" font-family="system-ui, sans-serif" font-size="14" font-weight="800" fill="#1e3c72">${esc(state.passageRef)} — Diagrama Gramatical (Reed-Kellogg / BASDIAG)</text>`
      : '';
    const nodesMarkup = (state.nodes || []).map(n => renderNodeSvg(n, n.id === state.selectedNodeId, { isExport })).join('');
    return `<svg id="${isExport ? 'dg-export-svg' : 'dg-canvas-svg'}" class="dg-canvas-svg" xmlns="http://www.w3.org/2000/svg" width="${svgW}" height="${svgH}" viewBox="0 0 ${dim.w} ${dim.h}">${header}${nodesMarkup}</svg>`;
  }

  // ==========================================================================
  // INTERACCIÓN EN LIENZO
  // ==========================================================================
  function getSvgPoint(evt) {
    const svg = document.getElementById('dg-canvas-svg');
    if (!svg) return { x: 0, y: 0 };
    const r = svg.getBoundingClientRect();
    const z = state.zoom || 1;
    return { x: (evt.clientX - r.left) / z, y: (evt.clientY - r.top) / z };
  }

  function onNodePointerDown(evt, nodeId) {
    if (evt.button !== 0) return;
    const node = state.nodes.find(n => n.id === nodeId);
    if (!node) return;
    const isResize = evt.target && evt.target.getAttribute && evt.target.getAttribute('data-resize-id');
    const pt = getSvgPoint(evt);

    state.selectedNodeId = nodeId;
    if (state.selectedSlotIdx >= (node.slots || []).length) state.selectedSlotIdx = 0;

    pushUndo();
    dragCtx = {
      mode: isResize ? 'resize' : 'move',
      nodeId,
      startSvgX: pt.x, startSvgY: pt.y,
      origX: Number(node.x) || 60, origY: Number(node.y) || 96, origW: Number(node.width) || 240,
      moved: false
    };

    const onMove = (e) => {
      if (!dragCtx) return;
      const cur = getSvgPoint(e);
      const dx = cur.x - dragCtx.startSvgX;
      const dy = cur.y - dragCtx.startSvgY;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) dragCtx.moved = true;
      const n = state.nodes.find(x => x.id === dragCtx.nodeId);
      if (!n) return;
      if (dragCtx.mode === 'resize') n.width = Math.max(96, snap(dragCtx.origW + dx));
      else { n.x = Math.max(36, snap(dragCtx.origX + dx)); n.y = Math.max(36, snap(dragCtx.origY + dy)); }
      const shell = document.getElementById('dg-canvas-shell');
      if (shell) shell.innerHTML = buildFullSvgString(false);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (dragCtx && !dragCtx.moved) undoStack.pop();
      dragCtx = null;
      saveStorage();
      render();
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  function selectSlot(nodeId, slotIdx) {
    state.selectedNodeId = nodeId;
    state.selectedSlotIdx = Number(slotIdx) || 0;
    state.rightTab = 'inspector';
    render();
    const inp = document.getElementById(`dg-slot-inp-${state.selectedSlotIdx}`);
    if (inp) { inp.focus(); inp.select(); }
  }

  function addPiece(pieceId, attachToSelected) {
    const def = GK.getPiece(pieceId);
    if (!def) return;
    pushUndo();
    const sel = state.nodes.find(n => n.id === state.selectedNodeId);
    let x = 72, y = 108;
    if (sel && attachToSelected) {
      if (pieceId === 'shelf') { x = sel.x; y = Math.max(48, sel.y - 60); }
      else if (pieceId === 'appositive' || pieceId === 'branch-right') { x = snap(sel.x + (sel.width || 240)); y = sel.y; }
      else if (pieceId === 'pedestal') { x = snap(sel.x + Math.round((sel.width || 240) * 0.65)); y = sel.y; }
      else {
        x = snap(sel.x + Math.round((sel.width || 240) * 0.45));
        y = sel.y + (sel.type.includes('terrace') || sel.type === 'prep-phrase' ? 48 : 0);
      }
    } else if (state.nodes.length) {
      const last = state.nodes[state.nodes.length - 1];
      x = snap(Math.min(420, (last.x || 72) + 24));
      y = snap((last.y || 96) + 60);
    }
    const newNode = {
      id: uid(), type: def.id, x, y, width: def.defaultWidth,
      slots: def.defaultSlots.slice(), tags: def.defaultTags.slice(), note: ''
    };
    state.nodes.push(newNode);
    state.selectedNodeId = newNode.id;
    state.selectedSlotIdx = 0;
    state.rightTab = 'inspector';
    saveStorage();
    render();
  }

  function updateSelectedSlot(slotIdx, value) {
    const node = state.nodes.find(n => n.id === state.selectedNodeId);
    if (!node) return;
    node.slots[slotIdx] = value;
    saveStorage();
    const shell = document.getElementById('dg-canvas-shell');
    if (shell) shell.innerHTML = buildFullSvgString(false);
  }

  function updateSelectedTag(slotIdx, tagCode) {
    const node = state.nodes.find(n => n.id === state.selectedNodeId);
    if (!node) return;
    node.tags = node.tags || [];
    node.tags[slotIdx] = tagCode;
    saveStorage();
    render();
  }

  function updateSelectedNote(val) {
    const node = state.nodes.find(n => n.id === state.selectedNodeId);
    if (!node) return;
    node.note = val;
    saveStorage();
  }

  function nudgeSelected(dx, dy, dw) {
    const node = state.nodes.find(n => n.id === state.selectedNodeId);
    if (!node) return;
    pushUndo();
    if (dx) node.x = Math.max(24, snap((node.x || 60) + dx));
    if (dy) node.y = Math.max(24, snap((node.y || 96) + dy));
    if (dw) node.width = Math.max(96, snap((node.width || 240) + dw));
    saveStorage();
    render();
  }

  function duplicateSelected() {
    const node = state.nodes.find(n => n.id === state.selectedNodeId);
    if (!node) return;
    pushUndo();
    const copy = JSON.parse(JSON.stringify(node));
    copy.id = uid();
    copy.x = snap((copy.x || 60) + 24);
    copy.y = snap((copy.y || 96) + 48);
    state.nodes.push(copy);
    state.selectedNodeId = copy.id;
    saveStorage();
    render();
  }

  function deleteSelected() {
    if (!state.selectedNodeId) return;
    pushUndo();
    state.nodes = state.nodes.filter(n => n.id !== state.selectedNodeId);
    state.selectedNodeId = state.nodes[0] ? state.nodes[0].id : null;
    state.selectedSlotIdx = 0;
    saveStorage();
    render();
  }

  function insertWordFromBank(word, replaceMode) {
    const node = state.nodes.find(n => n.id === state.selectedNodeId);
    if (!node) {
      addPiece('clause-svo', false);
      return insertWordFromBank(word, true);
    }
    pushUndo();
    const idx = Math.min(state.selectedSlotIdx || 0, (node.slots || []).length - 1);
    const cur = String(node.slots[idx] || '').trim();
    const isPlaceholder = /^(sujeto|verbo|objeto directo|modificador|predicativo|rama superior|rama inferior|en|objeto prep\.|participio|complemento|porque|vocativo \/ conj\.|aposición|…)$/i.test(cur);
    node.slots[idx] = (replaceMode || !cur || isPlaceholder) ? word : `${cur} ${word}`;
    saveStorage();
    render();
  }

  function runAutoDiagramOffline() {
    if (!state.rawText || !state.rawText.trim()) {
      alert('Carga primero un pasaje bíblico desde la barra superior 📖 PASAJE o en el Paso 0.');
      return;
    }
    pushUndo();
    const upstream = window.EBICrossContext?.buildDiagramFromUpstream?.(state.passageRef, state.rawText);
    if (upstream && Array.isArray(upstream.nodes) && upstream.nodes.length) {
      state.nodes = upstream.nodes;
      lastCrossNotice = {
        tone: 'ok',
        text: `🔗 Auto-diagramado construido usando tu trabajo previo en ${upstream.sourceSummary} (${state.nodes.length} piezas Reed-Kellogg).`
      };
    } else {
      state.nodes = Engine.autoDiagramOffline(state.rawText);
      lastCrossNotice = null;
    }
    state.selectedNodeId = state.nodes[0] ? state.nodes[0].id : null;
    state.selectedSlotIdx = 0;
    state.currentStep = 1;
    state.feedback = null;
    saveStorage();
    render();
  }

  function clearCanvas() {
    if (state.nodes.length && !confirm('¿Vaciar las piezas del lienzo para diagramar desde cero?')) return;
    pushUndo();
    state.nodes = [];
    state.selectedNodeId = null;
    saveStorage();
    render();
  }

  // ==========================================================================
  // REVISOR OFFLINE + TUTOR IA + AUTO-DIAGRAMACIÓN IA + STRONG + PUENTE AI
  // ==========================================================================
  function runOfflineReview(silentToast) {
    const res = Engine.reviewDiagramOffline(state);
    reviewWarnNodes = Object.assign({}, res.warnNodes || {});
    const warnCount = Object.keys(reviewWarnNodes).length;
    state.feedback = Object.assign({ source: 'offline' }, res);
    state.rightTab = 'tutor';
    if (!silentToast && warnCount > 0) {
      lastCrossNotice = {
        tone: 'warn',
        text: `⚠️ Revisión lista: cobertura ${res.coveragePct}% y ${warnCount} pieza(s) resaltada(s) para verificar su rol. Puedes ajustarlas o continuar libremente.`
      };
    }
    render();
    return { res, warnCount };
  }

  function completeMissingWordsOffline() {
    if (!state.rawText || !state.rawText.trim()) {
      alert('Carga primero un pasaje bíblico.');
      return 0;
    }
    if (!state.nodes || !state.nodes.length) {
      runAutoDiagramOffline();
      return state.nodes.length;
    }
    const revBefore = Engine.reviewDiagramOffline(state);
    const missing = Array.isArray(revBefore.missingWords) ? revBefore.missingWords : [];
    if (!missing.length) {
      const { warnCount } = runOfflineReview(true);
      lastCrossNotice = {
        tone: warnCount > 0 ? 'warn' : 'ok',
        text: `🧩 Todas las palabras del pasaje ya están ubicadas (100%).${warnCount > 0 ? ` Hay ${warnCount} pieza(s) resaltada(s) para tu revisión manual.` : ' ¡Excelente trabajo!'}`
      };
      render();
      return 0;
    }

    pushUndo();
    const maxY = state.nodes.reduce((m, n) => Math.max(m, (Number(n.y) || 0) + 95), 220);
    const LX = window.ExegesisLinguistics;
    let curX = 60, curY = maxY + 24, added = 0;

    for (let i = 0; i < missing.length; i++) {
      const w = missing[i];
      const tokInfo = (LX && typeof LX.analyzeTokensOffline === 'function') ? LX.analyzeTokensOffline(w)[0] : null;
      const isPrep = tokInfo && (tokInfo.catId === 'preposicion' || tokInfo.catId === 'genitivo');
      if (isPrep && i + 1 < missing.length) {
        const objW = missing[i + 1];
        state.nodes.push({
          id: uid('dg_'),
          type: 'prep-phrase',
          x: curX,
          y: curY,
          width: 170,
          slots: [w, objW],
          tag: 'Prep|OP',
          note: 'Completado automáticamente (arrastra para colgar donde corresponda)'
        });
        i++;
        added++;
        curX += 195;
      } else {
        state.nodes.push({
          id: uid('dg_'),
          type: 'left-terrace',
          x: curX,
          y: curY,
          width: 130,
          slots: [w],
          tag: (tokInfo && tokInfo.catLabel) ? tokInfo.catLabel : 'Mod.',
          note: 'Completado automáticamente (arrastra para colgar donde corresponda)'
        });
        added++;
        curX += 150;
      }
      if (curX > 700) { curX = 60; curY += 92; }
    }

    const { warnCount } = runOfflineReview(true);
    lastCrossNotice = {
      tone: warnCount > 0 ? 'warn' : 'ok',
      text: `🧩 Completadas ${missing.length} palabra(s) faltante(s) en ${added} pieza(s) nueva(s) debajo de tu diagrama (sin tocar tus piezas actuales).${warnCount > 0 ? ` Hay ${warnCount} pieza(s) resaltada(s) para revisar.` : ''} (Puedes continuar o deshacer con ↶).`
    };
    saveStorage();
    render();
    return added;
  }

  function clearReviewHighlights() {
    reviewWarnNodes = {};
    lastCrossNotice = null;
    render();
  }

  async function askAiCoach(kind) {
    const g = getGlobalAiSettings();
    if (!g.ready) { alert('Configura tu API Key en «⚙️ Configuración Global → IA y APIs».'); return; }
    aiBusy = true;
    state.rightTab = 'tutor';
    render();
    try {
      const nodesDesc = state.nodes.map(n => `${n.type}: [${(n.slots || []).join(' | ')}]`).join('\n');
      const prompt = [
        Engine.buildMasterSystemPrompt(),
        `\nPasaje (${state.passageRef}):\n${state.rawText}`,
        `\nDiagrama actual del estudiante:\n${nodesDesc || '(lienzo vacío)'}`,
        kind === 'hint'
          ? '\nDa 3 pistas prácticas concretas (sin darlo todo resuelto) para mejorar el núcleo S|V y el colgado de terrazas/modificadores.'
          : '\nEvalúa rigurosamente este diagrama Reed-Kellogg / BASDIAG: 1) Núcleo Sujeto|Verbo y patrón de oración, 2) Exactitud de cada terraza/modificador, 3) Contabilidad de palabras y valor exegético.'
      ].join('\n');
      const reply = await callAi(prompt, false);
      state.feedback = { source: 'ai', ok: true, summary: reply.trim(), items: [] };
    } catch (err) {
      state.feedback = { source: 'ai', ok: false, summary: `Error IA: ${err.message}`, items: [] };
    } finally {
      aiBusy = false;
      render();
    }
  }

  async function runAiAutoDiagram() {
    const g = getGlobalAiSettings();
    if (!g.ready) { alert('Configura tu API Key en «⚙️ Configuración Global → IA y APIs».'); return; }
    aiBusy = true;
    render();
    try {
      const allowedTypes = GK.PIECES.map(p => p.id).join(', ');
      const prompt = [
        Engine.buildMasterSystemPrompt(),
        `\nAnaliza y diagrama el siguiente pasaje (${state.passageRef}):\n${state.rawText}`,
        `\nDevuelve EXCLUSIVAMENTE un JSON: {"nodes":[{"type":"<uno de: ${allowedTypes}>","x":72,"y":108,"width":360,"slots":["..."],"tags":["S","Vt","DO"],"note":"..."}],"explanation":"breve resumen sintáctico"}`,
        'Coordenadas: línea base principal en x=72, y=108; estantes de conjunción/vocativo arriba en y=48; terrazas colgantes debajo de su palabra anfitriona (y=108, y=156, y=204…). Todas las palabras del texto deben estar representadas.'
      ].join('\n');
      const txt = await callAi(prompt, true);
      const parsed = JSON.parse(txt.replace(/^```json\s*|\s*```$/g, '').trim());
      if (parsed && Array.isArray(parsed.nodes) && parsed.nodes.length) {
        pushUndo();
        state.nodes = parsed.nodes.map(n => ({
          id: uid(),
          type: GK.PIECES.some(p => p.id === n.type) ? n.type : 'left-terrace',
          x: Math.max(36, snap(Number(n.x) || 72)),
          y: Math.max(36, snap(Number(n.y) || 108)),
          width: Math.max(108, snap(Number(n.width) || 240)),
          slots: Array.isArray(n.slots) ? n.slots.map(String) : [''],
          tags: Array.isArray(n.tags) ? n.tags.map(String) : [],
          note: String(n.note || '')
        }));
        state.selectedNodeId = state.nodes[0].id;
        state.currentStep = 1;
        state.feedback = { source: 'ai', ok: true, summary: parsed.explanation || 'Diagrama generado con IA (puedes arrastrar y ajustar cada pieza).', items: [] };
        state.rightTab = 'tutor';
        saveStorage();
      }
    } catch (err) {
      alert('No se pudo generar el diagrama con IA: ' + err.message);
    } finally {
      aiBusy = false;
      render();
    }
  }

  function onWordContextMenu(ev, word) {
    ev.preventDefault();
    ev.stopPropagation();
    const clean = Engine.stripVerseNumbers(word).replace(/^[,.;:!?«»"“”‘’'(\[\{—–-]+|[,.;:!?«»"“”‘’')\]\}—–-]+$/g, '').trim();
    if (!clean) return;
    ctxState = {
      x: Math.min(window.innerWidth - 260, Math.max(10, ev.clientX)),
      y: Math.min(window.innerHeight - 210, Math.max(10, ev.clientY)),
      word: clean
    };
    render();
  }

  function closeCtxMenu() {
    if (ctxState) { ctxState = null; render(); }
  }

  function openConcordanceInLexicon(word) {
    ctxState = null;
    const clean = Engine.stripVerseNumbers(word).replace(/^[,.;:!?«»"“”‘’'(\[\{—–-]+|[,.;:!?«»"“”‘’')\]\}—–-]+$/g, '').trim();
    state.rightTab = 'lexicon';
    render();
    if (window.EBIConcordance) {
      const bm = state.bibleMeta || {};
      window.EBIConcordance.lookupInStudio('diagram', {
        word: clean,
        bookName: bm.bookName || '',
        chapter: bm.chapter || 1,
        verse: bm.vStart || '1',
        testament: bm.testament || 'NT',
        abbrev: bm.abbrev || ''
      });
    }
  }

  function renderCtxMenu() {
    if (!ctxState) return '';
    return `
      <div class="st-ctx-backdrop" onclick="DiagrammingStudio.closeCtxMenu()">
        <div class="st-ctx-menu" style="left:${ctxState.x}px;top:${ctxState.y}px;" onclick="event.stopPropagation()">
          <div class="st-ctx-head">«${esc(ctxState.word)}»</div>
          <button type="button" class="st-ctx-item" onclick="DiagrammingStudio.openConcordanceInLexicon('${esc(ctxState.word)}')">📖 Concordancia &amp; Strong aquí (Léxico)</button>
          <button type="button" class="st-ctx-item" onclick="DiagrammingStudio.openStrongSearch('${esc(ctxState.word)}')">🔍 Buscar Strong (LogosKlogos)</button>
          <button type="button" class="st-ctx-item" onclick="DiagrammingStudio.openInterlinear()">📖 Ver capítulo en Interlineal</button>
        </div>
      </div>
    `;
  }

  function openStrongSearch(word, testament) {
    const clean = Engine.stripVerseNumbers(word).replace(/[^\p{L}]/gu, '');
    if (!clean) return;
    const test = testament || (state.bibleMeta && state.bibleMeta.testament) || 'NT';
    const url = test === 'AT'
      ? `https://logosklogos.com/strong_hebrew?search=${encodeURIComponent(clean)}`
      : `https://logosklogos.com/strongcodes?search=${encodeURIComponent(clean)}`;
    window.open(url, '_blank', 'noopener');
  }

  function openInterlinear() {
    const m = state.bibleMeta || { testament: 'NT', abbrev: 'Jn', chapter: 3 };
    window.open(`https://logosklogos.com/interlinears/${m.testament || 'NT'}/${m.abbrev || 'Jn'}/${m.chapter || 1}`, '_blank', 'noopener');
  }

  function sendToAiAssistant() {
    const lines = [
      `🔬 DIAGRAMACIÓN SINTÁCTICA (REED-KELLOGG / BASDIAG) — ${state.passageRef}`,
      `Texto: ${Engine.stripVerseNumbers(state.rawText)}`,
      '',
      'Piezas en el diagrama:',
      ...state.nodes.map((n, i) => `${i + 1}. [${GK.getPiece(n.type).code}] ${(n.slots || []).join(' | ')}${n.note ? ` — ${n.note}` : ''}`),
      state.summaryNote ? `\nObservación del estudiante: ${state.summaryNote}` : '',
      '',
      'Por favor verifica la sintaxis (sujeto, verbo principal, objetos, participios, frases preposicionales y cláusulas subordinadas) y profundiza en el texto original griego/hebreo.'
    ].filter(Boolean).join('\n');

    const aiTabBtn = Array.from(document.querySelectorAll('.mesaInteractiva-btn')).find(b => (b.getAttribute('onclick') || '').includes('mesa-ai'));
    if (aiTabBtn && typeof window.openSubTab === 'function') {
      window.openSubTab({ currentTarget: aiTabBtn }, 'mesa-ai', 'mesa-tab');
    }
    const aiInput = document.getElementById('aiInput');
    if (aiInput) {
      aiInput.value = lines;
      aiInput.focus();
      aiInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  // ==========================================================================
  // GUARDAR / CARGAR + EXPORTACIÓN (SVG / PNG / PDF V/H / JSON)
  // ==========================================================================
  function saveCurrentStudy() {
    const list = getSavedList();
    const title = prompt('Nombre para guardar este diagrama:', state.passageRef || 'Mi Diagrama');
    if (!title) return;
    list.unshift({
      id: uid(),
      title: title.trim(),
      savedAt: new Date().toLocaleString(),
      passageRef: state.passageRef,
      bibleMeta: state.bibleMeta,
      rawText: state.rawText,
      nodes: JSON.parse(JSON.stringify(state.nodes)),
      summaryNote: state.summaryNote || ''
    });
    setSavedList(list.slice(0, 40));
    render();
  }

  function loadSavedStudy(id) {
    const found = getSavedList().find(x => x.id === id);
    if (!found) return;
    pushUndo();
    state.passageRef = found.passageRef;
    state.bibleMeta = found.bibleMeta || state.bibleMeta;
    state.rawText = found.rawText;
    state.nodes = JSON.parse(JSON.stringify(found.nodes || []));
    state.summaryNote = found.summaryNote || '';
    state.selectedNodeId = state.nodes[0] ? state.nodes[0].id : null;
    state.savedModalOpen = false;
    state.currentStep = 1;
    saveStorage();
    render();
  }

  function deleteSavedStudy(id) {
    setSavedList(getSavedList().filter(x => x.id !== id));
    render();
  }

  function safeFilename(ext) {
    return 'diagrama_' + String(state.passageRef || 'estudio').replace(/[^a-zA-Z0-9]+/g, '_').toLowerCase() + '.' + ext;
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportSvg() {
    exportMenuOpen = false;
    downloadBlob(new Blob([buildFullSvgString(true)], { type: 'image/svg+xml;charset=utf-8' }), safeFilename('svg'));
    render();
  }

  function exportJson() {
    exportMenuOpen = false;
    downloadBlob(new Blob([JSON.stringify({
      type: 'EBI_DIAGRAMMING_V1', passageRef: state.passageRef, bibleMeta: state.bibleMeta,
      rawText: state.rawText, nodes: state.nodes, summaryNote: state.summaryNote
    }, null, 2)], { type: 'application/json' }), safeFilename('json'));
    render();
  }

  function renderSvgToPngDataUrl() {
    return new Promise((resolve, reject) => {
      const dim = computeCanvasSize();
      const svgStr = buildFullSvgString(true);
      const img = new Image();
      const url = URL.createObjectURL(new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' }));
      img.onload = () => {
        const scale = 2;
        const canvas = document.createElement('canvas');
        canvas.width = dim.w * scale; canvas.height = dim.h * scale;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.scale(scale, scale); ctx.drawImage(img, 0, 0);
        URL.revokeObjectURL(url);
        resolve({ dataUrl: canvas.toDataURL('image/png'), w: dim.w, h: dim.h });
      };
      img.onerror = (e) => { URL.revokeObjectURL(url); reject(e); };
      img.src = url;
    });
  }

  async function exportPng() {
    exportMenuOpen = false; exportBusy = true; render();
    try {
      const { dataUrl } = await renderSvgToPngDataUrl();
      const a = document.createElement('a'); a.href = dataUrl; a.download = safeFilename('png');
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
    } catch (e) { alert('No se pudo exportar PNG: ' + e.message); }
    finally { exportBusy = false; render(); }
  }

  async function exportPdf(orientation) {
    exportMenuOpen = false;
    if (!window.jspdf || !window.jspdf.jsPDF) { alert('jsPDF aún está cargando. Puedes exportar SVG o PNG ahora.'); return; }
    exportBusy = true; render();
    try {
      const { dataUrl, w, h } = await renderSvgToPngDataUrl();
      const doc = new window.jspdf.jsPDF({ orientation: orientation || 'landscape', unit: 'pt', format: 'a4' });
      const pw = doc.internal.pageSize.getWidth() - 48;
      const ph = doc.internal.pageSize.getHeight() - 60;
      const ratio = Math.min(pw / w, ph / h);
      doc.addImage(dataUrl, 'PNG', 24, 24, w * ratio, h * ratio);
      doc.save(safeFilename('pdf'));
    } catch (e) { alert('Error al exportar PDF: ' + e.message); }
    finally { exportBusy = false; render(); }
  }

  // ==========================================================================
  // VISTAS DEL PIPELINE EJECUTIVO (PASO 0, PASO 1, PASO 2 + PANEL DERECHO)
  // ==========================================================================
  function renderStep0Setup() {
    const m = state.bibleMeta || { bookName: 'Juan', chapter: 3, vStart: 16, vEnd: 16, version: 'LBLA' };
    return `
      <div class="st-card" style="margin-bottom:14px;">
        <h4 style="margin:0 0 8px;">📖 1. Cargar versículo desde tus 9 Biblias Locales (100% Offline)</h4>
        <p style="font-size:0.83rem;opacity:0.82;margin:0 0 10px;">Recuerda la regla quirúrgica: en Diagramming trabajamos idealmente <strong>1 a 3 versículos</strong> como microscopio sintáctico. Puedes cargarlo <strong>en blanco para diagramarlo tú mismo</strong> o usar el <strong>borrador automático</strong>.</p>
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px;">
          <select id="dg-pick-ver" class="st-input" style="width:auto;">
            ${VERSIONS.map(v => `<option value="${v}" ${m.version === v ? 'selected' : ''}>${v}</option>`).join('')}
          </select>
          <select id="dg-pick-book" class="st-input" style="width:auto;">
            ${BOOKS_LIST.map(b => `<option value="${esc(b[0])}" ${m.bookName === b[0] ? 'selected' : ''}>${esc(b[0])}</option>`).join('')}
          </select>
          <input type="number" id="dg-pick-ch" class="st-input" style="width:72px;" min="1" max="150" value="${m.chapter || 1}" title="Capítulo" />
          <span style="font-weight:700;">:</span>
          <input type="number" id="dg-pick-vs" class="st-input" style="width:72px;" min="1" max="200" value="${m.vStart || 1}" title="Versículo inicio" />
          <span>–</span>
          <input type="number" id="dg-pick-ve" class="st-input" style="width:72px;" min="1" max="200" value="${m.vEnd || m.vStart || 1}" title="Versículo fin" />
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button type="button" class="st-btn primary st-sm" onclick="DiagrammingStudio.loadFromBiblePickerUI(false)">📥 Cargar en blanco (Diagramar yo)</button>
          <button type="button" class="st-btn secondary st-sm" onclick="DiagrammingStudio.loadFromBiblePickerUI(true)">⚡ Cargar y Auto-Diagramar</button>
          <button type="button" class="st-btn secondary st-sm" onclick="DiagrammingStudio.importActivePassageFromOtherStudio(false)">🔗 Traer pasaje activo de Mesa (en blanco)</button>
        </div>
      </div>

      <div class="st-card" style="margin-bottom:14px;">
        <h4 style="margin:0 0 8px;">✨ 2. Modelos Bíblicos Clásicos (BASDIAG / QUICKR)</h4>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:8px;">
          ${GK.SAMPLE_DIAGRAMS.map(s => `
            <div style="padding:10px;border-radius:10px;border:1px solid var(--fs-border);background:var(--fs-surface-alt);">
              <div style="font-weight:800;font-size:0.84rem;margin-bottom:4px;">${esc(s.ref)}</div>
              <div style="font-size:0.77rem;opacity:0.8;margin-bottom:8px;">${esc(s.rawText)}</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="st-btn primary st-xs" onclick="DiagrammingStudio.loadSample('${esc(s.id)}', false)">👁️ Ver resuelto</button>
                <button type="button" class="st-btn secondary st-xs" onclick="DiagrammingStudio.loadSample('${esc(s.id)}', true)">✏️ Practicar en blanco</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="st-card">
        <h4 style="margin:0 0 8px;">✍️ 3. O escribe / pega cualquier oración (español, griego o inglés)</h4>
        <label class="st-lbl">Referencia / Título</label>
        <input type="text" id="dg-custom-ref" class="st-input" value="${esc(state.passageRef)}" style="margin-bottom:8px;" />
        <label class="st-lbl">Texto a diagramar</label>
        <textarea id="dg-custom-text" class="st-input" rows="3" style="margin-bottom:10px;">${esc(state.rawText)}</textarea>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="st-btn primary st-sm" onclick="DiagrammingStudio.applyCustomTextUI(false)">✓ Cargar en blanco (Hacerlo yo)</button>
          <button type="button" class="st-btn secondary st-sm" onclick="DiagrammingStudio.applyCustomTextUI(true)">⚡ Cargar y Auto-Diagramar</button>
        </div>
      </div>
    `;
  }

  function renderWordBank() {
    const rawTokens = Engine.tokenizeSentence(state.rawText);
    const bankCtx = window.EBICrossContext?.enrichDiagramWordBankTokens?.(rawTokens, state.passageRef, state.rawText) || {
      hasMorphology: false, matchedCount: 0, hasDials: false, dialsLinesCount: 0, tokens: rawTokens
    };
    const tokens = bankCtx.tokens;
    const diagramBlob = (state.nodes || []).map(n => (n.slots || []).join(' ')).join(' ').toLowerCase();
    let placedCount = 0;
    const chips = tokens.map(t => {
      const lw = t.clean.toLowerCase();
      const re = lw ? new RegExp('(^|[^a-záéíóúüñ])' + lw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-záéíóúüñ])', 'i') : null;
      const isPlaced = re ? re.test(diagramBlob) : false;
      if (isPlaced) placedCount++;
      const tagInfo = GK.getTag(t.guessTag);
      const morphDot = t.morphHex ? `<span style="width:7px;height:7px;border-radius:50%;background:${t.morphHex};display:inline-block;flex-shrink:0;" title="${esc(t.morphLabel || '')}"></span>` : '';
      const tipExtra = t.morphLabel ? ` | Paso 1: ${t.morphLabel}${t.morphNote ? ' — ' + t.morphNote : ''}` : '';
      return `
        <button type="button" class="dg-wb-chip ${isPlaced ? 'placed' : ''}"
          style="${!isPlaced && t.morphHex ? `border-color:${t.morphHex}66;` : ''}"
          title="Clic: insertar en la ranura seleccionada | Shift+Clic: reemplazar ranura | Clic derecho: Concordancia y Strong | Sugerencia: ${esc(tagInfo.label)}${esc(tipExtra)}"
          onclick="DiagrammingStudio.insertWordFromBank('${esc(t.clean)}', event.shiftKey)"
          oncontextmenu="DiagrammingStudio.onWordContextMenu(event, '${esc(t.clean)}')">
          ${isPlaced ? '✓ ' : morphDot}${esc(t.raw)}
          ${state.showTags ? `<span class="dg-wb-tag" style="background:${tagInfo.color};">${esc(t.guessTag)}</span>` : ''}
        </button>
      `;
    }).join('');
    const pct = tokens.length ? Math.round((placedCount / tokens.length) * 100) : 0;
    return `
      <div class="dg-wordbank">
        <span style="font-size:0.73rem;font-weight:800;color:var(--fs-muted);margin-right:4px;">
          🧩 BANCO DE PALABRAS (${placedCount}/${tokens.length} · ${pct}%):
        </span>
        ${bankCtx.hasMorphology ? `<span class="st-meta-chip ok" style="font-size:0.68rem;padding:1px 7px;" title="Las etiquetas y colores de estas palabras provienen de tu trabajo real en 1. Morfología (9 Colores)">🎨 Base Paso 1 (${bankCtx.matchedCount})</span>` : ''}
        ${bankCtx.hasDials ? `<span class="st-meta-chip ok" style="font-size:0.68rem;padding:1px 7px;" title="Auto-Diagramar aprovechará tus ${bankCtx.dialsLinesCount} frases clasificadas en 3. Fraseo DIALS">📐 Base Paso 3 (${bankCtx.dialsLinesCount} fr.)</span>` : ''}
        ${chips || '<span style="font-size:0.8rem;opacity:0.7;">Ve al Paso 0 para cargar un versículo.</span>'}
      </div>
    `;
  }

  function renderPaletteBox() {
    const grp = state.paletteGroup || 'base';
    const visible = grp === 'all' ? GK.PIECES : GK.PIECES.filter(p => p.group === grp);
    return `
      <div class="dg-palette-box">
        <div class="dg-palette-head">
          <div class="dg-palette-tabs" role="tablist">
            <button type="button" class="dg-ptab ${grp === 'base' ? 'active' : ''}" onclick="DiagrammingStudio.setPaletteGroup('base')">1. Líneas Base (5)</button>
            <button type="button" class="dg-ptab ${grp === 'terrace' ? 'active' : ''}" onclick="DiagrammingStudio.setPaletteGroup('terrace')">2. Terrazas y Modif. (6)</button>
            <button type="button" class="dg-ptab ${grp === 'advanced' ? 'active' : ''}" onclick="DiagrammingStudio.setPaletteGroup('advanced')">3. Compuestas y Pedestales (8)</button>
            <button type="button" class="dg-ptab ${grp === 'all' ? 'active' : ''}" onclick="DiagrammingStudio.setPaletteGroup('all')">Todas (19)</button>
          </div>
          <div style="display:flex;gap:8px;align-items:center;font-size:0.74rem;flex-wrap:wrap;">
            <label style="cursor:pointer;"><input type="checkbox" ${state.showTags ? 'checked' : ''} onchange="DiagrammingStudio.toggleOpt('showTags')" /> Parsing</label>
            <label style="cursor:pointer;"><input type="checkbox" ${state.colorByRole ? 'checked' : ''} onchange="DiagrammingStudio.toggleOpt('colorByRole')" /> Color</label>
            <label style="cursor:pointer;"><input type="checkbox" ${state.showGrid ? 'checked' : ''} onchange="DiagrammingStudio.toggleOpt('showGrid')" /> Cuadrícula</label>
            <button type="button" class="st-btn secondary st-xs" onclick="DiagrammingStudio.setZoom(-0.1)">−</button>
            <span style="font-weight:700;min-width:36px;text-align:center;">${Math.round((state.zoom || 1) * 100)}%</span>
            <button type="button" class="st-btn secondary st-xs" onclick="DiagrammingStudio.setZoom(0.1)">+</button>
          </div>
        </div>
        <div class="dg-palette-items">
          ${visible.map(p => `
            <button type="button" class="dg-piece-btn" title="${esc(p.name)} — ${esc(p.desc)}"
              onclick="DiagrammingStudio.addPiece('${esc(p.id)}', false)">
              <span class="dg-piece-code">${esc(p.code)}</span>
              <span>${esc(p.name.split(':')[0].replace(/\s*\([^)]*\)/g, ''))}</span>
            </button>
          `).join('')}
        </div>
      </div>
    `;
  }

  function renderStep1Canvas() {
    const aiReady = getGlobalAiSettings().ready;
    const sel = state.nodes.find(n => n.id === state.selectedNodeId);

    const toolbar = `
      ${lastCrossNotice ? `
        <div class="mk-scan-toast ${esc(lastCrossNotice.tone || 'ok')}" style="margin-bottom:8px;">
          <span>${esc(lastCrossNotice.text)}</span>
          <button type="button" class="mk-scan-toast-close" onclick="DiagrammingStudio.dismissCrossNotice()">✕</button>
        </div>
      ` : ''}
      <div class="st-canvas-toolbar st-exec-canvas-bar">
        <div class="st-canvas-tip">
          🔬 <strong>Lienzo Reed-Kellogg:</strong> Añade una <strong>Línea Base</strong> (S|V), haz clic en las palabras del banco para rellenar las ranuras, cuelga <strong>Terrazas</strong> debajo y arrastra libremente.
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;flex-shrink:0;">
          <button type="button" class="st-btn secondary st-sm st-complete-step" onclick="DiagrammingStudio.completeMissingWordsOffline()" title="Añadir solo las palabras que faltan conservando todas tus piezas actuales y resaltando posibles avisos">🧩 Completar faltantes</button>
          <button type="button" class="st-btn secondary st-sm" onclick="DiagrammingStudio.runAutoDiagramOffline()" title="Generar borrador automático (prioriza tus colores de 1. Morfología y frases de 3. DIALS si existen)">⚡ Auto-Diagramar</button>
          ${aiReady ? `<button type="button" class="st-btn secondary st-sm" onclick="DiagrammingStudio.runAiAutoDiagram()" ${aiBusy ? 'disabled' : ''}>${aiBusy ? '⏳…' : '🤖 Auto IA'}</button>` : ''}
          <button type="button" class="st-btn secondary st-sm" onclick="DiagrammingStudio.clearCanvas()" title="Vaciar lienzo para hacerlo desde cero">🗑️ Limpiar</button>
          <button type="button" class="st-btn primary st-sm" onclick="DiagrammingStudio.runOfflineReview()">✅ Revisar</button>
        </div>
      </div>
    `;

    const attachBar = sel ? `
      <div class="dg-attach-bar">
        <strong>🔗 Colgar a pieza seleccionada:</strong>
        <button type="button" class="st-btn secondary st-xs" onclick="DiagrammingStudio.addPiece('left-terrace', true)">+ Adj/Adv (╱)</button>
        <button type="button" class="st-btn secondary st-xs" onclick="DiagrammingStudio.addPiece('prep-phrase', true)">+ Prep|OP (╱|)</button>
        <button type="button" class="st-btn secondary st-xs" onclick="DiagrammingStudio.addPiece('io-terrace', true)">+ IO (─╱)</button>
        <button type="button" class="st-btn secondary st-xs" onclick="DiagrammingStudio.addPiece('vert-terrace', true)">+ Part. (└)</button>
        <button type="button" class="st-btn secondary st-xs" onclick="DiagrammingStudio.addPiece('inf-terrace', true)">+ Inf. (└||)</button>
        <button type="button" class="st-btn secondary st-xs" onclick="DiagrammingStudio.addPiece('right-terrace', true)">+ Subord. (╲)</button>
        <button type="button" class="st-btn secondary st-xs" onclick="DiagrammingStudio.addPiece('branch-right', true)">+ Horquilla (&lt;|)</button>
        <button type="button" class="st-btn secondary st-xs" onclick="DiagrammingStudio.addPiece('pedestal', true)">+ Pedestal (⏊)</button>
        <button type="button" class="st-btn secondary st-xs" onclick="DiagrammingStudio.addPiece('connector', true)">+ Relativa (┆)</button>
        <button type="button" class="st-btn secondary st-xs" onclick="DiagrammingStudio.addPiece('appositive', true)">+ Apos. (=)</button>
      </div>
    ` : '';

    return `
      ${toolbar}
      ${renderWordBank()}
      ${renderPaletteBox()}
      ${attachBar}
      <div id="dg-canvas-shell" class="dg-canvas-shell ${state.showGrid ? 'show-grid' : ''}">
        ${buildFullSvgString(false)}
        ${state.nodes.length === 0 ? `
          <div class="dg-empty-hint">
            <div style="font-size:1.8rem;margin-bottom:6px;">🔬</div>
            <strong>Lienzo en blanco listo para diagramar tú mismo</strong>
            <div style="font-size:0.82rem;margin-top:4px;max-width:440px;">Empieza añadiendo una <strong>Línea Base</strong> (<code>S | Vi</code>, <code>S | Vt | DO</code> o <code>S | Vl \\ PN</code>) arriba, o genera un borrador editable al instante.</div>
            <div class="dg-empty-hint-actions">
              <button type="button" class="st-btn primary st-sm" onclick="DiagrammingStudio.addPiece('clause-svo', false)">➕ Añadir Base S | Vt | DO</button>
              <button type="button" class="st-btn secondary st-sm" onclick="DiagrammingStudio.addPiece('clause-svpn', false)">➕ Añadir Base S | Vl \ PN</button>
              <button type="button" class="st-btn secondary st-sm" onclick="DiagrammingStudio.runAutoDiagramOffline()">⚡ Auto-Diagramar (Offline)</button>
            </div>
          </div>
        ` : ''}
      </div>
      <div style="font-size:0.74rem;opacity:0.75;margin-top:6px;">
        💡 Arrastra cualquier pieza para moverla (ajuste a cuadrícula) · Arrastra el círculo verde derecho para cambiar el ancho · Haz clic en una palabra del banco para insertarla en la ranura activa.
      </div>
    `;
  }

  function renderStep2Verify() {
    const rev = Engine.reviewDiagramOffline(state);
    return `
      <div class="st-card" style="margin-bottom:14px;">
        <h4 style="margin:0 0 8px;">✅ Verificación Sintáctica y Contabilidad Léxica (Principio BASDIAG)</h4>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <span class="st-meta-chip ${rev.coveragePct === 100 ? 'ok' : ''}">Cobertura de palabras: ${rev.coveragePct}%</span>
          <span class="st-meta-chip">Piezas en lienzo: ${state.nodes.length}</span>
        </div>
        ${(rev.items || []).map(it => `
          <div style="padding:8px 10px;border-radius:8px;margin-bottom:6px;font-size:0.84rem;background:var(--fs-surface-alt);border-left:3px solid ${it.level === 'ok' ? '#16a34a' : (it.level === 'warn' ? '#dc2626' : '#0284c7')};">
            ${esc(it.message)}
          </div>
        `).join('')}
      </div>

      <div class="dg-canvas-shell" style="min-height:260px;margin-bottom:14px;">
        ${buildFullSvgString(false)}
      </div>

      <div class="st-card mk-notebook">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          <h4 style="margin:0;">📝 Cuaderno de Síntesis Gramatical / Hallazgo Exegético</h4>
          ${(state.nodes || []).some(n => String(n.note || '').trim()) ? `<button type="button" class="st-btn secondary st-xs" onclick="DiagrammingStudio.sendAllNodeNotesToSummary()" title="Insertar notas de piezas del diagrama sin duplicar">📥 Insertar notas de piezas (${(state.nodes || []).filter(n => String(n.note || '').trim()).length})</button>` : ''}
        </div>
        <textarea class="st-input" rows="3" placeholder="¿Qué aclaró este diagrama sobre el sujeto principal, el verbo o un modificador clave del versículo?"
          onchange="DiagrammingStudio.setSummaryNote(this.value)">${esc(state.summaryNote || '')}</textarea>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">
          <button type="button" class="st-btn primary st-sm" onclick="DiagrammingStudio.exportSvg()">📐 Exportar SVG Vectorial</button>
          <button type="button" class="st-btn secondary st-sm" onclick="DiagrammingStudio.exportPng()">🖼️ Imagen PNG (2x)</button>
          <button type="button" class="st-btn secondary st-sm" onclick="DiagrammingStudio.exportPdf('landscape')">📄 PDF Horizontal</button>
          <button type="button" class="st-btn success st-sm" onclick="DiagrammingStudio.saveCurrentStudy()">💾 Guardar Diagrama</button>
          <button type="button" class="st-btn secondary st-sm" onclick="DiagrammingStudio.sendToAiAssistant()">🧠 Enviar al Asistente IA 5 Etapas</button>
        </div>
      </div>
    `;
  }

  function renderRightPanel() {
    const sel = state.nodes.find(n => n.id === state.selectedNodeId);
    const selDef = sel ? GK.getPiece(sel.type) : null;
    const gAi = getGlobalAiSettings();

    let body = '';
    if (state.rightTab === 'inspector') {
      if (!sel) {
        body = `
          <div class="st-card">
            <h4 style="margin:0 0 6px;">📐 Inspector de Pieza</h4>
            <p style="font-size:0.82rem;opacity:0.85;margin:0;">Haz clic en cualquier pieza del lienzo para editar sus palabras, etiquetas de parsing, ancho y posición, o añade una nueva desde la paleta.</p>
          </div>
        `;
      } else {
        body = `
          <div class="st-card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
              <strong style="font-size:0.86rem;">${esc(selDef.code)} · ${esc(selDef.name.split(':')[0])}</strong>
              <button type="button" class="st-btn secondary st-xs" style="color:#dc2626;" onclick="DiagrammingStudio.deleteSelected()" title="Eliminar pieza">🗑️</button>
            </div>
            <div style="font-size:0.73rem;opacity:0.78;margin-bottom:10px;">${esc(selDef.basdiagRef)}</div>

            <div style="font-size:0.74rem;font-weight:800;margin-bottom:6px;">✏️ Ranuras de Texto y Parsing:</div>
            ${(sel.slots || []).map((val, idx) => {
              const lbl = (selDef.slotLabels && selDef.slotLabels[idx]) || `Ranura ${idx + 1}`;
              const curTag = (sel.tags && sel.tags[idx]) || '';
              return `
                <div style="font-size:0.71rem;opacity:0.78;margin-bottom:2px;">${esc(lbl)}:</div>
                <div class="dg-slot-editor-row ${state.selectedSlotIdx === idx ? 'is-active' : ''}">
                  <input type="text" id="dg-slot-inp-${idx}" class="st-input" value="${esc(val)}"
                    onfocus="DiagrammingStudio.setSlotFocus(${idx})"
                    oninput="DiagrammingStudio.updateSelectedSlot(${idx}, this.value)" />
                  <select class="st-input" onchange="DiagrammingStudio.updateSelectedTag(${idx}, this.value)">
                    <option value="">—</option>
                    ${GK.PARSE_TAGS.map(tg => `<option value="${esc(tg.code)}" ${curTag === tg.code ? 'selected' : ''}>${esc(tg.code)}</option>`).join('')}
                  </select>
                </div>
              `;
            }).join('')}

            <div style="display:flex;flex-wrap:wrap;gap:5px;margin:10px 0 8px;">
              <button type="button" class="st-btn secondary st-xs" onclick="DiagrammingStudio.nudgeSelected(0,0,-24)">↔ −Ancho</button>
              <button type="button" class="st-btn secondary st-xs" onclick="DiagrammingStudio.nudgeSelected(0,0,24)">↔ +Ancho</button>
              <button type="button" class="st-btn secondary st-xs" onclick="DiagrammingStudio.nudgeSelected(-12,0,0)">←</button>
              <button type="button" class="st-btn secondary st-xs" onclick="DiagrammingStudio.nudgeSelected(12,0,0)">→</button>
              <button type="button" class="st-btn secondary st-xs" onclick="DiagrammingStudio.nudgeSelected(0,-12,0)">↑</button>
              <button type="button" class="st-btn secondary st-xs" onclick="DiagrammingStudio.nudgeSelected(0,12,0)">↓</button>
              <button type="button" class="st-btn secondary st-xs" onclick="DiagrammingStudio.duplicateSelected()">📋 Duplicar</button>
            </div>

            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:3px;">
              <label class="st-lbl" style="margin:0;">📝 Nota sintáctica / exegética</label>
              <button type="button" class="st-btn ${sel.inNotebook ? 'success' : 'secondary'} st-xs" onclick="DiagrammingStudio.sendNodeNoteToSummary('${esc(sel.id)}')" title="Agregar esta nota al Cuaderno de Síntesis">${sel.inNotebook ? '✓ En síntesis' : '↳ Síntesis'}</button>
            </div>
            <textarea class="st-input" rows="2" placeholder="Ej. Genitivo subjetivo / Participio causal…"
              oninput="DiagrammingStudio.updateSelectedNote(this.value)">${esc(sel.note || '')}</textarea>

            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
              <button type="button" class="st-btn secondary st-xs" onclick="DiagrammingStudio.openStrongSearch('${esc((sel.slots && sel.slots[state.selectedSlotIdx]) || '')}')">🔎 Strong</button>
              <button type="button" class="st-btn secondary st-xs" onclick="DiagrammingStudio.openInterlinear()">📜 Interlineal</button>
              <button type="button" class="st-btn secondary st-xs" onclick="GrammarCourseViewer.openLesson(${selDef.lessonId || 1})">🎓 Lección ${selDef.lessonId || 1}</button>
            </div>
          </div>
        `;
      }
    } else if (state.rightTab === 'ref') {
      body = `
        <div class="st-card">
          <h4 style="margin:0 0 6px;">📖 Manuales PDF Locales (BASDIAG / QUICKR)</h4>
          <div style="display:flex;flex-direction:column;gap:4px;margin-bottom:10px;">
            <a class="ecv-pdf-link" href="./curso-grammar/pdf/QUICKR.pdf" target="_blank">⚡ QUICKR.pdf — Referencia Rápida (2 págs.)</a>
            <a class="ecv-pdf-link" href="./curso-grammar/pdf/BASDIAG.pdf" target="_blank">📘 BASDIAG.pdf — Método Básico (10 págs.)</a>
            <a class="ecv-pdf-link" href="./curso-grammar/pdf/INTDIAG.PDF" target="_blank">📗 INTDIAG.PDF — Diagramación Intermedia</a>
            <a class="ecv-pdf-link" href="./curso-grammar/pdf/Romans5.PDF" target="_blank">📜 Romans5.PDF — Ejemplo NT Diagramado</a>
            <a class="ecv-pdf-link" href="./curso-grammar/pdf/James2.PDF" target="_blank">📜 James2.PDF — Ejemplo NT Diagramado</a>
          </div>
          <h4 style="margin:8px 0 6px;">🧩 Los 19 Símbolos Oficiales</h4>
          <div style="max-height:330px;overflow-y:auto;">
            ${GK.PIECES.map(p => `
              <div class="dg-ref-item">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                  <strong>${esc(p.code)} — ${esc(p.name.split(':')[0])}</strong>
                  <button type="button" class="st-btn secondary st-xs" onclick="DiagrammingStudio.addPiece('${esc(p.id)}', true)">+ Añadir</button>
                </div>
                <div style="margin-top:3px;opacity:0.85;">${esc(p.desc)}</div>
                <div style="font-size:0.7rem;opacity:0.65;margin-top:2px;">${esc(p.basdiagRef)}</div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    } else if (state.rightTab === 'lexicon') {
      const tokens = Engine.tokenizeSentence(state.rawText);
      const accOpen = (k, def) => (window.EBIConcordance && window.EBIConcordance.isAccOpen) ? window.EBIConcordance.isAccOpen(k, def) : (def ? 'open' : '');
      const diagVerse = (state.bibleMeta && (state.bibleMeta.vStart || state.bibleMeta.verse)) || 1;
      body = `
        <div id="ebi-side-acc-root-diagram" class="ebi-side-acc-root">
          ${window.EBIConcordance && window.EBIConcordance.renderSideToolbar ? window.EBIConcordance.renderSideToolbar('diagram') : ''}
          ${window.EBIConcordance && window.EBIConcordance.renderQuickGrammarAccordion ? window.EBIConcordance.renderQuickGrammarAccordion('diagram') : ''}
          ${window.EBIConcordance && window.EBIConcordance.renderComparePlaceholder
            ? window.EBIConcordance.renderComparePlaceholder('diagram', state.bibleMeta ? state.bibleMeta.bookName : '', state.bibleMeta ? state.bibleMeta.chapter : '', diagVerse)
            : ''}
          <details class="ebi-acc-panel" data-acc-key="logos" ${accOpen('logos', false)} ontoggle="window.EBIConcordance && EBIConcordance.onAccToggle(this,'logos')">
            <summary class="ebi-acc-summary">
              <span class="ebi-acc-title">🌐 3. Strong e Interlineal (LogosKlogos)</span>
              <span class="ebi-acc-badge">${Math.min(tokens.length, 24)}</span>
            </summary>
            <div class="ebi-acc-body">
              <div style="display:flex;justify-content:flex-end;margin-bottom:6px;">
                <button type="button" class="st-link-btn" onclick="DiagrammingStudio.openInterlinear()">📖 Interlineal Cap.</button>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:4px;">
                ${tokens.slice(0, 24).map(t => `<button type="button" class="st-chip-link" onclick="DiagrammingStudio.openStrongSearch('${esc(t.clean)}')" title="Clic: Strong externo en LogosKlogos">🔍 ${esc(t.clean)}</button>`).join('')}
              </div>
            </div>
          </details>
          ${window.EBIConcordance ? window.EBIConcordance.renderInlinePlaceholder('diagram') : ''}
        </div>
      `;
    } else {
      body = `
        <div class="st-card">
          <h4 style="margin:0 0 8px;">🤖 Tutor Sintáctico (Offline &amp; IA)</h4>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
            <button type="button" class="st-btn primary st-sm" onclick="DiagrammingStudio.runOfflineReview()">✅ Revisar (Offline)</button>
            <button type="button" class="st-btn secondary st-sm" ${!gAi.ready || aiBusy ? 'disabled' : ''} onclick="DiagrammingStudio.askAiCoach('hint')">💡 Pistas IA</button>
            <button type="button" class="st-btn secondary st-sm" ${!gAi.ready || aiBusy ? 'disabled' : ''} onclick="DiagrammingStudio.askAiCoach('review')">🧑‍🏫 Evaluar IA</button>
          </div>
          ${aiBusy ? '<div style="font-size:0.82rem;opacity:0.8;">⏳ Consultando a Gemini…</div>' : ''}
          ${state.feedback ? `
            <div style="padding:10px;border-radius:8px;background:var(--fs-surface-alt);border:1px solid var(--fs-border);font-size:0.82rem;white-space:pre-wrap;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:5px;">
                <span style="font-weight:800;">${state.feedback.source === 'ai' ? '🤖 Tutor IA' : '🧭 Revisor Offline Pro'}</span>
                ${Object.keys(reviewWarnNodes).length ? `<button type="button" class="st-btn secondary st-xs" onclick="DiagrammingStudio.clearReviewHighlights()">✕ Quitar avisos</button>` : ''}
              </div>
              ${esc(state.feedback.summary)}
              ${(state.feedback.items || []).slice(1).map(it => `<div style="margin-top:6px;">• ${esc(it.message)}</div>`).join('')}
            </div>
          ` : '<p style="font-size:0.8rem;opacity:0.8;margin:0;">Pulsa «Revisar (Offline)» para verificar tu cobertura léxica y núcleo S|V al instante.</p>'}
          <div style="margin-top:12px;padding-top:10px;border-top:1px dashed var(--fs-border);display:flex;flex-direction:column;gap:6px;">
            <button type="button" class="st-btn secondary st-sm" onclick="DiagrammingStudio.sendToAiAssistant()">🧠 Enviar Diagrama al Asistente IA →</button>
            <button type="button" class="st-btn secondary st-sm" onclick="DiagrammingStudio.openInterlinear()">📜 Abrir Interlineal Griego/Hebreo</button>
          </div>
        </div>
      `;
    }

    return `
      <div class="st-side-tabs">
        <button type="button" class="st-side-tab ${state.rightTab === 'inspector' ? 'active' : ''}" onclick="DiagrammingStudio.setRightTab('inspector')">📐 Inspector</button>
        <button type="button" class="st-side-tab ${state.rightTab === 'lexicon' ? 'active' : ''}" onclick="DiagrammingStudio.setRightTab('lexicon')">🔎 Léxico</button>
        <button type="button" class="st-side-tab ${state.rightTab === 'ref' ? 'active' : ''}" onclick="DiagrammingStudio.setRightTab('ref')">📖 BASDIAG</button>
        <button type="button" class="st-side-tab ${state.rightTab === 'tutor' ? 'active' : ''}" onclick="DiagrammingStudio.setRightTab('tutor')">🤖 Tutor</button>
      </div>
      ${body}
    `;
  }

  function renderSavedModal() {
    if (!state.savedModalOpen) return '';
    const list = getSavedList();
    return `
      <div class="st-modal-backdrop" onclick="if(event.target===this) DiagrammingStudio.toggleSavedModal(false);">
        <div class="st-modal">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <h3 style="margin:0;">📂 Mis Diagramas Guardados (${list.length})</h3>
            <button type="button" class="st-btn secondary st-xs" onclick="DiagrammingStudio.toggleSavedModal(false)">✕</button>
          </div>
          <button type="button" class="st-btn primary st-sm" style="margin-bottom:10px;" onclick="DiagrammingStudio.saveCurrentStudy()">💾 Guardar diagrama actual</button>
          ${list.length === 0
            ? '<p style="font-size:0.85rem;opacity:0.75;">Aún no tienes diagramas guardados en este navegador.</p>'
            : list.map(it => `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px;border:1px solid var(--fs-border);border-radius:8px;margin-bottom:6px;">
                <div>
                  <strong>${esc(it.title)}</strong>
                  <div style="font-size:0.74rem;opacity:0.75;">${esc(it.passageRef)} · ${(it.nodes || []).length} piezas · ${esc(it.savedAt)}</div>
                </div>
                <div style="display:flex;gap:5px;">
                  <button type="button" class="st-btn primary st-xs" onclick="DiagrammingStudio.loadSavedStudy('${esc(it.id)}')">Abrir</button>
                  <button type="button" class="st-btn secondary st-xs" style="color:#dc2626;" onclick="DiagrammingStudio.deleteSavedStudy('${esc(it.id)}')">🗑️</button>
                </div>
              </div>
            `).join('')
          }
        </div>
      </div>
    `;
  }

  function render() {
    const root = getRootEl();
    if (!root) return;
    const gAi = getGlobalAiSettings();
    const rev = Engine.reviewDiagramOffline(state);
    const flowBar = window.EBIWorkspaceBridge ? window.EBIWorkspaceBridge.renderFlowBar('diagramming') : '';

    root.innerHTML = `
      <div class="st-shell st-exec" onclick="if(!event.target.closest('.st-dropdown')) DiagrammingStudio.closeExportMenu()">
        <div class="st-header st-exec-header">
          <div class="st-exec-title">
            <div class="st-kicker">Módulo 5 · Diagramación Sintáctica (Reed-Kellogg / BASDIAG) · 19 Símbolos</div>
            <h3 class="st-main-title">${window.EBIIcons ? EBIIcons.svg('network', 19) : ''} ${esc(state.passageRef)}</h3>
            <div class="st-sub-meta">
              <span class="st-meta-chip">${state.nodes.length} pieza${state.nodes.length === 1 ? '' : 's'}</span>
              <span class="st-meta-chip ${rev.coveragePct === 100 && state.nodes.length ? 'ok' : ''}">Cobertura ${rev.coveragePct}%</span>
              <span class="st-meta-chip ok">Motor BASDIAG Pro</span>
            </div>
          </div>

          <div class="st-exec-right">
            <div class="st-seg" role="tablist" aria-label="Modo de estudio Diagramming">
              <button type="button" class="st-seg-btn ${state.mode === 'offline' ? 'active' : ''}" onclick="DiagrammingStudio.setMode('offline')">${window.EBIIcons ? EBIIcons.svg('compass', 13) : ''} Modo A · Offline</button>
              <button type="button" class="st-seg-btn ${state.mode === 'copilot' ? 'active' : ''}" onclick="DiagrammingStudio.setMode('copilot')">${window.EBIIcons ? EBIIcons.svg('users', 13) : ''} B1 · Co-piloto IA</button>
              <button type="button" class="st-seg-btn ${state.mode === 'autopilot' ? 'active' : ''}" onclick="DiagrammingStudio.setMode('autopilot')">${window.EBIIcons ? EBIIcons.svg('bot', 13) : ''} B2 · Demo IA</button>
            </div>
            <div class="st-top-controls">
              <button type="button" class="st-icon-btn" onclick="DiagrammingStudio.undo()" ${undoStack.length ? '' : 'disabled'} title="Deshacer (Ctrl+Z)">↶</button>
              <div class="st-dropdown ${exportMenuOpen ? 'open' : ''}">
                <button type="button" class="st-btn primary st-sm" onclick="event.stopPropagation(); DiagrammingStudio.toggleExportMenu()" ${exportBusy ? 'disabled' : ''}>${window.EBIIcons ? EBIIcons.svg('upload', 13) : ''} Exportar ▾</button>
                ${exportMenuOpen ? `
                  <div class="st-dropdown-menu" onclick="event.stopPropagation(); DiagrammingStudio.closeExportMenu()">
                    <button type="button" onclick="DiagrammingStudio.exportSvg()">📐 SVG Vectorial (Nítido)</button>
                    <button type="button" onclick="DiagrammingStudio.exportPng()">🖼️ Imagen PNG (2x)</button>
                    <button type="button" onclick="DiagrammingStudio.exportPdf('landscape')">📄 PDF Horizontal (A4)</button>
                    <button type="button" onclick="DiagrammingStudio.exportPdf('portrait')">📄 PDF Vertical (A4)</button>
                    <button type="button" onclick="DiagrammingStudio.exportJson()">⬇ Archivo JSON</button>
                    <div class="st-dropdown-sep"></div>
                    <button type="button" onclick="DiagrammingStudio.sendToAiAssistant()">🧠 Enviar al Asistente IA 5 Etapas</button>
                  </div>
                ` : ''}
              </div>
              <button type="button" class="st-btn secondary st-sm" onclick="DiagrammingStudio.toggleSavedModal(true)" title="Estudios guardados en la caché de este navegador">${window.EBIIcons ? EBIIcons.svg('database', 13) : ''} En navegador (${getSavedList().length})</button>
              <button type="button" class="st-btn secondary st-sm" onclick="GrammarCourseViewer.openLesson(1)" title="Ir al Curso Oficial EQUIP de Grammar &amp; Diagramming (6 Lecciones)">${window.EBIIcons ? EBIIcons.svg('graduation-cap', 14) : ''} Curso</button>
              <button type="button" class="st-btn secondary st-sm mesa-danger-btn" onclick="if(window.EBIStudiesStore) EBIStudiesStore.clearCurrentTab('mesa-diagramming')" title="Borrar únicamente este módulo (Diagramming)">${window.EBIIcons ? EBIIcons.svg('eraser', 13) : ''} Borrar módulo</button>
              <button type="button" class="st-btn secondary st-sm" onclick="if(window.selectMainSection) window.selectMainSection('configGeneral')" title="${esc(gAi.label)}">
                ${window.EBIIcons ? EBIIcons.svg('settings', 13) : ''} <span class="st-ai-dot ${gAi.ready ? 'on' : ''}"></span>${gAi.ready ? (gAi.apiMode === 'paid' ? 'Activa (Pago)' : 'Activa (Global)') : 'Solo Offline'}
              </button>
            </div>
          </div>
        </div>

        ${flowBar}

        <div class="st-stepper st-pipeline">
          ${STEPS.map(s => {
            const done = (s.num === 0 && !!state.rawText) || (s.num === 1 && state.nodes.length > 0 && rev.coveragePct >= 80);
            const lbl = s.shortTitle.replace(/^\d+\.\s*/, '');
            return `
              <button type="button" class="st-step-tab ${state.currentStep === s.num ? 'active' : ''} ${done ? 'done' : ''}"
                onclick="DiagrammingStudio.goToStep(${s.num})">
                <span class="st-step-num">${done && state.currentStep !== s.num ? '✓' : s.num}</span>
                <span class="st-step-lbl">${esc(lbl)}</span>
              </button>
            `;
          }).join('<span class="st-step-link"></span>')}
        </div>

        <div class="st-ribbon dg-ribbon">
          <div class="st-ribbon-group">
            <span class="st-ribbon-label">${window.EBIIcons ? EBIIcons.svg('network', 13) : ''} Vista Lienzo</span>
            <label class="st-switch ${state.showTags ? 'on' : ''}"><input type="checkbox" ${state.showTags ? 'checked' : ''} onchange="DiagrammingStudio.toggleOpt('showTags', this.checked)" /> Etiquetas</label>
            <label class="st-switch ${state.showGrid ? 'on' : ''}"><input type="checkbox" ${state.showGrid ? 'checked' : ''} onchange="DiagrammingStudio.toggleOpt('showGrid', this.checked)" /> Cuadrícula</label>
            <label class="st-switch ${state.colorByRole ? 'on' : ''}"><input type="checkbox" ${state.colorByRole ? 'checked' : ''} onchange="DiagrammingStudio.toggleOpt('colorByRole', this.checked)" /> Colores Rol</label>
            <span class="st-ribbon-sep"></span>
            <button type="button" class="st-brush-pill" onclick="DiagrammingStudio.setZoom(-0.1)" title="Alejar lienzo">−</button>
            <span style="font-size:0.74rem;font-weight:700;opacity:0.85;">${Math.round((state.zoom || 1) * 100)}%</span>
            <button type="button" class="st-brush-pill" onclick="DiagrammingStudio.setZoom(0.1)" title="Acercar lienzo">+</button>
          </div>
          <div class="st-ribbon-auto-group">
            <button type="button" class="st-brush-pill st-complete-step" onclick="DiagrammingStudio.completeMissingWordsOffline()" title="Añadir solo las palabras faltantes conservando tu diagrama actual">🧩 Completar faltantes</button>
            <button type="button" class="st-brush-pill st-auto-color" onclick="DiagrammingStudio.runAutoDiagramOffline()" title="Generar borrador automático del diagrama 100% offline">${window.EBIIcons ? EBIIcons.svg('wand', 13) : ''} Auto-Diagramar</button>
            ${gAi.ready ? `<button type="button" class="st-brush-pill" onclick="DiagrammingStudio.runAiAutoDiagram()" ${aiBusy ? 'disabled' : ''}>${aiBusy ? '⏳…' : `${window.EBIIcons ? EBIIcons.svg('bot', 13) : ''} Auto IA`}</button>` : ''}
            <button type="button" class="st-brush-pill" onclick="DiagrammingStudio.runOfflineReview()" title="Revisar cobertura léxica y sintaxis offline">${window.EBIIcons ? EBIIcons.svg('check', 13) : ''} Revisar</button>
            ${state.nodes.length ? `<button type="button" class="st-brush-pill" onclick="DiagrammingStudio.clearCanvas()" title="Vaciar solo las piezas del lienzo">${window.EBIIcons ? EBIIcons.svg('trash', 13) : ''}</button>` : ''}
          </div>
        </div>

        <div class="st-workspace">
          <div class="st-main-col">
            ${state.currentStep === 0 ? renderStep0Setup() : (state.currentStep === 2 ? renderStep2Verify() : renderStep1Canvas())}
            ${state.currentStep > 0 ? `
              <div class="st-footer-nav">
                <button type="button" class="st-btn secondary" onclick="DiagrammingStudio.goToStep(${Math.max(0, state.currentStep - 1)})">← Paso anterior</button>
                ${state.currentStep < 2
                  ? `<button type="button" class="st-btn primary" onclick="DiagrammingStudio.goToStep(${state.currentStep + 1})">Siguiente paso →</button>`
                  : `<button type="button" class="st-btn success" onclick="DiagrammingStudio.sendToAiAssistant()">🧠 Enviar Diagrama al Asistente IA →</button>`}
              </div>
            ` : ''}
          </div>
          <aside class="st-side-col">${renderRightPanel()}</aside>
        </div>

        ${renderSavedModal()}
        ${renderCtxMenu()}
      </div>
    `;
    if (state.rightTab === 'lexicon' && window.EBIConcordance) {
      window.EBIConcordance.paintInlineStudioWidget('diagram');
    }
  }

  // Helpers públicos
  function goToStep(n) { state.currentStep = Math.max(0, Math.min(2, Number(n) || 0)); saveStorage(); render(); }
  function setMode(m) { state.mode = m; saveStorage(); render(); }
  function setPaletteGroup(g) { state.paletteGroup = g; render(); }
  function toggleExportMenu() { exportMenuOpen = !exportMenuOpen; render(); }
  function closeExportMenu() { if (exportMenuOpen) { exportMenuOpen = false; render(); } }
  function toggleSavedModal(flag) { state.savedModalOpen = !!flag; render(); }
  function setRightTab(tab) { state.rightTab = tab; render(); }
  function setSlotFocus(idx) { state.selectedSlotIdx = Number(idx) || 0; }
  function setSummaryNote(v) { state.summaryNote = v; saveStorage(); }

  function formatNodeNoteForSummary(node) {
    const piece = GK.getPiece ? GK.getPiece(node.type) : null;
    const words = (node.slots || []).map(s => String(s || '').trim()).filter(Boolean).join(' / ');
    const note = String(node.note || '').trim();
    const lbl = piece ? piece.code : (node.type || 'Pieza');
    return `• [${lbl}${words ? ' · «' + words + '»' : ''}]${note ? ': ' + note : ''}`;
  }

  function sendNodeNoteToSummary(nodeId) {
    const node = (state.nodes || []).find(n => n.id === nodeId);
    if (!node) return;
    const line = formatNodeNoteForSummary(node);
    const current = String(state.summaryNote || '');
    if (current.includes(line)) {
      node.inNotebook = true;
      saveStorage();
      render();
      return;
    }
    pushUndo();
    state.summaryNote = current.trim() ? `${current.trim()}\n${line}` : line;
    node.inNotebook = true;
    saveStorage();
    render();
  }

  function sendAllNodeNotesToSummary() {
    const withNotes = (state.nodes || []).filter(n => String(n.note || '').trim());
    if (!withNotes.length) {
      alert('Aún no tienes notas escritas en las piezas del diagrama.');
      return;
    }
    const current = String(state.summaryNote || '');
    const toAdd = [];
    withNotes.forEach(n => {
      const line = formatNodeNoteForSummary(n);
      if (!current.includes(line) && !toAdd.includes(line)) toAdd.push(line);
      n.inNotebook = true;
    });
    if (!toAdd.length) {
      alert('Todas las notas de piezas ya estaban incluidas en tu Síntesis Gramatical.');
      saveStorage();
      render();
      return;
    }
    pushUndo();
    state.summaryNote = current.trim() ? `${current.trim()}\n${toAdd.join('\n')}` : toAdd.join('\n');
    saveStorage();
    render();
  }
  function toggleOpt(key) { state[key] = !state[key]; saveStorage(); render(); }
  function setZoom(delta) {
    state.zoom = Math.max(0.65, Math.min(1.6, Math.round(((state.zoom || 1) + delta) * 100) / 100));
    render();
  }

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      const pane = document.getElementById('mesa-diagramming');
      if (pane && pane.classList.contains('active') && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') {
        e.preventDefault();
        undo();
      }
    }
  });

  loadStorage();
  document.addEventListener('DOMContentLoaded', render);

  function resetModule() {
    undoStack = [];
    exportMenuOpen = false;
    state.currentStep = 0;
    state.passageRef = 'Sin pasaje cargado';
    state.bibleMeta = null;
    state.rawText = '';
    state.nodes = [];
    state.selectedNodeId = null;
    state.selectedSlotIdx = 0;
    state.summaryNote = '';
    state.feedback = null;
    saveStorage();
    render();
  }

  return {
    render,
    resetModule,
    getState: () => state,
    buildFullSvgString,
    goToStep,
    setMode,
    setPaletteGroup,
    onNodePointerDown,
    selectSlot,
    setSlotFocus,
    setSummaryNote,
    sendNodeNoteToSummary,
    sendAllNodeNotesToSummary,
    addPiece,
    updateSelectedSlot,
    updateSelectedTag,
    updateSelectedNote,
    nudgeSelected,
    duplicateSelected,
    deleteSelected,
    insertWordFromBank,
    runAutoDiagramOffline,
    completeMissingWordsOffline,
    clearReviewHighlights,
    runAiAutoDiagram,
    clearCanvas,
    undo,
    runOfflineReview,
    askAiCoach,
    openStrongSearch,
    openInterlinear,
    sendToAiAssistant,
    loadNewPassage,
    loadExternalPassage,
    loadFromLocalBible,
    loadFromBiblePickerUI,
    loadSample,
    importActivePassageFromOtherStudio,
    applyCustomTextUI,
    saveCurrentStudy,
    loadSavedStudy,
    deleteSavedStudy,
    exportSvg,
    exportPng,
    exportPdf,
    exportJson,
    toggleExportMenu,
    closeExportMenu,
    toggleSavedModal,
    setRightTab,
    onWordContextMenu,
    closeCtxMenu,
    openConcordanceInLexicon,
    toggleOpt,
    setZoom,
    dismissCrossNotice: () => { lastCrossNotice = null; render(); },
    hasReturnContext: () => returnToStudioFlag,
    clearReturnContext: () => { returnToStudioFlag = false; }
  };
})();
