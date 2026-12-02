// ============================================================================
// VISOR INTEGRADO DEL CURSO OFICIAL PHRASING EQUIP (10 LECCIONES) Y GUÍAS PDF
// Conectado bidireccionalmente con Mesa de Trabajo (9 Biblias + Estudio Guiado + Búsqueda Gramatical)
// ============================================================================
window.EquipCourseViewer = (function () {
  const STATE_KEY = 'ebi_equip_course_viewer_v1';
  const ASSET_BASE = window.EQUIP_ASSET_BASE || './curso-fraseo';

  const PHRASE_TYPE_LABELS = {
    Conjunction: 'Conjunción [C]',
    Participle: 'Participio / Gerundio [PA]',
    Infinitive: 'Infinitivo [INF]',
    Prepositional: 'Preposicional [PR]',
    Appositional: 'Aposicional [AP]',
    Relative: 'Relativa [REL]',
    Substantival: 'Sustantival [SUB]',
    Genitive: 'Genitiva [GEN]',
    Unmarked: 'Sin marca / No marcada [U]'
  };

  let state = {
    lessonId: 1,
    stepIndex: 0,
    searchQuery: ''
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
    } catch (e) {}
  }

  function saveState() {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify({
        lessonId: state.lessonId,
        stepIndex: state.stepIndex
      }));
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
    if (!window.COURSE_LESSONS) return out;
    for (let i = 1; i <= 10; i++) {
      const rawLesson = window.COURSE_LESSONS[i];
      if (!rawLesson) continue;
      // Filtrar encuestas administrativas; conservar toda la enseñanza, ejemplos y modelos del instructor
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

  function renderSolvedReferenceFromQuiz(b) {
    if (!b || !Array.isArray(b.questions) || !b.questions.length) return '';
    let itemsHtml = '';
    if (b.type === 'quiz_fill') {
      itemsHtml = b.questions.map((q, idx) => {
        const ans = (q.answers || []).map(a => PHRASE_TYPE_LABELS[a] || a).join(' / ');
        return `
          <div class="ecv-ref-case">
            <div class="ecv-ref-q"><strong>Ejemplo ${idx + 1}:</strong> ${esc(q.prompt)}</div>
            <div class="ecv-ref-a">✅ <strong>Clasificación:</strong> <span class="ecv-tag">${esc(ans)}</span>${q.hint ? ` — <em>${esc(q.hint)}</em>` : ''}</div>
          </div>
        `;
      }).join('');
    } else if (b.type === 'quiz_mc') {
      itemsHtml = b.questions.map((q, idx) => {
        const correctOpt = Array.isArray(q.options) ? q.options[q.correctIndex] : '';
        return `
          <div class="ecv-ref-case">
            <div class="ecv-ref-q"><strong>Caso ${idx + 1}:</strong> ${esc(q.prompt)}</div>
            ${correctOpt ? `<div class="ecv-ref-a">✅ <strong>Principio clave:</strong> ${esc(correctOpt)}</div>` : ''}
            ${q.explanation ? `<div class="ecv-ref-exp">💡 ${esc(q.explanation)}</div>` : ''}
          </div>
        `;
      }).join('');
    }
    if (!itemsHtml) return '';
    return `
      <div class="ecv-solved-box">
        <div class="ecv-solved-head">📌 Casos Resueltos y Puntos Clave de Verificación (${esc(b.title || 'Síntesis Práctica')})</div>
        ${itemsHtml}
      </div>
    `;
  }

  function renderCourseStepBody(lesson, step) {
    if (!lesson || !step) return '<p>Selecciona una lección para comenzar.</p>';
    const isInstructorStep = /trabajo del instructor/i.test(step.title || '');
    const isAssignmentStep = /^tarea:/i.test(step.title || '');
    const isQuizStep = /cuestionario\s*\(quiz\)/i.test(step.title || '');
    const hasReturn = window.PhrasingStudio && typeof window.PhrasingStudio.hasReturnContext === 'function' && window.PhrasingStudio.hasReturnContext();

    let html = `
      <div class="ecv-step-header">
        <div>
          <div class="ecv-breadcrumb">${esc(lesson.title)} • Sección ${esc(step.num)}</div>
          <h3 class="ecv-step-title">${esc(isQuizStep ? step.title.replace(/cuestionario\s*\(quiz\)/i, 'Síntesis de Casos Clave Resueltos') : step.title)}</h3>
        </div>
        <div class="ecv-step-actions">
          ${hasReturn ? `<button type="button" class="ecv-btn primary" onclick="window.returnToGuidedStudio()">↩ Volver a mi Estudio Guiado DIALS</button>` : ''}
          <button type="button" class="ecv-btn secondary" onclick="window.openGuidedStudioInMesa()">🛠️ Ir al Estudio Guiado</button>
          <button type="button" class="ecv-btn secondary" onclick="window.openGrammarSearchWithQuery('')">🔍 Búsqueda Gramatical</button>
        </div>
      </div>
    `;

    (step.blocks || []).forEach((b, bIdx) => {
      if (b.type === 'paragraph') {
        if (isQuizStep && /responde|selecciona|comprueba/i.test(b.text || '')) return;
        html += `<p class="ecv-p">${esc(b.text)}</p>`;
      } else if (b.type === 'heading') {
        const lvl = Math.min(5, Math.max(3, (b.level || 3) + 1));
        html += `<h${lvl} class="ecv-h">${esc(b.text)}</h${lvl}>`;
      } else if (b.type === 'list') {
        const tag = b.ordered ? 'ol' : 'ul';
        html += `<${tag} class="ecv-list">` + (b.items || []).map(it => `<li>${esc(it)}</li>`).join('') + `</${tag}>`;
      } else if (b.type === 'callout') {
        const isSolution = (isInstructorStep && b.style === 'emphasized') || /soluci[oó]n oficial del instructor/i.test(b.title || '');
        if (isSolution) {
          html += `
            <details class="ecv-callout emphasized ecv-instructor-details" open>
              <summary>👨‍🏫 ${esc(b.title || 'Modelo Resuelto del Instructor')} <span>(clic para plegar/desplegar)</span></summary>
              <pre class="ecv-instructor-pre">${esc(b.text)}</pre>
            </details>
          `;
        } else {
          html += `
            <div class="ecv-callout ${esc(b.style || 'subtle')}">
              ${b.title ? `<div class="ecv-callout-title">${esc(b.title)}</div>` : ''}
              <div>${esc(b.text)}</div>
            </div>
          `;
        }
      } else if (b.type === 'blockquote') {
        html += `<blockquote class="ecv-quote">${esc(b.text)}</blockquote>`;
      } else if (b.type === 'video') {
        html += `
          <div class="ecv-media-card video">
            <div>
              <strong>🎬 ${esc(b.title)}</strong>
              <div class="ecv-media-sub">Video original (${esc(b.platform || 'Vimeo')}) — referencia audiovisual complementaria</div>
            </div>
            <a class="ecv-btn secondary" href="${esc(b.url)}" target="_blank" rel="noopener noreferrer">▶ Ver video ↗</a>
          </div>
        `;
      } else if (b.type === 'pdf') {
        const localHref = `${ASSET_BASE}/pdf/${encodeURIComponent(b.file)}`;
        html += `
          <div class="ecv-media-card pdf">
            <div>
              <strong>📄 ${esc(b.title)}</strong>
              <div class="ecv-media-sub">${esc(b.desc || 'Hoja oficial de referencia en PDF')}</div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <a class="ecv-btn primary" href="${localHref}" target="_blank" rel="noopener noreferrer">📂 Abrir PDF Local</a>
              ${b.url ? `<a class="ecv-btn secondary" href="${esc(b.url)}" target="_blank" rel="noopener noreferrer">🌐 Original</a>` : ''}
            </div>
          </div>
        `;
      } else if (b.type === 'document') {
        html += `
          <div class="ecv-media-card doc">
            <div>
              <strong>🔗 ${esc(b.title)}</strong>
              <div class="ecv-media-sub">${esc(b.description || b.desc || 'Recurso complementario del curso')}</div>
            </div>
            ${b.url ? `<a class="ecv-btn secondary" href="${esc(b.url)}" target="_blank" rel="noopener noreferrer">↗ Abrir recurso</a>` : ''}
          </div>
        `;
      } else if (b.type === 'image') {
        const imgSrc = `${ASSET_BASE}/img/${encodeURIComponent(b.file)}`;
        const fbId = `ecv-img-fb-${lesson.id}-${step.id}-${bIdx}`;
        html += `
          <figure class="ecv-figure">
            <img src="${imgSrc}" alt="${esc(b.caption || b.file)}" loading="lazy"
              onerror="this.style.display='none'; var el=document.getElementById('${fbId}'); if(el) el.style.display='block';" />
            <div id="${fbId}" class="ecv-img-fallback" style="display:none;">
              🖼️ Captura de apoyo: <a href="${esc(b.url || '#')}" target="_blank" rel="noopener noreferrer">Abrir imagen original en línea ↗</a>
            </div>
            ${b.caption ? `<figcaption>${esc(b.caption)}</figcaption>` : ''}
          </figure>
        `;
      } else if (b.type === 'quiz_fill' || b.type === 'quiz_mc') {
        html += renderSolvedReferenceFromQuiz(b);
      } else if (b.type === 'instructor') {
        html += `
          <details class="ecv-callout emphasized ecv-instructor-details" open>
            <summary>👨‍🏫 Modelo Resuelto del Instructor</summary>
            <pre class="ecv-instructor-pre">${esc(b.text)}</pre>
          </details>
        `;
      }
    });

    if (isAssignmentStep || lesson.passage) {
      html += `
        <div class="ecv-bridge-banner">
          <div>
            <strong>📐 ¿Deseas practicar el pasaje modelo de esta lección (${esc(lesson.passage || '')}) en nuestra Mesa de Trabajo?</strong>
            <div style="font-size:0.84rem;opacity:0.9;margin-top:3px;">Puedes cargarlo directamente en <strong>Español desde nuestras 9 Biblias Locales</strong> (LBLA, RVR1960, NBLA, NVI…) o en el texto oficial ESV.</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="ecv-btn primary" onclick="EquipCourseViewer.practiceLessonInSpanish(${lesson.id})">📚 Cargar en Español (9 Biblias)</button>
            <button type="button" class="ecv-btn secondary" onclick="EquipCourseViewer.practiceLessonInEsv(${lesson.id})">🌐 Cargar en ESV Oficial</button>
          </div>
        </div>
      `;
    }

    html += `
      <div class="ecv-footer-nav">
        <button type="button" class="ecv-btn secondary" onclick="EquipCourseViewer.navigate(-1)">← Sección anterior</button>
        <span style="font-size:0.83rem;opacity:0.8;">Lección ${lesson.id} de 10 • Paso ${state.stepIndex + 1} de ${lesson.steps.length}</span>
        <button type="button" class="ecv-btn primary" onclick="EquipCourseViewer.navigate(1)">Siguiente sección →</button>
      </div>
    `;

    return html;
  }

  function renderCourse() {
    const root = document.getElementById('equipCourseRoot');
    if (!root) return;
    const lessons = getLessons();
    if (!lessons.length) {
      root.innerHTML = '<div class="info-box">Cargando módulos del curso oficial de Phrasing…</div>';
      return;
    }

    const activeLesson = getLessonById(state.lessonId) || lessons[0];
    if (state.stepIndex < 0 || state.stepIndex >= activeLesson.steps.length) {
      state.stepIndex = 0;
    }
    const activeStep = activeLesson.steps[state.stepIndex];
    const searchHits = state.searchQuery.trim().length >= 2 ? searchAllSteps(state.searchQuery) : [];

    root.innerHTML = `
      <div class="ecv-layout">
        <aside class="ecv-sidebar">
          <div class="ecv-search-box">
            <input type="text" id="ecvSearchInput" value="${esc(state.searchQuery)}"
              placeholder="🔎 Buscar en las 10 lecciones (ej: genitivo, lista, extraer…)"
              oninput="EquipCourseViewer.onSearch(this.value)" />
            ${state.searchQuery ? `<button type="button" class="ecv-clear-search" onclick="EquipCourseViewer.onSearch('')" title="Limpiar búsqueda">✕</button>` : ''}
          </div>

          ${state.searchQuery.trim().length >= 2 ? `
            <div class="ecv-search-results">
              <div class="ecv-search-title">Resultados (${searchHits.length}):</div>
              ${searchHits.length === 0
                ? `<div style="padding:8px;font-size:0.82rem;opacity:0.75;">Sin coincidencias para «${esc(state.searchQuery)}».</div>`
                : searchHits.map(h => `
                  <button type="button" class="ecv-hit-btn" onclick="EquipCourseViewer.selectStep(${h.lessonId}, ${h.stepIndex})">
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
                const isOpen = l.id === activeLesson.id;
                return `
                  <div class="ecv-lesson-group ${isOpen ? 'open' : ''}">
                    <button type="button" class="ecv-lesson-head" onclick="EquipCourseViewer.selectLesson(${l.id})">
                      <span>${esc(l.shortTitle)}</span>
                      <small>${l.steps.length} secciones</small>
                    </button>
                    ${isOpen ? `
                      <div class="ecv-step-list">
                        ${l.steps.map((st, idx) => `
                          <button type="button" class="ecv-step-item ${idx === state.stepIndex ? 'active' : ''}"
                            onclick="EquipCourseViewer.selectStep(${l.id}, ${idx})">
                            <span class="ecv-step-num">${esc(st.num)}</span>
                            <span>${esc(/cuestionario\s*\(quiz\)/i.test(st.title) ? 'Casos Clave Resueltos' : st.title)}</span>
                          </button>
                        `).join('')}
                      </div>
                    ` : ''}
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </aside>

        <div class="ecv-content" id="ecvStepContent">
          ${renderCourseStepBody(activeLesson, activeStep)}
        </div>
      </div>
    `;
  }

  function renderPdfLibrary() {
    const root = document.getElementById('equipPdfLibraryRoot');
    if (!root || !window.COURSE_META) return;
    const pdfs = window.COURSE_META.pdfs || [];
    root.innerHTML = `
      <div class="ecv-pdf-grid">
        ${pdfs.map(p => {
          const localHref = `${ASSET_BASE}/pdf/${encodeURIComponent(p.file)}`;
          return `
            <div class="ecv-pdf-card">
              <div class="ecv-pdf-icon">📑</div>
              <div class="ecv-pdf-body">
                <h4>${esc(p.title)}</h4>
                <p>${esc(p.desc)}</p>
                <div class="ecv-pdf-links">
                  <a class="ecv-btn primary" href="${localHref}" target="_blank" rel="noopener noreferrer">📂 Abrir PDF Offline</a>
                  <a class="ecv-btn secondary" href="${localHref}" download="${esc(p.file)}">⬇ Descargar</a>
                  ${p.url ? `<a class="ecv-btn secondary" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">🌐 Fuente</a>` : ''}
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  // Enriquecimiento en Paso 2.2 (#equipPhraseCompatibilityMount) y Catálogo Maestro Unificado de 19 Genitivos en Paso 2.3 (#equipGenitivesUnifiedMount)
  function renderDiagnosticsReference() {
    if (!window.PHRASING_KNOWLEDGE) return;
    const K = window.PHRASING_KNOWLEDGE;

    const compatRoot = document.getElementById('equipPhraseCompatibilityMount');
    if (compatRoot) {
      compatRoot.innerHTML = `
        <div class="highlight-box" style="margin-top:24px;">
          <h4>🧭 Matriz Oficial de Compatibilidad: ¿Qué Relaciones Acompañan a Cada Tipo de Frase? (Lecciones 7–9)</h4>
          <p>Cada uno de los <strong>9 tipos de frase</strong> tiene un conjunto natural de relaciones subordinadas habituales (esto filtra automáticamente las opciones recomendadas en nuestra Mesa de Fraseo DIALS):</p>
          <div class="table-container" style="margin-top:10px;">
            <table class="standard-table">
              <thead>
                <tr>
                  <th>Tipo de Frase</th>
                  <th>¿Cómo Identificarla?</th>
                  <th>Relaciones Habituales Compatibles</th>
                  <th>Lección EQUIP</th>
                </tr>
              </thead>
              <tbody>
                ${K.PHRASE_TYPES.map(pt => {
                  const relLabels = (pt.allowedRels || []).map(rid => {
                    const r = K.getRelationship(rid);
                    return r ? r.es : rid;
                  });
                  let compatHtml = '';
                  if (pt.id === 'Genitive') compatHtml = '<strong style="color:#2563eb;">🟦 Se etiqueta con las 19 Relaciones de Genitivo (Pase 4B)</strong>';
                  else if (pt.id === 'Relative') compatHtml = '<strong style="color:#16a34a;">🟩 Modifica directamente al sustantivo antecedente (sin etiqueta)</strong>';
                  else compatHtml = relLabels.join(' · ');
                  return `
                    <tr>
                      <td><strong style="color:${esc(pt.color)};">${esc(pt.es)}</strong><br><small>${esc(pt.en)}</small></td>
                      <td>${esc(pt.shortDesc)}<br><small style="opacity:0.8;"><em>Ej: ${esc(pt.cueWords)}</em></small></td>
                      <td style="font-size:0.88em;">${compatHtml}</td>
                      <td><button type="button" class="ecv-btn secondary" style="padding:4px 8px;font-size:0.78rem;" onclick="window.openCourseStepFromStudio(${pt.lessonLink.lessonId}, '${esc(pt.lessonLink.stepNum)}')">📖 ${esc(pt.lessonLink.label)}</button></td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    const genRoot = document.getElementById('equipGenitivesUnifiedMount');
    if (genRoot) {
      genRoot.innerHTML = `
        <div class="info-box" style="margin-top:28px;">
          <h3 id="def-19-genitivos" style="margin-top:0;">🟦 Catálogo Maestro Unificado: Las 19 Relaciones de Genitivo y Pruebas Diagnósticas (Lección 5.2)</h3>
          <p>Se activa sobre una <strong>flecha azul (<code>[GEN]</code>)</strong> conectada a su sustantivo cabeza (<em>head noun</em>). Sustituye el sustantivo cabeza <strong>A</strong> y el genitivo <strong>B</strong> en la prueba diagnóstica para confirmar con certeza la categoría exacta:</p>
          <div class="ecv-diag-grid">
            ${K.GENITIVES_19.map(g => `
              <div class="ecv-diag-card">
                <div class="ecv-diag-head">${esc(g.es)} <small>(${esc(g.en)})</small></div>
                <div class="ecv-diag-sum">${esc(g.summary)}</div>
                <div class="ecv-diag-test">🧪 <strong>Prueba:</strong> ${esc(g.diagnosticTest)}</div>
                <div class="ecv-diag-ex">📖 <em>${esc(g.example)}</em></div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }
  }

  function switchPaso2DialsView(mode) {
    const sumPane = document.getElementById('paso2DialsSummaryPane');
    const crsPane = document.getElementById('paso2DialsCoursePane');
    const btnSum = document.getElementById('btnPaso2SummaryView');
    const btnCrs = document.getElementById('btnPaso2CourseView');
    const showCourse = mode === 'course';
    if (sumPane) sumPane.style.display = showCourse ? 'none' : 'block';
    if (crsPane) crsPane.style.display = showCourse ? 'block' : 'none';
    if (btnSum) btnSum.classList.toggle('active', !showCourse);
    if (btnCrs) btnCrs.classList.toggle('active', showCourse);
    if (showCourse) renderCourse();
  }
  window.switchPaso2DialsView = switchPaso2DialsView;

  function selectLesson(lessonId) {
    state.lessonId = Number(lessonId);
    state.stepIndex = 0;
    saveState();
    renderCourse();
  }

  function selectStep(lessonId, stepIndex) {
    state.lessonId = Number(lessonId);
    state.stepIndex = Number(stepIndex) || 0;
    state.searchQuery = '';
    saveState();
    renderCourse();
    const content = document.getElementById('ecvStepContent');
    if (content) content.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function navigate(delta) {
    const lessons = getLessons();
    const lIdx = lessons.findIndex(l => l.id === state.lessonId);
    if (lIdx < 0) return;
    const curL = lessons[lIdx];
    const nextIdx = state.stepIndex + delta;
    if (nextIdx >= 0 && nextIdx < curL.steps.length) {
      state.stepIndex = nextIdx;
    } else if (delta > 0 && lIdx + 1 < lessons.length) {
      state.lessonId = lessons[lIdx + 1].id;
      state.stepIndex = 0;
    } else if (delta < 0 && lIdx - 1 >= 0) {
      state.lessonId = lessons[lIdx - 1].id;
      state.stepIndex = lessons[lIdx - 1].steps.length - 1;
    }
    saveState();
    renderCourse();
    const content = document.getElementById('ecvStepContent');
    if (content) content.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function onSearch(val) {
    state.searchQuery = val || '';
    renderCourse();
    const inp = document.getElementById('ecvSearchInput');
    if (inp) {
      inp.focus();
      const len = inp.value.length;
      try { inp.setSelectionRange(len, len); } catch (e) {}
    }
  }

  // Mapeo de las 10 lecciones sobre 2 Tesalonicenses para cargar en Español desde nuestras 9 Biblias Locales
  const LESSON_PASSAGES_2TS = {
    1: { ch: 1, v1: 1, v2: 4 },
    2: { ch: 1, v1: 5, v2: 8 },
    3: { ch: 1, v1: 9, v2: 12 },
    4: { ch: 2, v1: 1, v2: 4 },
    5: { ch: 2, v1: 5, v2: 8 },
    6: { ch: 2, v1: 9, v2: 12 },
    7: { ch: 2, v1: 13, v2: 17 },
    8: { ch: 3, v1: 1, v2: 5 },
    9: { ch: 3, v1: 6, v2: 13 },
    10: { ch: 3, v1: 14, v2: 18 }
  };

  async function practiceLessonInSpanish(lessonId) {
    const coords = LESSON_PASSAGES_2TS[lessonId] || LESSON_PASSAGES_2TS[1];
    window.openGuidedStudioInMesa();
    if (window.PhrasingStudio && typeof window.PhrasingStudio.loadFromLocalBible === 'function') {
      const verSel = document.getElementById('phrasingBibleVersion');
      const verKey = verSel ? verSel.value : 'LBLA';
      await window.PhrasingStudio.loadFromLocalBible('2 Tesalonicenses', coords.ch, coords.v1, coords.v2, verKey, lessonId);
    }
  }

  function practiceLessonInEsv(lessonId) {
    window.openGuidedStudioInMesa();
    if (window.PhrasingStudio && typeof window.PhrasingStudio.loadCourseAssignment === 'function') {
      window.PhrasingStudio.loadCourseAssignment(lessonId);
    }
  }

  // Puentes Globales de Navegación Cruzada
  window.openCourseStepFromStudio = function (lessonId, stepIdxOrNum) {
    const l = getLessonById(lessonId);
    if (!l) return;
    let idx = 0;
    if (typeof stepIdxOrNum === 'string') {
      const found = l.steps.findIndex(s => s.num === stepIdxOrNum);
      idx = found >= 0 ? found : 0;
    } else {
      idx = Number(stepIdxOrNum) || 0;
    }
    state.lessonId = l.id;
    state.stepIndex = idx;
    state.searchQuery = '';
    saveState();

    if (typeof window.selectMainSection === 'function') {
      window.selectMainSection('paso2');
    }
    const tabBtn = Array.from(document.querySelectorAll('.paso2-btn')).find(b => (b.getAttribute('onclick') || '').includes('paso2-dials'));
    if (tabBtn && typeof window.openSubTab === 'function') {
      window.openSubTab({ currentTarget: tabBtn }, 'paso2-dials', 'paso2');
    }
    switchPaso2DialsView('course');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  window.openGuidedStudioInMesa = function () {
    if (typeof window.selectMainSection === 'function') {
      window.selectMainSection('mesaInteractiva');
    }
    const mesaBtn = Array.from(document.querySelectorAll('.mesaInteractiva-btn')).find(b => (b.getAttribute('onclick') || '').includes('mesa-herramientas'));
    if (mesaBtn && typeof window.openSubTab === 'function') {
      window.openSubTab({ currentTarget: mesaBtn }, 'mesa-herramientas', 'mesaInteractiva');
    }
    if (window.PhrasingStudio) {
      window.PhrasingStudio.clearReturnContext();
      window.PhrasingStudio.render();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  window.returnToGuidedStudio = function () {
    window.openGuidedStudioInMesa();
  };

  window.openGrammarSearchWithQuery = function (queryStr) {
    if (typeof window.selectMainSection === 'function') {
      window.selectMainSection('herramientaGramatical');
    }
    const inp = document.getElementById('searchInput');
    if (inp) {
      inp.value = queryStr || '';
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      if (!queryStr) inp.focus();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  function init() {
    loadState();
    renderCourse();
    renderPdfLibrary();
    renderDiagnosticsReference();
  }

  document.addEventListener('DOMContentLoaded', init);

  return {
    init,
    renderCourse,
    renderPdfLibrary,
    renderDiagnosticsReference,
    selectLesson,
    selectStep,
    navigate,
    onSearch,
    practiceLessonInSpanish,
    practiceLessonInEsv
  };
})();
