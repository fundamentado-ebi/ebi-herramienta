// ============================================================================
// ORGANIZADOR ENRIQUECIDO DE CUADERNOS Y SÍNTESIS (TÍTULOS, VIÑETAS, CITAS, VISTA PREVIA)
// Aplica automáticamente a los cuadros de síntesis, observaciones, ideas,
// Savor, Paráfrasis y My Bible en TODOS los módulos de la Mesa de Trabajo,
// manteniendo 100% compatibilidad con texto plano / Markdown / JSON / PDF / IA.
// ============================================================================
window.EBIRichNotes = (function () {
  const EXCLUDED_IDS = new Set([
    'mp-raw-input',
    'mk-raw-input',
    'st-raw-input',
    'arc-raw-input',
    'dg-custom-text',
    'aiInput',
    'pzPasteInput'
  ]);

  const TEMPLATES = [
    {
      id: 'obs',
      label: '🔍 Observación + Evidencia + Idea',
      text: '## Observación clave\n- **Qué veo en el texto:** \n- **Versículos / evidencia:** \n- **Idea principal:** '
    },
    {
      id: 'qa',
      label: '❓ Pregunta + Respuesta del texto',
      text: '### Pregunta de estudio\n- **Pregunta:** ¿?\n- **Respuesta en el contexto:** \n> «Cita del pasaje»'
    },
    {
      id: 'app',
      label: '🔥 Verdad + Corazón + Acción',
      text: '## Síntesis y Aplicación\n- **Verdad sobre Dios (Cabeza):** \n- **Respuesta de adoración (Corazón):** \n- [ ] **Paso concreto de obediencia (Manos):** '
    }
  ];

  let isEnhancing = false;
  let observer = null;

  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderInline(str) {
    return esc(str)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*\n]+?)\*(?!\*)/g, '$1<em>$2</em>')
      .replace(/`([^`\n]+)`/g, '<code class="ebi-rn-code">$1</code>');
  }

  function renderMarkdownHtml(raw) {
    const text = String(raw || '').replace(/\r\n/g, '\n').trim();
    if (!text) return '<div class="ebi-rn-empty">Sin notas todavía. Escribe arriba o usa los botones de formato (Título, Viñetas, Negrita, Cita…).</div>';

    const lines = text.split('\n');
    const out = [];
    let listType = null; // 'ul' | 'ol'

    function closeList() {
      if (listType) {
        out.push(listType === 'ol' ? '</ol>' : '</ul>');
        listType = null;
      }
    }

    lines.forEach((line, idx) => {
      const trimmed = line.trim();
      if (!trimmed) {
        closeList();
        return;
      }
      if (/^---+$/.test(trimmed)) {
        closeList();
        out.push('<hr class="ebi-rn-hr" />');
        return;
      }
      const h3 = trimmed.match(/^###\s+(.+)$/);
      if (h3) {
        closeList();
        out.push(`<h5 class="ebi-rn-h3">${renderInline(h3[1])}</h5>`);
        return;
      }
      const h2 = trimmed.match(/^##?\s+(.+)$/);
      if (h2) {
        closeList();
        out.push(`<h4 class="ebi-rn-h2">${renderInline(h2[1])}</h4>`);
        return;
      }
      const bq = trimmed.match(/^>\s?(.*)$/);
      if (bq) {
        closeList();
        out.push(`<blockquote class="ebi-rn-quote">${renderInline(bq[1])}</blockquote>`);
        return;
      }
      const chk = trimmed.match(/^[-*]\s+\[([ xX])\]\s+(.+)$/);
      if (chk) {
        if (listType !== 'ul') {
          closeList();
          out.push('<ul class="ebi-rn-list ebi-rn-checklist">');
          listType = 'ul';
        }
        const checked = chk[1].toLowerCase() === 'x';
        out.push(`<li class="${checked ? 'is-done' : ''}"><label class="ebi-rn-chk-lbl"><input type="checkbox" data-rn-line="${idx}" ${checked ? 'checked' : ''} /> <span>${renderInline(chk[2])}</span></label></li>`);
        return;
      }
      const ul = trimmed.match(/^[-*•]\s+(.+)$/);
      if (ul) {
        if (listType !== 'ul') {
          closeList();
          out.push('<ul class="ebi-rn-list">');
          listType = 'ul';
        }
        out.push(`<li>${renderInline(ul[1])}</li>`);
        return;
      }
      const ol = trimmed.match(/^\d+[.)]\s+(.+)$/);
      if (ol) {
        if (listType !== 'ol') {
          closeList();
          out.push('<ol class="ebi-rn-list ebi-rn-ol">');
          listType = 'ol';
        }
        out.push(`<li>${renderInline(ol[1])}</li>`);
        return;
      }
      closeList();
      out.push(`<p class="ebi-rn-p">${renderInline(trimmed)}</p>`);
    });
    closeList();
    return `<div class="ebi-rn-preview-inner">${out.join('')}</div>`;
  }

  function dispatchSync(ta) {
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    ta.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function applyWrap(ta, before, after, placeholder) {
    const start = ta.selectionStart ?? ta.value.length;
    const end = ta.selectionEnd ?? ta.value.length;
    const sel = ta.value.slice(start, end);
    const body = sel || placeholder;
    const replacement = before + body + after;
    ta.value = ta.value.slice(0, start) + replacement + ta.value.slice(end);
    ta.focus();
    const newStart = start + before.length;
    ta.setSelectionRange(newStart, newStart + body.length);
    dispatchSync(ta);
  }

  function applyLinePrefix(ta, prefixFn, fallbackText) {
    const val = ta.value;
    const start = ta.selectionStart ?? val.length;
    const end = ta.selectionEnd ?? val.length;
    const lineStart = val.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    let lineEnd = val.indexOf('\n', end);
    if (lineEnd < 0) lineEnd = val.length;

    const block = val.slice(lineStart, lineEnd);
    const lines = block ? block.split('\n') : [fallbackText || ''];
    const transformed = lines.map((ln, idx) => prefixFn(ln, idx)).join('\n');

    ta.value = val.slice(0, lineStart) + transformed + val.slice(lineEnd);
    ta.focus();
    ta.setSelectionRange(lineStart, lineStart + transformed.length);
    dispatchSync(ta);
  }

  function insertAtCursor(ta, snippet) {
    const val = ta.value;
    const start = ta.selectionStart ?? val.length;
    const end = ta.selectionEnd ?? val.length;
    const needsLeadingNl = start > 0 && val[start - 1] !== '\n';
    const textToInsert = (needsLeadingNl ? '\n' : '') + snippet;
    ta.value = val.slice(0, start) + textToInsert + val.slice(end);
    const pos = start + textToInsert.length;
    ta.focus();
    ta.setSelectionRange(pos, pos);
    dispatchSync(ta);
  }

  function handleAction(ta, action, arg) {
    if (action === 'h2') {
      applyLinePrefix(ta, (ln) => {
        const clean = ln.replace(/^#{1,3}\s+/, '').trim();
        return `## ${clean || 'Título de sección'}`;
      }, 'Título de sección');
    } else if (action === 'h3') {
      applyLinePrefix(ta, (ln) => {
        const clean = ln.replace(/^#{1,3}\s+/, '').trim();
        return `### ${clean || 'Subtítulo'}`;
      }, 'Subtítulo');
    } else if (action === 'bold') {
      applyWrap(ta, '**', '**', 'texto destacado');
    } else if (action === 'italic') {
      applyWrap(ta, '*', '*', 'énfasis');
    } else if (action === 'ul') {
      applyLinePrefix(ta, (ln) => {
        const clean = ln.replace(/^([-*•]|\d+[.)])\s+/, '');
        return `- ${clean || 'Observación'}`;
      }, 'Observación');
    } else if (action === 'ol') {
      applyLinePrefix(ta, (ln, idx) => {
        const clean = ln.replace(/^([-*•]|\d+[.)])\s+/, '');
        return `${idx + 1}. ${clean || 'Punto'}`;
      }, 'Punto');
    } else if (action === 'check') {
      applyLinePrefix(ta, (ln) => {
        const clean = ln.replace(/^[-*•]\s+(\[[ xX]\]\s+)?/, '');
        return `- [ ] ${clean || 'Acción o verificación'}`;
      }, 'Acción o verificación');
    } else if (action === 'quote') {
      applyLinePrefix(ta, (ln) => {
        const clean = ln.replace(/^>\s?/, '');
        return `> ${clean || '«Cita o frase clave del texto»'}`;
      }, '«Cita o frase clave del texto»');
    } else if (action === 'hr') {
      insertAtCursor(ta, '\n---\n');
    } else if (action === 'tpl') {
      const tpl = TEMPLATES.find(t => t.id === arg);
      if (tpl) insertAtCursor(ta, tpl.text + '\n');
    }
  }

  function isEligibleTextarea(ta) {
    if (!ta || ta.tagName !== 'TEXTAREA') return false;
    if (ta.dataset.ebiRnBound === '1') return false;
    if (ta.id && EXCLUDED_IDS.has(ta.id)) return false;
    if (ta.closest('.ebi-rn-wrap')) return false;
    if (ta.disabled || ta.readOnly) return false;
    return true;
  }

  function decorateTextarea(ta) {
    if (!isEligibleTextarea(ta)) return;
    const parent = ta.parentNode;
    if (!parent) return;

    ta.dataset.ebiRnBound = '1';

    const wrap = document.createElement('div');
    wrap.className = 'ebi-rn-wrap';

    const bar = document.createElement('div');
    bar.className = 'ebi-rn-bar';
    bar.innerHTML = `
      <div class="ebi-rn-btns">
        <button type="button" class="ebi-rn-btn" data-act="h2" title="Añadir Título principal (##)">H</button>
        <button type="button" class="ebi-rn-btn" data-act="h3" title="Añadir Subtítulo (###)">H₂</button>
        <span class="ebi-rn-sep"></span>
        <button type="button" class="ebi-rn-btn" data-act="bold" title="Negrita (Ctrl+B)"><strong>B</strong></button>
        <button type="button" class="ebi-rn-btn" data-act="italic" title="Cursiva (Ctrl+I)"><em>I</em></button>
        <span class="ebi-rn-sep"></span>
        <button type="button" class="ebi-rn-btn" data-act="ul" title="Lista con viñetas">• Lista</button>
        <button type="button" class="ebi-rn-btn" data-act="ol" title="Lista numerada">1. Num</button>
        <button type="button" class="ebi-rn-btn" data-act="check" title="Lista de verificación / acción">☐ Punto</button>
        <button type="button" class="ebi-rn-btn" data-act="quote" title="Cita del texto bíblico">❝ Cita</button>
        <button type="button" class="ebi-rn-btn" data-act="hr" title="Línea separadora">—</button>
        <select class="ebi-rn-tpl-sel" title="Insertar plantilla estructurada rápida" aria-label="Insertar plantilla rápida">
          <option value="">📋 Plantilla…</option>
          ${TEMPLATES.map(t => `<option value="${t.id}">${esc(t.label)}</option>`).join('')}
        </select>
      </div>
      <button type="button" class="ebi-rn-btn ebi-rn-preview-toggle" data-act="preview" title="Alternar entre edición y vista organizada">👁️ Vista previa</button>
    `;

    const preview = document.createElement('div');
    preview.className = 'ebi-rn-preview';
    preview.style.display = 'none';

    parent.insertBefore(wrap, ta);
    wrap.appendChild(bar);
    wrap.appendChild(ta);
    wrap.appendChild(preview);

    let inPreview = false;

    function setPreviewMode(on) {
      inPreview = Boolean(on);
      const toggleBtn = bar.querySelector('.ebi-rn-preview-toggle');
      if (inPreview) {
        preview.innerHTML = renderMarkdownHtml(ta.value);
        preview.style.display = 'block';
        ta.style.display = 'none';
        if (toggleBtn) {
          toggleBtn.classList.add('active');
          toggleBtn.textContent = '✏️ Editar';
        }
      } else {
        preview.style.display = 'none';
        ta.style.display = '';
        if (toggleBtn) {
          toggleBtn.classList.remove('active');
          toggleBtn.textContent = '👁️ Vista previa';
        }
        ta.focus();
      }
    }

    bar.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      const act = btn.getAttribute('data-act');
      if (act === 'preview') {
        setPreviewMode(!inPreview);
        return;
      }
      if (inPreview) setPreviewMode(false);
      handleAction(ta, act);
    });

    const tplSel = bar.querySelector('.ebi-rn-tpl-sel');
    if (tplSel) {
      tplSel.addEventListener('change', () => {
        const val = tplSel.value;
        tplSel.value = '';
        if (!val) return;
        if (inPreview) setPreviewMode(false);
        handleAction(ta, 'tpl', val);
      });
    }

    // Permitir marcar/desmarcar casillas ☐ directamente en Vista Previa
    preview.addEventListener('change', (e) => {
      const chk = e.target.closest('input[type="checkbox"][data-rn-line]');
      if (!chk) return;
      const lineIdx = parseInt(chk.getAttribute('data-rn-line'), 10);
      const lines = String(ta.value || '').replace(/\r\n/g, '\n').split('\n');
      if (lineIdx >= 0 && lineIdx < lines.length) {
        lines[lineIdx] = chk.checked
          ? lines[lineIdx].replace(/^(\s*[-*]\s+)\[ \]/, '$1[x]')
          : lines[lineIdx].replace(/^(\s*[-*]\s+)\[[xX]\]/, '$1[ ]');
        ta.value = lines.join('\n');
        dispatchSync(ta);
        preview.innerHTML = renderMarkdownHtml(ta.value);
      }
    });

    // Atajos Ctrl+B / Ctrl+I dentro del cuadro de texto
    ta.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'b') {
        e.preventDefault();
        handleAction(ta, 'bold');
      } else if (k === 'i') {
        e.preventDefault();
        handleAction(ta, 'italic');
      }
    });
  }

  function enhanceAll(rootEl) {
    if (isEnhancing) return;
    isEnhancing = true;
    try {
      const scope = rootEl || document.getElementById('mesaInteractiva') || document;
      scope.querySelectorAll('textarea').forEach(decorateTextarea);
    } finally {
      isEnhancing = false;
    }
  }

  function init() {
    const mesa = document.getElementById('mesaInteractiva');
    if (!mesa) return;
    enhanceAll(mesa);
    observer = new MutationObserver(() => {
      if (isEnhancing) return;
      enhanceAll(mesa);
    });
    observer.observe(mesa, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  return {
    enhanceAll,
    renderMarkdownHtml
  };
})();
