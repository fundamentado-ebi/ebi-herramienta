// ============================================================================
// VISOR INTEGRADO DEL CURSO OFICIAL ARCING EQUIP (11 LECCIONES · SANTIAGO 1)
// Usa .ecv-layout (2 columnas) idéntico a Fraseo y Markup + Biblioteca PDF
// ============================================================================
window.ArcingCourseViewer = (function () {
  const STATE_KEY = 'ebi_arcing_course_viewer_v1';
  const DONE_KEY = 'ebi_arcing_course_done_v1';
  const ASSET_BASE = window.ARCING_ASSET_BASE || './curso-arcing';

  const LESSON_PASSAGES = {
    2: { book: 'Santiago', ch: 1, vs: 2, ve: 4 },
    3: { book: 'Santiago', ch: 1, vs: 5, ve: 8 },
    4: { book: 'Santiago', ch: 1, vs: 9, ve: 11 },
    5: { book: 'Santiago', ch: 1, vs: 12, ve: 15 },
    6: { book: 'Santiago', ch: 1, vs: 16, ve: 18 },
    7: { book: 'Santiago', ch: 1, vs: 19, ve: 21 },
    8: { book: 'Santiago', ch: 1, vs: 22, ve: 25 },
    9: { book: 'Santiago', ch: 1, vs: 26, ve: 27 },
    10: { book: 'Santiago', ch: 1, vs: 1, ve: 27 }
  };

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

  function getLessons() {
    const out = [];
    if (!window.ARCING_COURSE_LESSONS) return out;
    for (let i = 1; i <= 11; i++) {
      const raw = window.ARCING_COURSE_LESSONS[i];
      if (!raw) continue;
      const cleanSteps = (raw.steps || []).filter(st => !/encuesta del curso/i.test(st.title || ''));
      out.push(Object.assign({}, raw, { steps: cleanSteps }));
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
          results.push({ lessonId: lesson.id, lessonShort: lesson.shortTitle, stepIndex: idx, num: st.num, title: st.title, snippet });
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

  function renderStepBody(lesson, step) {
    if (!lesson || !step) return '<p>Selecciona una lección para comenzar.</p>';
    const key = `${lesson.id}:${step.id}`;
    const isDone = !!state.completed[key];
    const hasReturn = window.ArcingStudio && typeof window.ArcingStudio.hasReturnContext === 'function' && window.ArcingStudio.hasReturnContext();
    const lp = LESSON_PASSAGES[lesson.id];

    let html = `
      <div class="ecv-step-header">
        <div>
          <div class="ecv-breadcrumb">${esc(lesson.title)} • Sección ${esc(step.num)}</div>
          <h3 class="ecv-step-title">${esc(step.title)}</h3>
        </div>
        <div class="ecv-step-actions">
          ${hasReturn ? `<button type="button" class="ecv-btn primary" onclick="window.returnToArcingStudio()">↩ Volver a mi Taller de Arcing</button>` : ''}
          <button type="button" class="ecv-btn secondary" onclick="window.openArcingStudioInMesa()">🏹 Ir al Taller de Arcing</button>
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
        html += `<div class="ecv-callout ${esc(b.style || 'subtle')}">${b.title ? `<div class="ecv-callout-title">${esc(b.title)}</div>` : ''}<div>${esc(b.text)}</div></div>`;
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
              ${b.url ? `<a class="ecv-btn primary" href="${esc(b.url)}" target="_blank" rel="noopener">🌐 Abrir PDF Oficial ↗</a>` : ''}
              <a class="ecv-btn secondary" href="${localHref}" target="_blank">📂 Local (pdf/)</a>
            </div>
          </div>
        `;
      } else if (b.type === 'image') {
        const imgSrc = `${ASSET_BASE}/img/${encodeURIComponent(b.file)}`;
        const fbId = `arc-img-fb-${lesson.id}-${step.id}-${bIdx}`;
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

    if (lp) {
      html += `
        <div class="ecv-bridge-banner">
          <div>
            <strong>🏹 ¿Practicar ${esc(lp.book)} ${lp.ch}:${lp.vs}–${lp.ve} con arcos curvos en la Mesa de Trabajo?</strong>
            <div style="font-size:0.83rem;opacity:0.9;margin-top:3px;">Cárgalo directamente desde tus 9 Biblias locales (LBLA, RVR1960, NBLA…) en el Taller de Arcing.</div>
          </div>
          <button type="button" class="ecv-btn primary" onclick="ArcingCourseViewer.practiceLessonPassage(${lesson.id})">📚 Cargar ${esc(lp.book)} ${lp.ch}:${lp.vs}–${lp.ve} en Taller →</button>
        </div>
      `;
    }

    html += `
      <div class="ecv-footer-nav">
        <button type="button" class="ecv-btn secondary" onclick="ArcingCourseViewer.navigate(-1)">← Sección anterior</button>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <span style="font-size:0.82rem;opacity:0.8;">Lección ${lesson.id} de 11 • Paso ${state.stepIndex + 1} de ${lesson.steps.length}</span>
          <button type="button" class="ecv-btn ${isDone ? 'secondary' : 'primary'}" onclick="ArcingCourseViewer.toggleDone('${esc(key)}')">
            ${isDone ? '✓ Completado' : '✓ Marcar completado'}
          </button>
        </div>
        <button type="button" class="ecv-btn primary" onclick="ArcingCourseViewer.navigate(1)">Siguiente sección →</button>
      </div>
    `;

    return html;
  }

  function render() {
    const root = document.getElementById('arcingCourseViewerMount');
    if (!root) return;

    const lessons = getLessons();
    if (!lessons.length) {
      root.innerHTML = `<div class="ecv-callout">No se encontraron las lecciones en <code>./curso-arcing/data/</code>.</div>`;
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
    const metaPdfs = (window.ARCING_COURSE_META && window.ARCING_COURSE_META.pdfs) || [];

    root.innerHTML = `
      <div class="ecv-layout">
        <aside class="ecv-sidebar">
          <div style="margin-bottom:10px;padding:8px 10px;border-radius:9px;background:var(--fs-surface-alt);border:1px solid var(--fs-border);">
            <div style="font-size:0.8rem;font-weight:800;color:var(--fs-primary);">🏹 Curso Oficial Arcing (Santiago 1)</div>
            <div style="font-size:0.74rem;color:var(--fs-muted);margin-top:2px;">Progreso: ${doneSteps}/${totalSteps} pasos (${pct}%)</div>
            <div style="height:5px;background:var(--fs-border);border-radius:99px;overflow:hidden;margin-top:5px;">
              <div style="height:100%;width:${pct}%;background:#6366f1;transition:width 0.25s;"></div>
            </div>
          </div>

          <div class="ecv-search-box">
            <input type="text" id="arc-search-input" value="${esc(state.searchQuery)}"
              placeholder="🔎 Buscar en las 11 lecciones (ej: fundamento, inferencia, punto principal…)"
              oninput="ArcingCourseViewer.onSearch(this.value)" />
            ${state.searchQuery ? `<button type="button" class="ecv-clear-search" onclick="ArcingCourseViewer.onSearch('')" title="Limpiar búsqueda">✕</button>` : ''}
          </div>

          ${state.searchQuery.trim().length >= 2 ? `
            <div class="ecv-search-results">
              <div class="ecv-search-title">Resultados (${searchHits.length}):</div>
              ${searchHits.length === 0
                ? `<div style="padding:8px;font-size:0.82rem;opacity:0.75;">Sin coincidencias para «${esc(state.searchQuery)}».</div>`
                : searchHits.map(h => `
                  <button type="button" class="ecv-hit-btn" onclick="ArcingCourseViewer.openStep(${h.lessonId}, ${h.stepIndex}, true)">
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
                    <button type="button" class="ecv-lesson-head" onclick="ArcingCourseViewer.selectLesson(${l.id})">
                      <span>${esc(l.shortTitle)}</span>
                      <small>${lDone}/${l.steps.length}</small>
                    </button>
                    ${isOpen ? `
                      <div class="ecv-step-list">
                        ${l.steps.map((s, idx) => {
                          const sDone = !!state.completed[`${l.id}:${s.id}`];
                          return `
                            <button type="button" class="ecv-step-item ${idx === state.stepIndex ? 'active' : ''}"
                              onclick="ArcingCourseViewer.openStep(${l.id}, ${idx}, false)">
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

          ${metaPdfs.length ? `
            <details style="margin-top:10px;padding:8px 10px;border-radius:9px;background:var(--fs-surface-alt);border:1px solid var(--fs-border);font-size:0.77rem;">
              <summary style="cursor:pointer;font-weight:700;color:var(--fs-primary);">📑 6 Guías PDF del Curso Arcing</summary>
              <div style="display:flex;flex-direction:column;gap:5px;margin-top:7px;">
                ${metaPdfs.map(p => `<a href="${esc(p.url)}" target="_blank" rel="noopener" style="color:var(--fs-primary);text-decoration:none;font-weight:600;">📄 ${esc(p.title)} ↗</a>`).join('')}
              </div>
            </details>
          ` : ''}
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
    const mount = document.getElementById('arcingCourseViewerMount');
    if (mount) mount.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function openStepByNum(lessonId, stepNum) {
    if (typeof window.switchPaso3ArcingView === 'function') {
      window.switchPaso3ArcingView('course');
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
    const inp = document.getElementById('arc-search-input');
    if (inp) { inp.focus(); try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) {} }
  }

  async function practiceLessonPassage(lessonId) {
    const lp = LESSON_PASSAGES[lessonId];
    window.openArcingStudioInMesa();
    if (lp && window.ArcingStudio && typeof window.ArcingStudio.loadFromLocalBible === 'function') {
      await window.ArcingStudio.loadFromLocalBible(lp.book, lp.ch, lp.vs, lp.ve, 'LBLA');
    }
  }

  window.switchPaso3ArcingView = function (view) {
    const isCourse = view === 'course';
    const sumPane = document.getElementById('paso3ArcingSummaryPane');
    const crsPane = document.getElementById('paso3ArcingCoursePane');
    const btnSum = document.getElementById('btnPaso3ArcingSummary');
    const btnCrs = document.getElementById('btnPaso3ArcingCourse');
    if (sumPane) sumPane.style.display = isCourse ? 'none' : 'block';
    if (crsPane) crsPane.style.display = isCourse ? 'block' : 'none';
    if (btnSum) btnSum.classList.toggle('active', !isCourse);
    if (btnCrs) btnCrs.classList.toggle('active', isCourse);
    if (isCourse) render();
  };

  window.openArcingStudioInMesa = function () {
    if (typeof window.selectMainSection === 'function') {
      window.selectMainSection('mesaInteractiva');
    }
    const mesaBtn = Array.from(document.querySelectorAll('.mesaInteractiva-btn')).find(b => (b.getAttribute('onclick') || '').includes('mesa-arcing'));
    if (mesaBtn && typeof window.openSubTab === 'function') {
      window.openSubTab({ currentTarget: mesaBtn }, 'mesa-arcing', 'mesa-tab');
    }
    if (window.ArcingStudio) {
      window.ArcingStudio.clearReturnContext();
      window.ArcingStudio.render();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  window.returnToArcingStudio = function () {
    window.openArcingStudioInMesa();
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
    onSearch,
    practiceLessonPassage
  };
})();
