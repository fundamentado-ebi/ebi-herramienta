// ============================================================================
// VISOR INTEGRADO DEL CURSO OFICIAL GRAMMAR EQUIP (6 LECCIONES · 81 PASOS)
// + BIBLIOTECA PDF LOCAL (BASDIAG, QUICKR, INTDIAG, EJEMPLOS NT)
// Usa .ecv-layout (2 columnas) idéntico a Markup, Fraseo y Arcing
// ============================================================================
window.GrammarCourseViewer = (function () {
  const STATE_KEY = 'ebi_grammar_course_viewer_v1';
  const DONE_KEY = 'ebi_grammar_course_done_v1';
  const ASSET_BASE = window.GRAMMAR_ASSET_BASE || './curso-grammar';

  const LESSON_SAMPLE_MAP = {
    1: 'ro6_23a',
    2: 'jn3_16a',
    3: 'ro6_23a',
    4: 'ro5_1',
    5: 'stg1_2_comp',
    6: 'fil4_13'
  };

  let state = {
    lessonId: 1,
    stepIndex: 0,
    searchQuery: '',
    completed: {},
    quizAnswers: {} // { 'qKey': optionIdx }
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p) {
          state.lessonId = Number(p.lessonId) || 1;
          state.stepIndex = Number(p.stepIndex) || 0;
        }
      }
      const d = localStorage.getItem(DONE_KEY);
      if (d) state.completed = JSON.parse(d) || {};
    } catch (e) {}
  }

  function saveState() {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify({ lessonId: state.lessonId, stepIndex: state.stepIndex }));
      localStorage.setItem(DONE_KEY, JSON.stringify(state.completed || {}));
    } catch (e) {}
  }

  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function formatInline(text) {
    let out = esc(text || '');
    out = out.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
    out = out.replace(/\n/g, '<br>');
    return out;
  }

  function getLessons() {
    const out = [];
    if (!window.GRAMMAR_COURSE_LESSONS) return out;
    for (let i = 1; i <= 6; i++) {
      const raw = window.GRAMMAR_COURSE_LESSONS[i];
      if (!raw) continue;
      out.push({
        id: i,
        title: raw.title || `Lección ${i}`,
        shortTitle: raw.shortTitle || `L${i}`,
        passage: raw.passage || '',
        steps: raw.steps || []
      });
    }
    return out;
  }

  function getProgressStats(lessons) {
    let total = 0;
    let done = 0;
    lessons.forEach(l => {
      l.steps.forEach(s => {
        total++;
        if (state.completed[`${l.id}:${s.id}`]) done++;
      });
    });
    return { total, done, pct: total ? Math.round((done / total) * 100) : 0 };
  }

  function searchLessons(lessons, query) {
    const q = String(query || '').trim().toLowerCase();
    if (q.length < 2) return [];
    const hits = [];
    lessons.forEach(l => {
      l.steps.forEach((s, idx) => {
        const hay = [s.num, s.title, l.title, l.passage]
          .concat((s.blocks || []).map(b => [b.text, b.title, b.caption, (b.items || []).join(' ')].join(' ')))
          .join(' ')
          .toLowerCase();
        const pos = hay.indexOf(q);
        if (pos >= 0) {
          const snippet = hay.slice(Math.max(0, pos - 30), pos + 80).replace(/\s+/g, ' ').trim();
          hits.push({
            lessonId: l.id,
            stepIndex: idx,
            num: s.num,
            title: s.title,
            lessonShort: l.shortTitle,
            snippet: snippet ? `…${snippet}…` : ''
          });
        }
      });
    });
    return hits.slice(0, 35);
  }

  function renderQuizBlock(b, keyPrefix) {
    const questions = b.questions || [];
    return `
      <div class="ecv-quiz-box">
        <div class="ecv-quiz-title">📝 ${esc(b.title || 'Cuestionario de Verificación')} (${questions.length} preguntas)</div>
        ${questions.map((q, qi) => {
          const qKey = `${keyPrefix}_q${qi}`;
          const picked = state.quizAnswers[qKey];
          const correctIdx = typeof q.correct === 'number' ? q.correct : (typeof q.answer === 'number' ? q.answer : -1);
          return `
            <div class="ecv-quiz-q">
              <div class="ecv-quiz-prompt">${formatInline(q.prompt || q.question || '')}</div>
              <div class="ecv-quiz-opts">
                ${(q.options || []).map((opt, oi) => {
                  const isPicked = picked === oi;
                  const isRight = correctIdx >= 0 && oi === correctIdx;
                  let cls = 'ecv-quiz-opt';
                  if (picked !== undefined) {
                    if (isRight) cls += ' is-correct';
                    else if (isPicked && correctIdx >= 0) cls += ' is-wrong';
                    else if (isPicked) cls += ' is-selected';
                  }
                  return `
                    <button type="button" class="${cls}" onclick="GrammarCourseViewer.answerQuiz('${esc(qKey)}', ${oi})">
                      <span>${String.fromCharCode(65 + oi)}.</span> ${formatInline(opt)}
                    </button>
                  `;
                }).join('')}
              </div>
              ${picked !== undefined && q.explanation ? `<div class="ecv-quiz-exp">💡 ${formatInline(q.explanation)}</div>` : ''}
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  function renderStepContent(lesson, step) {
    const key = `${lesson.id}:${step.id}`;
    const isDone = !!state.completed[key];
    const sampleId = LESSON_SAMPLE_MAP[lesson.id] || 'jn3_16a';

    let html = `
      <div class="ecv-step-header">
        <div class="ecv-step-meta">
          <span class="ecv-badge">${esc(lesson.shortTitle)}</span>
          <span class="ecv-badge alt">Sección ${esc(step.num)}</span>
          ${lesson.passage ? `<span class="ecv-badge subtle">📐 ${esc(lesson.passage)}</span>` : ''}
        </div>
        <h2>${esc(step.num)} — ${esc(step.title)}</h2>
      </div>
    `;

    (step.blocks || []).forEach((b, bIdx) => {
      if (b.type === 'heading') {
        const tag = b.level === 2 ? 'h3' : 'h4';
        html += `<${tag} class="ecv-h">${formatInline(b.text)}</${tag}>`;
      } else if (b.type === 'paragraph') {
        html += `<p class="ecv-p">${formatInline(b.text)}</p>`;
      } else if (b.type === 'blockquote') {
        html += `<blockquote class="ecv-quote">${formatInline(b.text)}</blockquote>`;
      } else if (b.type === 'callout') {
        html += `
          <div class="ecv-callout ${esc(b.style || '')}">
            ${b.title ? `<div class="ecv-callout-title">${formatInline(b.title)}</div>` : ''}
            <div>${formatInline(b.text)}</div>
          </div>
        `;
      } else if (b.type === 'list') {
        const tag = b.ordered ? 'ol' : 'ul';
        html += `<${tag} class="ecv-list">${(b.items || []).map(it => `<li>${formatInline(it)}</li>`).join('')}</${tag}>`;
      } else if (b.type === 'table') {
        html += `
          <div class="ecv-table-wrap">
            ${b.title ? `<div class="ecv-table-title">📊 ${esc(b.title)}</div>` : ''}
            <table class="standard-table">
              ${(b.headers && b.headers.length) ? `<thead><tr>${b.headers.map(h => `<th>${formatInline(h)}</th>`).join('')}</tr></thead>` : ''}
              <tbody>
                ${(b.rows || []).map(row => `<tr>${row.map(cell => `<td>${formatInline(cell)}</td>`).join('')}</tr>`).join('')}
              </tbody>
            </table>
          </div>
        `;
      } else if (b.type === 'video') {
        html += `
          <div class="ecv-media-card video">
            <div>
              <strong>🎬 ${esc(b.title || 'Video de la lección')}</strong>
              <div class="ecv-media-sub">Video original de ${esc(b.platform || 'Vimeo')} (requiere internet)</div>
            </div>
            ${b.url ? `<a class="ecv-btn secondary" href="${esc(b.url)}" target="_blank" rel="noopener">▶ Ver video ↗</a>` : ''}
          </div>
        `;
      } else if (b.type === 'pdf') {
        const localHref = `${ASSET_BASE}/pdf/${encodeURIComponent(b.file || '')}`;
        html += `
          <div class="ecv-media-card pdf">
            <div>
              <strong>📄 ${esc(b.title || b.file)}</strong>
              <div class="ecv-media-sub">${esc(b.desc || b.file || '')}</div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${b.url ? `<a class="ecv-btn primary" href="${esc(b.url)}" target="_blank" rel="noopener">🌐 Abrir PDF Oficial ↗</a>` : ''}
              ${b.file ? `<a class="ecv-btn secondary" href="${localHref}" target="_blank">📂 Local (pdf/)</a>` : ''}
            </div>
          </div>
        `;
      } else if (b.type === 'image') {
        const localSrc = `${ASSET_BASE}/img/${encodeURIComponent(b.file || '')}`;
        const remoteUrl = b.url || '';
        const fbId = `gram-img-fb-${lesson.id}-${step.id}-${bIdx}`;
        const onErr = remoteUrl
          ? `if(!this.dataset.triedRemote){this.dataset.triedRemote='1';this.src='${esc(remoteUrl)}';}else{this.style.display='none';var el=document.getElementById('${fbId}');if(el)el.style.display='block';}`
          : `this.style.display='none';var el=document.getElementById('${fbId}');if(el)el.style.display='block';`;
        html += `
          <figure class="ecv-figure">
            <img src="${localSrc}" alt="${esc(b.caption || b.file || 'Diagrama gramatical')}" loading="lazy" onerror="${onErr}" />
            <div id="${fbId}" style="display:none;font-size:0.82rem;opacity:0.85;">
              🖼️ Figura <code>${esc(b.file || '')}</code> no disponible sin conexión.${remoteUrl ? ` <a href="${esc(remoteUrl)}" target="_blank" rel="noopener">Abrir en línea ↗</a>` : ''}
            </div>
            ${b.caption ? `<figcaption>${esc(b.caption)}</figcaption>` : ''}
          </figure>
        `;
      } else if (b.type === 'quiz_mc') {
        html += renderQuizBlock(b, `${lesson.id}_${step.id}_${bIdx}`);
      }
    });

    html += `
      <div class="ecv-bridge-banner">
        <div>
          <strong>🔬 ¿Practicar lo aprendido en el Taller de Diagramming (Reed-Kellogg / BASDIAG)?</strong>
          <div style="font-size:0.83rem;opacity:0.9;margin-top:3px;">Abre un modelo resuelto o carga cualquier versículo desde tus 9 Biblias locales en el lienzo SVG interactivo.</div>
        </div>
        <button type="button" class="ecv-btn primary" onclick="GrammarCourseViewer.practiceInStudio('${esc(sampleId)}')">🔬 Practicar en Taller de Diagramming →</button>
      </div>
    `;

    html += `
      <div class="ecv-footer-nav">
        <button type="button" class="ecv-btn secondary" onclick="GrammarCourseViewer.navigate(-1)">← Sección anterior</button>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <span style="font-size:0.82rem;opacity:0.8;">Lección ${lesson.id} de 6 • Paso ${state.stepIndex + 1} de ${lesson.steps.length}</span>
          <button type="button" class="ecv-btn ${isDone ? 'secondary' : 'primary'}" onclick="GrammarCourseViewer.toggleDone('${esc(key)}')">
            ${isDone ? '✓ Completado' : '✓ Marcar completado'}
          </button>
        </div>
        <button type="button" class="ecv-btn primary" onclick="GrammarCourseViewer.navigate(1)">Siguiente sección →</button>
      </div>
    `;

    return html;
  }

  function renderPdfLibrarySidebar() {
    const metaRes = (window.GRAMMAR_COURSE_META && window.GRAMMAR_COURSE_META.resources) || [];
    const localGroups = (window.GRAMMAR_KNOWLEDGE && window.GRAMMAR_KNOWLEDGE.LOCAL_PDF_LIBRARY) || [];
    const totalCount = metaRes.length + localGroups.reduce((acc, g) => acc + g.items.length, 0);

    return `
      <details class="ecv-pdf-accordion">
        <summary>📑 Biblioteca PDF Grammar &amp; KoineWorks (${totalCount} guías)</summary>
        <div class="ecv-pdf-list">
          ${metaRes.length ? `<div style="font-size:0.72rem;font-weight:800;opacity:0.75;margin:4px 0 2px;">Curso Oficial EQUIP (En línea)</div>` : ''}
          ${metaRes.map(r => `
            <a class="ecv-pdf-link" href="${esc(r.url)}" target="_blank" rel="noopener" title="${esc(r.title)}">
              🌐 ${esc(r.title)}
            </a>
          `).join('')}
          ${localGroups.map(g => `
            <div style="font-size:0.72rem;font-weight:800;opacity:0.75;margin:8px 0 2px;">${esc(g.group)}</div>
            ${g.items.map(it => `
              <a class="ecv-pdf-link" href="${ASSET_BASE}/pdf/${encodeURIComponent(it.file)}" target="_blank" title="${esc(it.desc)}">
                📄 ${esc(it.title)}
              </a>
            `).join('')}
          `).join('')}
        </div>
      </details>
    `;
  }

  function render() {
    const root = document.getElementById('grammarCourseViewerMount');
    if (!root) return;

    const lessons = getLessons();
    if (!lessons.length) {
      root.innerHTML = `<div class="ecv-callout">No se encontraron las lecciones en <code>./curso-grammar/data/</code>.</div>`;
      return;
    }

    const lesson = lessons.find(l => l.id === state.lessonId) || lessons[0];
    if (state.stepIndex >= lesson.steps.length) state.stepIndex = 0;
    const step = lesson.steps[state.stepIndex] || lesson.steps[0];
    const stats = getProgressStats(lessons);
    const searchHits = searchLessons(lessons, state.searchQuery);

    const hasReturn = window.DiagrammingStudio && typeof window.DiagrammingStudio.hasReturnContext === 'function' && window.DiagrammingStudio.hasReturnContext();

    root.innerHTML = `
      ${hasReturn ? `
        <div style="margin-bottom:10px;display:flex;justify-content:flex-end;">
          <button type="button" class="ecv-btn primary" onclick="window.returnToDiagrammingStudio()">← Volver al Taller de Diagramming</button>
        </div>
      ` : ''}
      <div class="ecv-layout">
        <aside class="ecv-sidebar">
          <div style="margin-bottom:10px;padding:8px 10px;border-radius:9px;background:var(--fs-surface-alt);border:1px solid var(--fs-border);">
            <div style="font-size:0.8rem;font-weight:800;color:var(--fs-primary);">🔬 Curso Oficial EQUIP: Grammar</div>
            <div style="font-size:0.74rem;color:var(--fs-muted);margin-top:2px;">6 Lecciones · Progreso: ${stats.done}/${stats.total} pasos (${stats.pct}%)</div>
            <div style="height:5px;background:var(--fs-border);border-radius:99px;overflow:hidden;margin-top:5px;">
              <div style="height:100%;width:${stats.pct}%;background:#0d9488;transition:width 0.25s;"></div>
            </div>
          </div>

          <div class="ecv-search-box">
            <input type="text" id="gram-search-input" value="${esc(state.searchQuery)}"
              placeholder="🔎 Buscar en las 6 lecciones (ej: objeto directo, participio, relativo…)"
              oninput="GrammarCourseViewer.onSearch(this.value)" />
            ${state.searchQuery ? `<button type="button" class="ecv-clear-search" onclick="GrammarCourseViewer.onSearch('')" title="Limpiar búsqueda">✕</button>` : ''}
          </div>

          ${state.searchQuery.trim().length >= 2 ? `
            <div class="ecv-search-results">
              <div class="ecv-search-title">Resultados (${searchHits.length}):</div>
              ${searchHits.length === 0
                ? `<div style="padding:8px;font-size:0.82rem;opacity:0.75;">Sin coincidencias para «${esc(state.searchQuery)}».</div>`
                : searchHits.map(h => `
                  <button type="button" class="ecv-hit-btn" onclick="GrammarCourseViewer.openStep(${h.lessonId}, ${h.stepIndex}, true)">
                    <strong>${esc(h.num)} — ${esc(h.title)}</strong>
                    <span>${esc(h.lessonShort)}</span>
                    ${h.snippet ? `<em>${esc(h.snippet)}</em>` : ''}
                  </button>
                `).join('')
              }
            </div>
          ` : `
            <div class="ecv-lessons-tree">
              ${lessons.map(l => {
                const isOpen = l.id === lesson.id;
                const lDone = l.steps.filter(s => state.completed[`${l.id}:${s.id}`]).length;
                return `
                  <div class="ecv-lesson-group ${isOpen ? 'open' : ''}">
                    <button type="button" class="ecv-lesson-head" onclick="GrammarCourseViewer.selectLesson(${l.id})">
                      <span>${esc(l.shortTitle)}</span>
                      <small>${lDone}/${l.steps.length}</small>
                    </button>
                    ${isOpen ? `
                      <div class="ecv-step-list">
                        ${l.steps.map((s, idx) => {
                          const sDone = !!state.completed[`${l.id}:${s.id}`];
                          return `
                            <button type="button" class="ecv-step-item ${idx === state.stepIndex ? 'active' : ''}"
                              onclick="GrammarCourseViewer.openStep(${l.id}, ${idx}, false)">
                              <span class="ecv-step-num">${esc(s.num)}</span>
                              <span class="ecv-step-title">${esc(s.title)}</span>
                              ${sDone ? `<span class="ecv-done-dot" title="Completado">✓</span>` : ''}
                            </button>
                          `;
                        }).join('')}
                      </div>
                    ` : ''}
                  </div>
                `;
              }).join('')}
            </div>
          `}

          ${renderPdfLibrarySidebar()}

          <button type="button" class="ecv-btn primary" style="width:100%;margin-top:10px;justify-content:center;" onclick="window.openDiagrammingStudioInMesa()">
            🔬 Abrir Taller de Diagramming →
          </button>
        </aside>

        <article class="ecv-content">
          ${renderStepContent(lesson, step)}
        </article>
      </div>
    `;
  }

  function selectLesson(lessonId) {
    state.lessonId = Number(lessonId) || 1;
    state.stepIndex = 0;
    saveState();
    render();
  }

  function openStep(lessonId, stepIndex, clearSearch) {
    state.lessonId = Number(lessonId) || 1;
    state.stepIndex = Number(stepIndex) || 0;
    if (clearSearch) state.searchQuery = '';
    saveState();
    render();
  }

  function openLesson(lessonId) {
    if (typeof window.goToShortcut === 'function') {
      window.goToShortcut('paso4', 'paso4-diagramming');
    }
    setTimeout(() => {
      if (typeof window.switchPaso4DiagramView === 'function') {
        window.switchPaso4DiagramView('course');
      }
      selectLesson(lessonId);
    }, 70);
  }

  function navigate(delta) {
    const lessons = getLessons();
    if (!lessons.length) return;
    const flat = [];
    lessons.forEach(l => l.steps.forEach((_, idx) => flat.push({ lessonId: l.id, stepIndex: idx })));
    const cur = flat.findIndex(x => x.lessonId === state.lessonId && x.stepIndex === state.stepIndex);
    const next = cur + delta;
    if (next >= 0 && next < flat.length) {
      state.lessonId = flat[next].lessonId;
      state.stepIndex = flat[next].stepIndex;
      saveState();
      render();
      const root = document.getElementById('grammarCourseViewerMount');
      if (root) root.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function toggleDone(key) {
    state.completed[key] = !state.completed[key];
    saveState();
    render();
  }

  function answerQuiz(qKey, optIdx) {
    state.quizAnswers[qKey] = optIdx;
    render();
  }

  function onSearch(val) {
    state.searchQuery = val || '';
    render();
    const inp = document.getElementById('gram-search-input');
    if (inp) {
      inp.focus();
      try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) {}
    }
  }

  function practiceInStudio(sampleId) {
    window.openDiagrammingStudioInMesa();
    if (sampleId && window.DiagrammingStudio && typeof window.DiagrammingStudio.loadSample === 'function') {
      window.DiagrammingStudio.loadSample(sampleId);
    }
  }

  window.switchPaso4DiagramView = function (view) {
    const isCourse = view === 'course';
    const sumPane = document.getElementById('paso4DiagramSummaryPane');
    const crsPane = document.getElementById('paso4GrammarCoursePane');
    const btnSum = document.getElementById('btnPaso4DiagramSummary');
    const btnCrs = document.getElementById('btnPaso4GrammarCourse');
    if (sumPane) sumPane.style.display = isCourse ? 'none' : 'block';
    if (crsPane) crsPane.style.display = isCourse ? 'block' : 'none';
    if (btnSum) btnSum.classList.toggle('active', !isCourse);
    if (btnCrs) btnCrs.classList.toggle('active', isCourse);
    if (isCourse) render();
  };

  window.openDiagrammingStudioInMesa = function () {
    if (typeof window.selectMainSection === 'function') {
      window.selectMainSection('mesaInteractiva');
    }
    const mesaBtn = Array.from(document.querySelectorAll('.mesaInteractiva-btn')).find(b => (b.getAttribute('onclick') || '').includes('mesa-diagramming'));
    if (mesaBtn && typeof window.openSubTab === 'function') {
      window.openSubTab({ currentTarget: mesaBtn }, 'mesa-diagramming', 'mesa-tab');
    }
    if (window.DiagrammingStudio) {
      window.DiagrammingStudio.clearReturnContext();
      window.DiagrammingStudio.render();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  window.returnToDiagrammingStudio = function () {
    window.openDiagrammingStudioInMesa();
  };

  loadState();
  document.addEventListener('DOMContentLoaded', render);

  return {
    render,
    selectLesson,
    openStep,
    openLesson,
    navigate,
    toggleDone,
    answerQuiz,
    onSearch,
    practiceInStudio
  };
})();
