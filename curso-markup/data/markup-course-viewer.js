// ============================================================================
// VISOR INTEGRADO DEL CURSO OFICIAL MARKUP EQUIP (11 LECCIONES · 7 LENTES)
// Usa el sistema visual .ecv-layout idéntico al Curso EQUIP de Fraseo (2 columnas)
// Conectado bidireccionalmente con Mesa de Trabajo (Taller de Markup)
// ============================================================================
window.MarkupCourseViewer = (function () {
  const STATE_KEY = 'ebi_markup_course_viewer_v1';
  const DONE_KEY = 'ebi_markup_course_done_v1';
  const ASSET_BASE = window.MARKUP_ASSET_BASE || './curso-markup';

  let state = {
    lessonId: 1,
    stepIndex: 0,
    searchQuery: '',
    completed: {}
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          state.lessonId = Number(parsed.lessonId) || 1;
          state.stepIndex = Number(parsed.stepIndex) || 0;
        }
      }
      const rawDone = localStorage.getItem(DONE_KEY);
      if (rawDone) state.completed = JSON.parse(rawDone) || {};
    } catch (e) {}
  }

  function saveState() {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify({
        lessonId: state.lessonId,
        stepIndex: state.stepIndex
      }));
      localStorage.setItem(DONE_KEY, JSON.stringify(state.completed || {}));
    } catch (e) {}
  }

  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getLessons() {
    const out = [];
    if (!window.MARKUP_COURSE_LESSONS) return out;
    for (let i = 1; i <= 11; i++) {
      const rawLesson = window.MARKUP_COURSE_LESSONS[i];
      if (!rawLesson) continue;
      const cleanSteps = (rawLesson.steps || []).filter(st => !/encuesta del curso/i.test(st.title || ''));
      out.push(Object.assign({}, rawLesson, { steps: cleanSteps }));
    }
    return out;
  }

  function getLessonById(id) {
    return getLessons().find(l => l.id === Number(id)) || getLessons()[0] || null;
  }

  function searchAllSteps(query) {
    const q = String(query || '').trim().toLowerCase();
    if (q.length < 2) return [];
    const results = [];
    getLessons().forEach(lesson => {
      lesson.steps.forEach((st, idx) => {
        const titleHit = (st.title || '').toLowerCase().includes(q) || (st.num || '').toLowerCase().includes(q);
        let snippet = '';
        if (!titleHit) {
          for (const b of (st.blocks || [])) {
            const txt = [b.title, b.text, b.caption, (b.items || []).join(' ')].filter(Boolean).join(' ');
            const pos = txt.toLowerCase().indexOf(q);
            if (pos >= 0) {
              const start = Math.max(0, pos - 40);
              snippet = (start > 0 ? '…' : '') + txt.slice(start, pos + 100) + (pos + 100 < txt.length ? '…' : '');
              break;
            }
          }
        }
        if (titleHit || snippet) {
          results.push({
            lessonId: lesson.id,
            lessonShort: lesson.shortTitle,
            stepIndex: idx,
            num: st.num,
            title: st.title,
            snippet
          });
        }
      });
    });
    return results.slice(0, 25);
  }

  function renderQuizReference(b) {
    if (!b || !Array.isArray(b.questions) || !b.questions.length) return '';
    const itemsHtml = b.questions.map((q, idx) => {
      const correctOpt = Array.isArray(q.options) ? q.options[q.correctIndex] : '';
      return `
        <div class="ecv-ref-case">
          <div class="ecv-ref-q"><strong>Caso ${idx + 1}:</strong> ${esc(q.prompt)}</div>
          ${correctOpt ? `<div class="ecv-ref-a">✅ <strong>Principio clave:</strong> ${esc(correctOpt)}</div>` : ''}
          ${q.explanation ? `<div class="ecv-ref-exp">💡 ${esc(q.explanation)}</div>` : ''}
        </div>
      `;
    }).join('');
    return `
      <div class="ecv-solved-box">
        <div class="ecv-solved-head">📌 Casos Resueltos y Puntos Clave (${esc(b.title || 'Síntesis Práctica')})</div>
        ${itemsHtml}
      </div>
    `;
  }

  function mapLessonToLensNum(lessonId) {
    const map = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 4, 7: 4, 8: 5, 9: 6, 10: 7, 11: 8 };
    return map[lessonId] !== undefined ? map[lessonId] : 1;
  }

  function renderStepBody(lesson, step) {
    if (!lesson || !step) return '<p>Selecciona una lección para comenzar.</p>';
    const key = `${lesson.id}:${step.id}`;
    const isDone = !!state.completed[key];
    const hasReturn = window.MarkupStudio && typeof window.MarkupStudio.hasReturnContext === 'function' && window.MarkupStudio.hasReturnContext();
    const targetLens = mapLessonToLensNum(lesson.id);

    let html = `
      <div class="ecv-step-header">
        <div>
          <div class="ecv-breadcrumb">${esc(lesson.title)} • Sección ${esc(step.num)}</div>
          <h3 class="ecv-step-title">${esc(step.title)}</h3>
        </div>
        <div class="ecv-step-actions">
          ${hasReturn ? `<button type="button" class="ecv-btn primary" onclick="window.returnToMarkupStudio()">↩ Volver a mi Taller de Markup</button>` : ''}
          <button type="button" class="ecv-btn secondary" onclick="window.openMarkupStudioInMesa(${targetLens})">🔭 Practicar este Lente en Mesa</button>
          <button type="button" class="ecv-btn secondary" onclick="window.openGrammarSearchWithQuery('')">🔍 Búsqueda Gramatical</button>
        </div>
      </div>
    `;

    (step.blocks || []).forEach((b, bIdx) => {
      if (b.type === 'paragraph') {
        html += `<p class="ecv-p">${esc(b.text)}</p>`;
      } else if (b.type === 'heading') {
        const lvl = Math.min(5, Math.max(3, (b.level || 3) + 1));
        html += `<h${lvl} class="ecv-h">${esc(b.text)}</h${lvl}>`;
      } else if (b.type === 'list') {
        const tag = b.ordered ? 'ol' : 'ul';
        html += `<${tag} class="ecv-list">` + (b.items || []).map(it => `<li>${esc(it)}</li>`).join('') + `</${tag}>`;
      } else if (b.type === 'callout') {
        html += `
          <div class="ecv-callout ${esc(b.style || 'subtle')}">
            ${b.title ? `<div class="ecv-callout-title">${esc(b.title)}</div>` : ''}
            <div>${esc(b.text)}</div>
          </div>
        `;
      } else if (b.type === 'blockquote') {
        html += `<blockquote class="ecv-quote">${esc(b.text)}</blockquote>`;
      } else if (b.type === 'video') {
        html += `
          <div class="ecv-media-card video">
            <div>
              <strong>🎬 ${esc(b.title)}</strong>
              <div class="ecv-media-sub">Video original de ${esc(b.platform || 'Vimeo')} (requiere internet)</div>
            </div>
            <a class="ecv-btn secondary" href="${esc(b.url)}" target="_blank" rel="noopener">▶ Ver video ↗</a>
          </div>
        `;
      } else if (b.type === 'pdf') {
        const localHref = `${ASSET_BASE}/pdf/${encodeURIComponent(b.file)}`;
        html += `
          <div class="ecv-media-card pdf">
            <div>
              <strong>📄 ${esc(b.title)}</strong>
              <div class="ecv-media-sub">${esc(b.desc || b.file)}</div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <a class="ecv-btn primary" href="${localHref}" target="_blank">📂 Abrir PDF local</a>
              ${b.url ? `<a class="ecv-btn secondary" href="${esc(b.url)}" target="_blank" rel="noopener">🌐 Original</a>` : ''}
            </div>
          </div>
        `;
      } else if (b.type === 'image') {
        const imgSrc = `${ASSET_BASE}/img/${encodeURIComponent(b.file)}`;
        const fbId = `mkv-img-fb-${lesson.id}-${step.id}-${bIdx}`;
        html += `
          <figure class="ecv-figure">
            <img src="${imgSrc}" alt="${esc(b.caption || b.file)}" loading="lazy"
              onerror="this.style.display='none'; var el=document.getElementById('${fbId}'); if(el) el.style.display='block';" />
            <div id="${fbId}" style="display:none;font-size:0.82rem;opacity:0.8;">
              🖼️ Imagen local <code>${esc(b.file)}</code> no encontrada.${b.url ? ` <a href="${esc(b.url)}" target="_blank" rel="noopener">Ver en línea ↗</a>` : ''}
            </div>
            ${b.caption ? `<figcaption>${esc(b.caption)}</figcaption>` : ''}
          </figure>
        `;
      } else if (b.type === 'quiz_mc') {
        html += renderQuizReference(b);
      }
    });

    const meta = window.MARKUP_COURSE_META || {};
    if (lesson.id === 1 && state.stepIndex === 0 && Array.isArray(meta.cheatSheets) && meta.cheatSheets.length) {
      html += `
        <div class="ecv-media-card pdf" style="margin-top:16px;">
          <div>
            <strong>📄 ${esc(meta.cheatSheets[0].title)}</strong>
            <div class="ecv-media-sub">Programa oficial completo del curso Markup (Los 7 Lentes)</div>
          </div>
          <a class="ecv-btn secondary" href="${esc(meta.cheatSheets[0].url)}" target="_blank" rel="noopener">🌐 Abrir Syllabus PDF ↗</a>
        </div>
      `;
    }

    html += `
      <div class="ecv-bridge-banner">
        <div>
          <strong>🔭 ¿Listo para practicar ${esc(lesson.passage || 'este Lente')} en la Mesa de Trabajo?</strong>
          <div style="font-size:0.83rem;opacity:0.9;margin-top:3px;">Abre el Taller Interactivo de Markup con tus 9 Biblias locales, escáner offline de los 7 Lentes y Tutor IA.</div>
        </div>
        <button type="button" class="ecv-btn primary" onclick="window.openMarkupStudioInMesa(${targetLens})">🔭 Practicar en Taller de Markup →</button>
      </div>
    `;

    html += `
      <div class="ecv-footer-nav">
        <button type="button" class="ecv-btn secondary" onclick="MarkupCourseViewer.navigate(-1)">← Sección anterior</button>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <span style="font-size:0.82rem;opacity:0.8;">Lección ${lesson.id} de 11 • Paso ${state.stepIndex + 1} de ${lesson.steps.length}</span>
          <button type="button" class="ecv-btn ${isDone ? 'secondary' : 'primary'}" onclick="MarkupCourseViewer.toggleDone('${esc(key)}')">
            ${isDone ? '✓ Completado' : '✓ Marcar completado'}
          </button>
        </div>
        <button type="button" class="ecv-btn primary" onclick="MarkupCourseViewer.navigate(1)">Siguiente sección →</button>
      </div>
    `;

    return html;
  }

  function render() {
    const root = document.getElementById('markupCourseViewerMount');
    if (!root) return;

    const lessons = getLessons();
    if (!lessons.length) {
      root.innerHTML = `<div class="ecv-callout">No se encontraron las lecciones en <code>./curso-markup/data/</code>.</div>`;
      return;
    }

    let lesson = getLessonById(state.lessonId) || lessons[0];
    if (state.stepIndex < 0 || state.stepIndex >= lesson.steps.length) state.stepIndex = 0;
    const step = lesson.steps[state.stepIndex];

    let totalSteps = 0, doneSteps = 0;
    lessons.forEach(l => l.steps.forEach(s => {
      totalSteps++;
      if (state.completed[`${l.id}:${s.id}`]) doneSteps++;
    }));
    const pct = Math.round((doneSteps / Math.max(1, totalSteps)) * 100);
    const searchHits = state.searchQuery.trim().length >= 2 ? searchAllSteps(state.searchQuery) : [];

    root.innerHTML = `
      <div class="ecv-layout">
        <aside class="ecv-sidebar">
          <div style="margin-bottom:10px;padding:8px 10px;border-radius:9px;background:var(--fs-surface-alt);border:1px solid var(--fs-border);">
            <div style="font-size:0.8rem;font-weight:800;color:var(--fs-primary);">🔭 Curso Oficial Markup</div>
            <div style="font-size:0.74rem;color:var(--fs-muted);margin-top:2px;">Progreso: ${doneSteps}/${totalSteps} pasos (${pct}%)</div>
            <div style="height:5px;background:var(--fs-border);border-radius:99px;overflow:hidden;margin-top:5px;">
              <div style="height:100%;width:${pct}%;background:#10b981;transition:width 0.25s;"></div>
            </div>
          </div>

          <div class="ecv-search-box">
            <input type="text" id="mkv-search-input" value="${esc(state.searchQuery)}"
              placeholder="🔎 Buscar en las 11 lecciones (ej: ancla, mandato, lente…)"
              oninput="MarkupCourseViewer.onSearch(this.value)" />
            ${state.searchQuery ? `<button type="button" class="ecv-clear-search" onclick="MarkupCourseViewer.onSearch('')" title="Limpiar búsqueda">✕</button>` : ''}
          </div>

          ${state.searchQuery.trim().length >= 2 ? `
            <div class="ecv-search-results">
              <div class="ecv-search-title">Resultados (${searchHits.length}):</div>
              ${searchHits.length === 0
                ? `<div style="padding:8px;font-size:0.82rem;opacity:0.75;">Sin coincidencias para «${esc(state.searchQuery)}».</div>`
                : searchHits.map(h => `
                  <button type="button" class="ecv-hit-btn" onclick="MarkupCourseViewer.openStep(${h.lessonId}, ${h.stepIndex}, true)">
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
                    <button type="button" class="ecv-lesson-head" onclick="MarkupCourseViewer.selectLesson(${l.id})">
                      <span>${esc(l.shortTitle)}</span>
                      <small>${lDone}/${l.steps.length}</small>
                    </button>
                    ${isOpen ? `
                      <div class="ecv-step-list">
                        ${l.steps.map((s, idx) => {
                          const sDone = !!state.completed[`${l.id}:${s.id}`];
                          return `
                            <button type="button" class="ecv-step-item ${idx === state.stepIndex ? 'active' : ''}"
                              onclick="MarkupCourseViewer.openStep(${l.id}, ${idx}, false)">
                              <span class="ecv-step-num">${esc(s.num)}</span>
                              <span style="flex:1;">${esc(s.title)}</span>
                              ${sDone ? '<span style="color:#16a34a;font-weight:800;">✓</span>' : ''}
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
        </aside>
        <div class="ecv-content">
          ${renderStepBody(lesson, step)}
        </div>
      </div>
    `;
  }

  function openStep(lessonId, stepIndex, clearSearch) {
    state.lessonId = Number(lessonId) || 1;
    state.stepIndex = Number(stepIndex) || 0;
    if (clearSearch) state.searchQuery = '';
    saveState();
    render();
    const mount = document.getElementById('markupCourseViewerMount');
    if (mount) mount.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function openStepByNum(lessonId, stepNum) {
    if (typeof window.switchPaso1MarkupView === 'function') {
      window.switchPaso1MarkupView('course');
    }
    const lesson = getLessonById(lessonId);
    if (!lesson) return;
    const idx = lesson.steps.findIndex(s => String(s.num) === String(stepNum));
    openStep(lesson.id, idx >= 0 ? idx : 0, true);
  }

  function selectLesson(lessonId) {
    if (state.lessonId === Number(lessonId)) return;
    openStep(lessonId, 0, false);
  }

  function navigate(delta) {
    const lessons = getLessons();
    const curLIdx = lessons.findIndex(l => l.id === state.lessonId);
    if (curLIdx < 0) return;
    const nextIdx = state.stepIndex + delta;
    if (nextIdx >= 0 && nextIdx < lessons[curLIdx].steps.length) {
      openStep(state.lessonId, nextIdx, false);
    } else if (delta > 0 && curLIdx + 1 < lessons.length) {
      openStep(lessons[curLIdx + 1].id, 0, false);
    } else if (delta < 0 && curLIdx > 0) {
      const prevL = lessons[curLIdx - 1];
      openStep(prevL.id, prevL.steps.length - 1, false);
    }
  }

  function toggleDone(key) {
    state.completed[key] = !state.completed[key];
    saveState();
    render();
  }

  function onSearch(val) {
    state.searchQuery = val || '';
    render();
    const inp = document.getElementById('mkv-search-input');
    if (inp) {
      inp.focus();
      const len = inp.value.length;
      try { inp.setSelectionRange(len, len); } catch (e) {}
    }
  }

  window.switchPaso1MarkupView = function (view) {
    const isCourse = view === 'course';
    const sumPane = document.getElementById('paso1MarkupSummaryPane');
    const crsPane = document.getElementById('paso1MarkupCoursePane');
    const btnSum = document.getElementById('btnPaso1MarkupSummary');
    const btnCrs = document.getElementById('btnPaso1MarkupCourse');
    const tabSum = document.getElementById('tabPasoMarkupSummary');
    const tabCrs = document.getElementById('tabPasoMarkupCourse');
    if (sumPane) sumPane.style.display = isCourse ? 'none' : 'block';
    if (crsPane) crsPane.style.display = isCourse ? 'block' : 'none';
    if (btnSum) btnSum.classList.toggle('active', !isCourse);
    if (btnCrs) btnCrs.classList.toggle('active', isCourse);
    if (tabSum) tabSum.classList.toggle('active', !isCourse);
    if (tabCrs) tabCrs.classList.toggle('active', isCourse);
    if (typeof window.updateBreadcrumb === 'function') window.updateBreadcrumb();
    if (isCourse) render();
  };

  window.openMarkupStudioInMesa = function (lensNum) {
    if (typeof window.selectMainSection === 'function') {
      window.selectMainSection('mesaInteractiva');
    }
    const mesaBtn = Array.from(document.querySelectorAll('.mesaInteractiva-btn')).find(b => (b.getAttribute('onclick') || '').includes('mesa-markup'));
    if (mesaBtn && typeof window.openSubTab === 'function') {
      window.openSubTab({ currentTarget: mesaBtn }, 'mesa-markup', 'mesa-tab');
    }
    if (window.MarkupStudio) {
      window.MarkupStudio.clearReturnContext();
      if (typeof lensNum === 'number') window.MarkupStudio.goToStep(lensNum);
      else window.MarkupStudio.render();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  window.returnToMarkupStudio = function () {
    window.openMarkupStudioInMesa();
  };

  loadState();
  document.addEventListener('DOMContentLoaded', render);

  return {
    render,
    openStep,
    openStepByNum,
    selectLesson,
    navigate,
    toggleDone,
    onSearch
  };
})();
