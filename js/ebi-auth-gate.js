// ============================================================================
// CONTROL DE ACCESO DE DOBLE CLAVE (ENTRADA OPCIONAL + ADMINISTRADOR INDEPENDIENTE)
// Modo Híbrido Automático:
//   - En VPS / Coolify (https://ebi.fundamentados.org) o `node server.js`:
//     * Clave de Entrada (opcional): /api/auth/login (cookie HttpOnly hasta 30 días).
//     * Clave de Administrador (independiente): /api/auth/admin/login
//       (cookie HttpOnly solo de sesión — expira al cerrar el navegador).
//     * Protege en servidor: GitHub (cargar, guardar, borrar y config) y cambio de contraseñas.
//     * Protege en interfaz: IA/API Keys, Colores Analíticos, Configuración GitHub y Seguridad.
//     * Siempre LIBRE para todos: Tema Claro/Oscuro, Interfaz/Fuente, Auto-guardado local,
//       Mesa de Trabajo completa y Guardar/Cargar en PC (.json).
//   - En PC local (file:// sin servidor):
//     Hash local en localStorage; sesión Admin solo en sessionStorage.
// ============================================================================
window.EBIAuthGate = (function () {
  const LOCAL_AUTH_KEY = 'ebi_local_access_auth_v1';
  const LOCAL_SESSION_KEY = 'ebi_local_access_session_v1';
  const LOCAL_ADMIN_AUTH_KEY = 'ebi_local_admin_auth_v1';
  const LOCAL_ADMIN_SESSION_KEY = 'ebi_local_admin_session_v1';

  let state = {
    mode: 'local', // 'server' | 'local'
    enabled: false,
    authenticated: true,
    adminEnabled: false,
    adminAuthenticated: true,
    checked: false
  };

  let pendingAdminSuccessCb = null;

  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function showToast(msg) {
    if (window.EBIWorkspaceBridge && typeof window.EBIWorkspaceBridge.showToast === 'function') {
      window.EBIWorkspaceBridge.showToast(msg);
    }
  }

  // Hash SHA-256 con fallback seguro si el navegador restringe crypto.subtle en file://
  async function hashLocal(password, salt) {
    const input = `${salt}:${String(password)}`;
    try {
      if (window.crypto && window.crypto.subtle) {
        const data = new TextEncoder().encode(input);
        const buf = await window.crypto.subtle.digest('SHA-256', data);
        return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
      }
    } catch (e) {}
    let h1 = 0xdeadbeef ^ input.length, h2 = 0x41c6ce57 ^ input.length;
    for (let r = 0; r < 64; r++) {
      for (let i = 0; i < input.length; i++) {
        const ch = input.charCodeAt(i);
        h1 = Math.imul(h1 ^ ch, 2654435761);
        h2 = Math.imul(h2 ^ ch, 1597334677);
      }
      h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
      h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    }
    return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
  }

  function loadLocalConfig() {
    try {
      const raw = localStorage.getItem(LOCAL_AUTH_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return { enabled: false, salt: '', hash: '', epoch: 1 };
  }

  function saveLocalConfig(cfg) {
    try { localStorage.setItem(LOCAL_AUTH_KEY, JSON.stringify(cfg)); } catch (e) {}
  }

  function loadLocalAdminConfig() {
    try {
      const raw = localStorage.getItem(LOCAL_ADMIN_AUTH_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return { enabled: false, salt: '', hash: '', epoch: 1 };
  }

  function saveLocalAdminConfig(cfg) {
    try { localStorage.setItem(LOCAL_ADMIN_AUTH_KEY, JSON.stringify(cfg)); } catch (e) {}
  }

  function isLocalSessionValid(cfg) {
    if (!cfg.enabled) return true;
    try {
      const s1 = sessionStorage.getItem(LOCAL_SESSION_KEY);
      const s2 = localStorage.getItem(LOCAL_SESSION_KEY);
      const tok = s1 || s2;
      if (!tok) return false;
      const p = JSON.parse(tok);
      return Number(p.epoch) === Number(cfg.epoch) && (!p.exp || Date.now() < p.exp);
    } catch (e) { return false; }
  }

  function setLocalSession(cfg, remember) {
    const obj = JSON.stringify({ epoch: cfg.epoch, exp: remember ? Date.now() + 86400 * 30 * 1000 : 0 });
    try {
      sessionStorage.setItem(LOCAL_SESSION_KEY, obj);
      if (remember) localStorage.setItem(LOCAL_SESSION_KEY, obj);
      else localStorage.removeItem(LOCAL_SESSION_KEY);
    } catch (e) {}
  }

  function clearLocalSession() {
    try {
      sessionStorage.removeItem(LOCAL_SESSION_KEY);
      localStorage.removeItem(LOCAL_SESSION_KEY);
      sessionStorage.removeItem(LOCAL_ADMIN_SESSION_KEY);
    } catch (e) {}
  }

  function isLocalAdminSessionValid(acfg) {
    if (!acfg.enabled) return true;
    try {
      const tok = sessionStorage.getItem(LOCAL_ADMIN_SESSION_KEY);
      if (!tok) return false;
      const p = JSON.parse(tok);
      return Number(p.epoch) === Number(acfg.epoch);
    } catch (e) { return false; }
  }

  function setLocalAdminSession(acfg) {
    try {
      sessionStorage.setItem(LOCAL_ADMIN_SESSION_KEY, JSON.stringify({ epoch: acfg.epoch }));
    } catch (e) {}
  }

  function clearLocalAdminSession() {
    try { sessionStorage.removeItem(LOCAL_ADMIN_SESSION_KEY); } catch (e) {}
  }

  function isAdminUnlocked() {
    return !state.adminEnabled || state.adminAuthenticated;
  }

  function isAdminProtected() {
    return Boolean(state.adminEnabled);
  }

  // ==========================================================================
  // DETECCIÓN INICIAL Y SINCRONIZACIÓN DE BLOQUEOS (ACCESO + ADMIN)
  // ==========================================================================
  async function checkStatus() {
    let serverDetected = false;
    if (typeof location !== 'undefined' && /^https?:$/i.test(location.protocol)) {
      try {
        const resp = await fetch('/api/auth/status', { cache: 'no-store' });
        if (resp.ok) {
          const data = await resp.json();
          if (data && data.ok && data.mode === 'server') {
            serverDetected = true;
            state.mode = 'server';
            state.enabled = Boolean(data.enabled);
            state.authenticated = Boolean(data.authenticated);
            state.adminEnabled = Boolean(data.adminEnabled);
            state.adminAuthenticated = Boolean(data.adminAuthenticated);
          }
        }
      } catch (e) {}
    }

    if (!serverDetected) {
      const lcfg = loadLocalConfig();
      const acfg = loadLocalAdminConfig();
      state.mode = 'local';
      state.enabled = Boolean(lcfg.enabled);
      state.authenticated = isLocalSessionValid(lcfg);
      state.adminEnabled = Boolean(acfg.enabled);
      state.adminAuthenticated = state.authenticated && isLocalAdminSessionValid(acfg);
    }

    state.checked = true;
    syncAllUI();
    return state;
  }

  function syncAllUI() {
    syncLockScreen();
    syncTopbarLockButton();
    syncAdminLocks();
    renderConfigPanel();
    if (window.EBIStudiesStore) {
      if (typeof window.EBIStudiesStore.updateTopbarStatusBadge === 'function') {
        window.EBIStudiesStore.updateTopbarStatusBadge();
      }
      if (typeof window.EBIStudiesStore.renderConfigPanel === 'function') {
        window.EBIStudiesStore.renderConfigPanel();
      }
    }
  }

  function ensureOverlayEl() {
    let el = document.getElementById('ebiAuthGateOverlay');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ebiAuthGateOverlay';
      document.body.appendChild(el);
    }
    return el;
  }

  function ensureAdminModalEl() {
    let el = document.getElementById('ebiAdminUnlockOverlay');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ebiAdminUnlockOverlay';
      document.body.appendChild(el);
    }
    return el;
  }

  function syncTopbarLockButton() {
    const btn = document.getElementById('btnLockAppSession');
    if (btn) {
      btn.style.display = (state.enabled && state.authenticated) ? 'inline-flex' : 'none';
    }
    const admBtn = document.getElementById('btnAdminSessionToggle');
    if (admBtn) {
      if (!state.adminEnabled || !state.authenticated) {
        admBtn.style.display = 'none';
      } else if (state.adminAuthenticated) {
        admBtn.style.display = 'inline-flex';
        admBtn.className = 'topbar-action-btn ebi-admin-pill-active';
        admBtn.innerHTML = '🔓 <span>Bloquear Admin</span>';
        admBtn.title = 'Modo Administrador desbloqueado (solo esta sesión). Clic para bloquear ahora.';
      } else {
        admBtn.style.display = 'inline-flex';
        admBtn.className = 'topbar-action-btn ebi-admin-pill-locked';
        admBtn.innerHTML = '🛡️ <span>Admin</span>';
        admBtn.title = 'Desbloquear Modo Administrador (IA, GitHub, Colores y Contraseñas)';
      }
    }
  }

  function handleTopbarAdminClick() {
    if (!state.adminEnabled) return;
    if (state.adminAuthenticated) {
      adminLogout();
    } else {
      openAdminUnlockModal();
    }
  }

  // Bloqueo selectivo de pestañas críticas en ⚙️ Configuración (dejando Interfaz/Vista y Auto-guardado local 100% libres)
  function syncAdminLocks() {
    const locked = state.adminEnabled && !state.adminAuthenticated;
    document.body.classList.toggle('ebi-admin-is-locked', locked);
    document.body.classList.toggle('ebi-admin-is-unlocked', state.adminEnabled && state.adminAuthenticated);

    // 1. Ocultar / mostrar controles de GitHub en la Mesa de Trabajo
    const ghGroup = document.getElementById('mesaGithubActionGroup');
    const ghBadge = document.getElementById('ebiStudiesModeBadge');
    if (ghGroup) ghGroup.style.display = locked ? 'none' : '';
    if (ghBadge) ghBadge.style.display = locked ? 'none' : '';

    // 2. Banner de estado Admin en el encabezado de ⚙️ Configuración
    const banner = document.getElementById('ebiConfigAdminBanner');
    if (banner) {
      if (!state.adminEnabled) {
        banner.style.display = 'none';
        banner.innerHTML = '';
      } else if (locked) {
        banner.style.display = 'flex';
        banner.className = 'ebi-config-admin-banner locked';
        banner.innerHTML = `
          <div>
            <strong>🛡️ Modo Usuario Activo:</strong> Puedes ajustar libremente <em>Interfaz y Vista</em> (Claro/Oscuro, texto, fuente) y el <em>Auto-guardado local</em>. Las opciones avanzadas (IA/API Keys, GitHub, Colores y Contraseñas) requieren Clave de Administrador.
          </div>
          <button type="button" class="st-btn primary st-sm" onclick="EBIAuthGate.openAdminUnlockModal()">🔓 Desbloquear Admin</button>
        `;
      } else {
        banner.style.display = 'flex';
        banner.className = 'ebi-config-admin-banner unlocked';
        banner.innerHTML = `
          <div>
            <strong>🔓 Sesión de Administrador Activa:</strong> Tienes acceso total a IA/API Keys, GitHub, Colores y Contraseñas (expira al cerrar esta ventana).
          </div>
          <button type="button" class="st-btn secondary st-sm" onclick="EBIAuthGate.adminLogout()">🔒 Bloquear Admin ahora</button>
        `;
      }
    }

    // 3. Candado visual sobre paneles protegidos: #config-ai y #config-colors
    const protectedPanes = [
      {
        id: 'config-ai',
        icon: '🤖',
        title: 'Configuración de IA y API Keys Protegida',
        desc: 'Las API Keys de Gemini, modelos y parámetros exegéticos están protegidos por la Clave de Administrador. Los usuarios pueden trabajar libremente en Modo Offline o copiar el Prompt Maestro.'
      },
      {
        id: 'config-colors',
        icon: '🎨',
        title: 'Estándar de 9 Colores Analíticos Protegido',
        desc: 'La personalización de la paleta oficial de 9 colores EBI está reservada al Administrador para mantener la uniformidad del método.'
      }
    ];

    protectedPanes.forEach(p => {
      const pane = document.getElementById(p.id);
      if (!pane) return;
      const grid = pane.querySelector('.config-cards-grid');
      let gateBox = pane.querySelector('.ebi-admin-gate-box');

      if (locked) {
        if (grid) grid.style.display = 'none';
        if (!gateBox) {
          gateBox = document.createElement('div');
          gateBox.className = 'ebi-admin-gate-box';
          pane.appendChild(gateBox);
        }
        gateBox.innerHTML = `
          <div class="ebi-admin-gate-icon">${p.icon}</div>
          <h3>${p.title}</h3>
          <p>${p.desc}</p>
          <button type="button" class="st-btn primary" onclick="EBIAuthGate.openAdminUnlockModal()">🔓 Desbloquear como Administrador</button>
        `;
      } else {
        if (grid) grid.style.display = '';
        if (gateBox) gateBox.remove();
      }
    });

    // 4. Indicador de candado en botones de sub-pestañas protegidas
    const lockableTabs = ['config-ai', 'config-colors', 'config-security'];
    lockableTabs.forEach(tabId => {
      const btn = document.querySelector(`.configGeneral-btn[onclick*="'${tabId}'"]`);
      if (btn) btn.classList.toggle('ebi-tab-locked', locked);
    });
  }

  function syncLockScreen() {
    const overlay = ensureOverlayEl();
    if (state.enabled && !state.authenticated) {
      document.body.classList.add('ebi-auth-locked');
      overlay.className = 'ebi-auth-overlay visible';
      overlay.innerHTML = `
        <div class="ebi-auth-card" role="dialog" aria-modal="true" aria-label="Acceso privado con contraseña">
          <div class="ebi-auth-logo">📖</div>
          <h2 class="ebi-auth-title">Guía de Exégesis Bíblica</h2>
          <p class="ebi-auth-sub">Herramienta privada de estudio bíblico inductivo.<br>Ingresa la contraseña de acceso para continuar.</p>
          <form id="ebiAuthLoginForm" onsubmit="EBIAuthGate.submitLogin(event)">
            <div class="ebi-auth-input-wrap">
              <input type="password" id="ebiAuthPassInput" class="ebi-auth-input" placeholder="Contraseña de acceso…" autocomplete="current-password" required autofocus />
              <button type="button" class="ebi-auth-eye" onclick="EBIAuthGate.togglePassVisibility('ebiAuthPassInput', this)" title="Mostrar u ocultar contraseña">👁️</button>
            </div>
            <label class="ebi-auth-remember">
              <input type="checkbox" id="ebiAuthRememberChk" checked />
              <span>Recordar sesión en este equipo (30 días)</span>
            </label>
            <div id="ebiAuthErrorBox" class="ebi-auth-error" style="display:none;"></div>
            <button type="submit" id="ebiAuthSubmitBtn" class="ebi-auth-submit">🔓 Ingresar a la Herramienta</button>
          </form>
          <div class="ebi-auth-foot">
            ${state.mode === 'server' ? '☁️ Protección activa en servidor (<code>ebi.fundamentados.org</code>)' : '💻 Protección local activa en este navegador'}
          </div>
        </div>
      `;
      setTimeout(() => {
        const inp = document.getElementById('ebiAuthPassInput');
        if (inp) inp.focus();
      }, 40);
    } else {
      document.body.classList.remove('ebi-auth-locked');
      overlay.className = 'ebi-auth-overlay';
      overlay.innerHTML = '';
    }
  }

  function togglePassVisibility(inputId, btn) {
    const inp = document.getElementById(inputId);
    if (!inp) return;
    const isPass = inp.type === 'password';
    inp.type = isPass ? 'text' : 'password';
    if (btn) btn.textContent = isPass ? '🙈' : '👁️';
  }

  // ==========================================================================
  // MODAL DE DESBLOQUEO DE ADMINISTRADOR (CLAVE INDEPENDIENTE)
  // ==========================================================================
  function openAdminUnlockModal(onSuccessCb) {
    if (!state.adminEnabled || state.adminAuthenticated) {
      if (typeof onSuccessCb === 'function') onSuccessCb();
      return;
    }
    pendingAdminSuccessCb = typeof onSuccessCb === 'function' ? onSuccessCb : null;
    const overlay = ensureAdminModalEl();
    overlay.className = 'ebi-auth-overlay visible';
    overlay.style.zIndex = '10090';
    overlay.innerHTML = `
      <div class="ebi-auth-card" role="dialog" aria-modal="true" aria-label="Desbloquear Modo Administrador" onclick="event.stopPropagation()">
        <div class="ebi-auth-logo">🛡️</div>
        <h2 class="ebi-auth-title">Modo Administrador</h2>
        <p class="ebi-auth-sub">Ingresa tu <strong>Clave de Administrador</strong> para desbloquear GitHub, API Keys de IA, Colores Analíticos y Contraseñas.<br><span style="font-size:0.78rem;opacity:0.8;">La sesión dura solo mientras esta ventana permanezca abierta.</span></p>
        <form id="ebiAdminLoginForm" onsubmit="EBIAuthGate.submitAdminLogin(event)">
          <div class="ebi-auth-input-wrap">
            <input type="password" id="ebiAdminPassInput" class="ebi-auth-input" placeholder="Clave de Administrador…" autocomplete="off" required autofocus />
            <button type="button" class="ebi-auth-eye" onclick="EBIAuthGate.togglePassVisibility('ebiAdminPassInput', this)" title="Mostrar u ocultar clave">👁️</button>
          </div>
          <div id="ebiAdminErrorBox" class="ebi-auth-error" style="display:none;"></div>
          <div style="display:flex;gap:8px;margin-top:12px;">
            <button type="button" class="st-btn secondary" style="flex:0 0 auto;padding:10px 14px;" onclick="EBIAuthGate.closeAdminUnlockModal()">Cancelar</button>
            <button type="submit" id="ebiAdminSubmitBtn" class="ebi-auth-submit" style="flex:1;margin-top:0;">🔓 Desbloquear Admin</button>
          </div>
        </form>
      </div>
    `;
    overlay.onclick = (e) => { if (e.target === overlay) closeAdminUnlockModal(); };
    setTimeout(() => {
      const inp = document.getElementById('ebiAdminPassInput');
      if (inp) inp.focus();
    }, 40);
  }

  function closeAdminUnlockModal() {
    pendingAdminSuccessCb = null;
    const overlay = document.getElementById('ebiAdminUnlockOverlay');
    if (overlay) {
      overlay.className = 'ebi-auth-overlay';
      overlay.innerHTML = '';
    }
  }

  async function submitAdminLogin(evt) {
    if (evt) evt.preventDefault();
    const inp = document.getElementById('ebiAdminPassInput');
    const errBox = document.getElementById('ebiAdminErrorBox');
    const btn = document.getElementById('ebiAdminSubmitBtn');
    const password = (inp && inp.value) || '';
    if (!password) return;

    if (errBox) { errBox.style.display = 'none'; errBox.textContent = ''; }
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Verificando…'; }

    try {
      if (state.mode === 'server') {
        const resp = await fetch('/api/auth/admin/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password })
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) throw new Error(data.error || 'Clave de Administrador incorrecta.');
        state.adminAuthenticated = true;
      } else {
        const acfg = loadLocalAdminConfig();
        const h = await hashLocal(password, acfg.salt);
        if (h !== acfg.hash) throw new Error('Clave de Administrador incorrecta.');
        setLocalAdminSession(acfg);
        state.adminAuthenticated = true;
      }

      const cb = pendingAdminSuccessCb;
      closeAdminUnlockModal();
      syncAllUI();
      if (window.EBIStudiesStore && typeof window.EBIStudiesStore.detectBackend === 'function') {
        await window.EBIStudiesStore.detectBackend(true);
      }
      showToast('🔓 Modo Administrador desbloqueado (solo para esta sesión)');
      if (typeof cb === 'function') cb();
    } catch (e) {
      if (errBox) {
        errBox.textContent = '⚠️ ' + e.message;
        errBox.style.display = 'block';
      }
      if (inp) { inp.focus(); inp.select(); }
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '🔓 Desbloquear Admin'; }
    }
  }

  async function adminLogout() {
    if (!state.adminEnabled) return;
    if (state.mode === 'server') {
      try { await fetch('/api/auth/admin/logout', { method: 'POST' }); } catch (e) {}
    } else {
      clearLocalAdminSession();
    }
    state.adminAuthenticated = false;
    if (window.EBIStudiesStore && typeof window.EBIStudiesStore.closeModal === 'function') {
      window.EBIStudiesStore.closeModal();
    }
    syncAllUI();
    if (window.EBIStudiesStore && typeof window.EBIStudiesStore.detectBackend === 'function') {
      window.EBIStudiesStore.detectBackend(true);
    }
    showToast('🔒 Modo Administrador bloqueado');
  }

  // ==========================================================================
  // LOGIN / LOGOUT DE ENTRADA (ACCESO GENERAL)
  // ==========================================================================
  async function submitLogin(evt) {
    if (evt) evt.preventDefault();
    const inp = document.getElementById('ebiAuthPassInput');
    const rem = document.getElementById('ebiAuthRememberChk');
    const errBox = document.getElementById('ebiAuthErrorBox');
    const btn = document.getElementById('ebiAuthSubmitBtn');
    const password = (inp && inp.value) || '';
    const remember = !rem || rem.checked;

    if (!password) return;
    if (errBox) { errBox.style.display = 'none'; errBox.textContent = ''; }
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Verificando…'; }

    try {
      if (state.mode === 'server') {
        const resp = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password, remember })
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) {
          throw new Error(data.error || 'Contraseña incorrecta.');
        }
        state.authenticated = true;
        if (typeof data.adminEnabled === 'boolean') state.adminEnabled = data.adminEnabled;
        if (typeof data.adminAuthenticated === 'boolean') state.adminAuthenticated = data.adminAuthenticated;
      } else {
        const lcfg = loadLocalConfig();
        const h = await hashLocal(password, lcfg.salt);
        if (h !== lcfg.hash) throw new Error('Contraseña incorrecta.');
        setLocalSession(lcfg, remember);
        state.authenticated = true;
        const acfg = loadLocalAdminConfig();
        state.adminEnabled = Boolean(acfg.enabled);
        state.adminAuthenticated = isLocalAdminSessionValid(acfg);
      }

      syncAllUI();
      if (window.EBIStudiesStore && typeof window.EBIStudiesStore.detectBackend === 'function') {
        window.EBIStudiesStore.detectBackend(true);
      }
    } catch (e) {
      if (errBox) {
        errBox.textContent = '⚠️ ' + e.message;
        errBox.style.display = 'block';
      }
      if (inp) { inp.focus(); inp.select(); }
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '🔓 Ingresar a la Herramienta'; }
    }
  }

  async function logout() {
    if (!state.enabled) return;
    if (state.mode === 'server') {
      try { await fetch('/api/auth/logout', { method: 'POST' }); } catch (e) {}
    } else {
      clearLocalSession();
    }
    state.authenticated = false;
    state.adminAuthenticated = !state.adminEnabled;
    if (window.EBIStudiesStore && typeof window.EBIStudiesStore.closeModal === 'function') {
      window.EBIStudiesStore.closeModal();
    }
    syncAllUI();
  }

  // ==========================================================================
  // GUARDAR / DESACTIVAR CLAVE DE ADMINISTRADOR
  // ==========================================================================
  async function handleSaveAdminPassword(evt) {
    if (evt) evt.preventDefault();
    const curInp = document.getElementById('cfgAdminCurPass');
    const newInp = document.getElementById('cfgAdminNewPass');
    const cnfInp = document.getElementById('cfgAdminConfirmPass');
    const msgBox = document.getElementById('cfgAdminFeedback');

    const showMsg = (ok, txt) => {
      if (!msgBox) return;
      msgBox.style.display = 'block';
      msgBox.style.color = ok ? '#15803d' : '#dc2626';
      msgBox.style.background = ok ? 'rgba(22,163,74,0.12)' : 'rgba(220,38,38,0.12)';
      msgBox.textContent = txt;
    };

    const currentPassword = (curInp && curInp.value) || '';
    const newPassword = (newInp && newInp.value || '').trim();
    const confirmPassword = (cnfInp && cnfInp.value || '').trim();

    if (newPassword.length < 4) {
      showMsg(false, '⚠️ La clave de Administrador debe tener al menos 4 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      showMsg(false, '⚠️ La nueva clave de Administrador y su confirmación no coinciden.');
      return;
    }

    try {
      if (state.mode === 'server') {
        const resp = await fetch('/api/auth/admin/change-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ currentPassword, newPassword })
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) throw new Error(data.error || 'No se pudo actualizar la clave de Administrador.');
        state.adminEnabled = true;
        state.adminAuthenticated = true;
      } else {
        const acfg = loadLocalAdminConfig();
        if (acfg.enabled) {
          const curH = await hashLocal(currentPassword, acfg.salt);
          if (curH !== acfg.hash) throw new Error('La clave de Administrador actual no es correcta.');
        }
        const salt = Math.random().toString(36).slice(2) + Date.now().toString(36);
        const hash = await hashLocal(newPassword, salt);
        const nextCfg = { enabled: true, salt, hash, epoch: (Number(acfg.epoch) || 1) + 1 };
        saveLocalAdminConfig(nextCfg);
        setLocalAdminSession(nextCfg);
        state.adminEnabled = true;
        state.adminAuthenticated = true;
      }

      syncAllUI();
      if (window.EBIStudiesStore && typeof window.EBIStudiesStore.detectBackend === 'function') {
        window.EBIStudiesStore.detectBackend(true);
      }
      const postMsg = document.getElementById('cfgAdminFeedback');
      if (postMsg) {
        postMsg.style.display = 'block';
        postMsg.style.color = '#15803d';
        postMsg.style.background = 'rgba(22,163,74,0.12)';
        postMsg.textContent = state.mode === 'server'
          ? '✅ Clave de Administrador guardada en el servidor (/app/estudios/.auth.json). GitHub, API Keys, Colores y Contraseñas ahora solo responden con tu sesión Admin.'
          : '✅ Clave de Administrador activada en este navegador. Pulsa «🔒 Bloquear Admin ahora» para probar la vista de usuario.';
      }
    } catch (e) {
      showMsg(false, '⚠️ ' + e.message);
    }
  }

  async function handleDisableAdminPassword() {
    if (!state.adminEnabled) return;
    const curPass = prompt('Para desactivar la Clave de Administrador (dejar abierta la configuración avanzada y GitHub), confirma tu Clave de Administrador actual:');
    if (curPass === null) return;

    try {
      if (state.mode === 'server') {
        const resp = await fetch('/api/auth/admin/change-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ currentPassword: curPass, disable: true })
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) throw new Error(data.error || 'No se pudo desactivar la Clave de Administrador.');
        state.adminEnabled = false;
        state.adminAuthenticated = true;
      } else {
        const acfg = loadLocalAdminConfig();
        const curH = await hashLocal(curPass, acfg.salt);
        if (curH !== acfg.hash) throw new Error('Clave de Administrador actual incorrecta.');
        saveLocalAdminConfig({ enabled: false, salt: '', hash: '', epoch: (Number(acfg.epoch) || 1) + 1 });
        clearLocalAdminSession();
        state.adminEnabled = false;
        state.adminAuthenticated = true;
      }
      syncAllUI();
      if (window.EBIStudiesStore && typeof window.EBIStudiesStore.detectBackend === 'function') {
        window.EBIStudiesStore.detectBackend(true);
      }
      showToast('🔓 Clave de Administrador desactivada');
    } catch (e) {
      alert('⚠️ ' + e.message);
    }
  }

  // ==========================================================================
  // GUARDAR / DESACTIVAR CLAVE DE ENTRADA (ACCESO DE USUARIOS)
  // ==========================================================================
  async function handleSavePassword(evt) {
    if (evt) evt.preventDefault();
    if (!isAdminUnlocked()) {
      openAdminUnlockModal();
      return;
    }
    const curInp = document.getElementById('cfgAuthCurPass');
    const newInp = document.getElementById('cfgAuthNewPass');
    const cnfInp = document.getElementById('cfgAuthConfirmPass');
    const msgBox = document.getElementById('cfgAuthFeedback');

    const showMsg = (ok, txt) => {
      if (!msgBox) return;
      msgBox.style.display = 'block';
      msgBox.style.color = ok ? '#15803d' : '#dc2626';
      msgBox.style.background = ok ? 'rgba(22,163,74,0.12)' : 'rgba(220,38,38,0.12)';
      msgBox.textContent = txt;
    };

    const currentPassword = (curInp && curInp.value) || '';
    const newPassword = (newInp && newInp.value || '').trim();
    const confirmPassword = (cnfInp && cnfInp.value || '').trim();

    if (newPassword.length < 4) {
      showMsg(false, '⚠️ La contraseña debe tener al menos 4 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      showMsg(false, '⚠️ La nueva contraseña y su confirmación no coinciden.');
      return;
    }

    try {
      if (state.mode === 'server') {
        const resp = await fetch('/api/auth/change-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ currentPassword, newPassword })
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) throw new Error(data.error || 'No se pudo actualizar la contraseña.');
        state.enabled = true;
        state.authenticated = true;
      } else {
        const lcfg = loadLocalConfig();
        if (lcfg.enabled && !state.adminEnabled) {
          const curH = await hashLocal(currentPassword, lcfg.salt);
          if (curH !== lcfg.hash) throw new Error('La contraseña actual no es correcta.');
        }
        const salt = Math.random().toString(36).slice(2) + Date.now().toString(36);
        const hash = await hashLocal(newPassword, salt);
        const nextCfg = { enabled: true, salt, hash, epoch: (Number(lcfg.epoch) || 1) + 1 };
        saveLocalConfig(nextCfg);
        setLocalSession(nextCfg, true);
        state.enabled = true;
        state.authenticated = true;
      }

      syncAllUI();
      const postMsg = document.getElementById('cfgAuthFeedback');
      if (postMsg) {
        postMsg.style.display = 'block';
        postMsg.style.color = '#15803d';
        postMsg.style.background = 'rgba(22,163,74,0.12)';
        postMsg.textContent = state.mode === 'server'
          ? '✅ Contraseña de entrada guardada en el servidor (/app/estudios/.auth.json).'
          : '✅ Contraseña de entrada guardada en este navegador.';
      }
    } catch (e) {
      showMsg(false, '⚠️ ' + e.message);
    }
  }

  async function handleDisablePassword() {
    if (!state.enabled) return;
    if (!isAdminUnlocked()) {
      openAdminUnlockModal();
      return;
    }
    let curPass = '';
    if (!state.adminEnabled) {
      curPass = prompt('Para desactivar la contraseña de entrada, confirma tu contraseña actual:');
      if (curPass === null) return;
    } else {
      if (!confirm('¿Desactivar la contraseña de entrada? (La Clave de Administrador seguirá protegiendo GitHub y tu configuración avanzada).')) return;
    }

    try {
      if (state.mode === 'server') {
        const resp = await fetch('/api/auth/change-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ currentPassword: curPass, disable: true })
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) throw new Error(data.error || 'No se pudo desactivar.');
        state.enabled = false;
        state.authenticated = true;
      } else {
        const lcfg = loadLocalConfig();
        if (!state.adminEnabled) {
          const curH = await hashLocal(curPass, lcfg.salt);
          if (curH !== lcfg.hash) throw new Error('Contraseña actual incorrecta.');
        }
        saveLocalConfig({ enabled: false, salt: '', hash: '', epoch: (Number(lcfg.epoch) || 1) + 1 });
        clearLocalSession();
        state.enabled = false;
        state.authenticated = true;
      }
      syncAllUI();
      showToast('🔓 Contraseña de entrada desactivada');
    } catch (e) {
      alert('⚠️ ' + e.message);
    }
  }

  // ==========================================================================
  // PANEL EN ⚙️ CONFIGURACIÓN GLOBAL -> 🔐 ACCESO Y CONTRASEÑA
  // ==========================================================================
  function renderConfigPanel() {
    const mount = document.getElementById('configSecurityMount');
    if (!mount) return;

    if (state.adminEnabled && !state.adminAuthenticated) {
      mount.innerHTML = `
        <div class="ebi-admin-gate-box" style="grid-column:1 / -1;">
          <div class="ebi-admin-gate-icon">🛡️</div>
          <h3>Control de Acceso y Contraseñas Protegido</h3>
          <p>
            Esta sección administra la <strong>Clave de Administrador</strong> y la <strong>Contraseña de Entrada</strong> de la aplicación.<br>
            Desbloquea el Modo Administrador para realizar cambios.
          </p>
          <button type="button" class="st-btn primary" onclick="EBIAuthGate.openAdminUnlockModal()">🔓 Desbloquear como Administrador</button>
        </div>
      `;
      return;
    }

    const adminBadge = state.adminEnabled
      ? (state.mode === 'server'
        ? '<span style="display:inline-block;padding:4px 10px;border-radius:999px;background:rgba(22,163,74,0.15);color:#15803d;font-weight:800;font-size:0.8rem;">🛡️ CLAVE ADMIN ACTIVA EN SERVIDOR · SESIÓN DESBLOQUEADA</span>'
        : '<span style="display:inline-block;padding:4px 10px;border-radius:999px;background:rgba(22,163,74,0.15);color:#15803d;font-weight:800;font-size:0.8rem;">🛡️ CLAVE ADMIN ACTIVA (LOCAL) · SESIÓN DESBLOQUEADA</span>')
      : '<span style="display:inline-block;padding:4px 10px;border-radius:999px;background:rgba(234,179,8,0.18);color:#a16207;font-weight:800;font-size:0.8rem;">⚠️ SIN CLAVE DE ADMINISTRADOR (Configuración y GitHub abiertos)</span>';

    const accessBadge = state.enabled
      ? (state.mode === 'server'
        ? '<span style="display:inline-block;padding:4px 10px;border-radius:999px;background:rgba(22,163,74,0.15);color:#15803d;font-weight:800;font-size:0.8rem;">🔒 ENTRADA PROTEGIDA EN SERVIDOR (/app/estudios/.auth.json)</span>'
        : '<span style="display:inline-block;padding:4px 10px;border-radius:999px;background:rgba(22,163,74,0.15);color:#15803d;font-weight:800;font-size:0.8rem;">🔒 ENTRADA PROTEGIDA EN ESTE NAVEGADOR (LOCAL)</span>')
      : '<span style="display:inline-block;padding:4px 10px;border-radius:999px;background:rgba(234,179,8,0.16);color:#a16207;font-weight:800;font-size:0.8rem;">🔓 ENTRADA ABIERTA (SIN CONTRASEÑA DE INGRESO)</span>';

    mount.innerHTML = `
      <!-- TARJETA 1: CLAVE DE ADMINISTRADOR (INDEPENDIENTE) -->
      <div class="config-panel-card glass-card" style="grid-column: 1 / -1;">
        <div class="config-panel-header">
          <div class="config-panel-icon-box" style="background:linear-gradient(135deg,#1e3a8a,#4338ca);color:#fff;">🛡️</div>
          <div class="config-panel-header-text">
            <h3 class="config-panel-title">1. Clave de Administrador (Solo para ti · Independiente de la Entrada)</h3>
            <p class="config-panel-desc">
              Protege tu cuenta de <strong>GitHub</strong> (cargar, guardar, borrar y token), <strong>IA / API Keys</strong>, <strong>Colores Analíticos</strong> y las <strong>Contraseñas</strong>.<br>
              Los demás usuarios podrán seguir usando toda la Mesa de Trabajo, cambiar <strong>Tema Claro/Oscuro y tipografía</strong>, y guardar/cargar sus estudios en su propia PC (<code>.json</code>). La sesión Admin dura solo mientras esta ventana esté abierta.
            </p>
          </div>
        </div>

        <div style="margin:12px 0 16px;">${adminBadge}</div>

        <form onsubmit="EBIAuthGate.handleSaveAdminPassword(event)" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;align-items:end;">
          ${state.adminEnabled ? `
            <div>
              <label class="st-lbl" for="cfgAdminCurPass">Clave Admin actual</label>
              <input type="password" id="cfgAdminCurPass" class="st-input" placeholder="Tu clave de Administrador actual" autocomplete="off" required />
            </div>
          ` : ''}
          <div>
            <label class="st-lbl" for="cfgAdminNewPass">${state.adminEnabled ? 'Nueva clave de Administrador' : 'Crear clave de Administrador'}</label>
            <input type="password" id="cfgAdminNewPass" class="st-input" placeholder="Diferente a la clave de entrada (mín. 4)" autocomplete="new-password" required />
          </div>
          <div>
            <label class="st-lbl" for="cfgAdminConfirmPass">Confirmar clave Admin</label>
            <input type="password" id="cfgAdminConfirmPass" class="st-input" placeholder="Repite la clave de Administrador" autocomplete="new-password" required />
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="submit" class="st-btn primary" style="padding:9px 16px;">
              🛡️ ${state.adminEnabled ? 'Cambiar clave Admin' : 'Activar clave Admin'}
            </button>
          </div>
        </form>

        <div id="cfgAdminFeedback" style="display:none;margin-top:12px;padding:10px 12px;border-radius:8px;font-size:0.86rem;font-weight:700;"></div>

        ${state.adminEnabled ? `
          <div style="margin-top:16px;padding-top:14px;border-top:1px dashed var(--fs-border,#cbd5e1);display:flex;gap:10px;flex-wrap:wrap;">
            <button type="button" class="st-btn secondary" onclick="EBIAuthGate.adminLogout()">🔒 Bloquear Modo Admin ahora</button>
            <button type="button" class="st-btn secondary mesa-danger-btn" onclick="EBIAuthGate.handleDisableAdminPassword()">🔓 Desactivar clave Admin</button>
          </div>
        ` : ''}
      </div>

      <!-- TARJETA 2: CONTRASEÑA DE ENTRADA PARA USUARIOS (OPCIONAL) -->
      <div class="config-panel-card glass-card" style="grid-column: 1 / -1;">
        <div class="config-panel-header">
          <div class="config-panel-icon-box" style="background:linear-gradient(135deg,#0f766e,#0d9488);color:#fff;">🔐</div>
          <div class="config-panel-header-text">
            <h3 class="config-panel-title">2. Contraseña de Entrada para Usuarios (Opcional)</h3>
            <p class="config-panel-desc">
              Clave compartida para permitir el ingreso a la herramienta. ${state.adminEnabled ? 'Al estar activa la Clave de Administrador, <strong>ningún usuario podrá cambiar ni quitar esta contraseña</strong>.' : 'Te recomendamos activar arriba la Clave de Administrador para que nadie más pueda modificarla.'}
            </p>
          </div>
        </div>

        <div style="margin:12px 0 16px;">${accessBadge}</div>

        <form onsubmit="EBIAuthGate.handleSavePassword(event)" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;align-items:end;">
          ${(state.enabled && !state.adminEnabled) ? `
            <div>
              <label class="st-lbl" for="cfgAuthCurPass">Contraseña de entrada actual</label>
              <input type="password" id="cfgAuthCurPass" class="st-input" placeholder="Tu contraseña actual" autocomplete="current-password" required />
            </div>
          ` : ''}
          <div>
            <label class="st-lbl" for="cfgAuthNewPass">${state.enabled ? 'Nueva contraseña de entrada' : 'Crear contraseña de entrada'}</label>
            <input type="password" id="cfgAuthNewPass" class="st-input" placeholder="Mínimo 4 caracteres" autocomplete="new-password" required />
          </div>
          <div>
            <label class="st-lbl" for="cfgAuthConfirmPass">Confirmar contraseña</label>
            <input type="password" id="cfgAuthConfirmPass" class="st-input" placeholder="Repite la contraseña" autocomplete="new-password" required />
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="submit" class="st-btn primary" style="padding:9px 16px;">
              💾 ${state.enabled ? 'Cambiar contraseña de entrada' : 'Activar contraseña de entrada'}
            </button>
          </div>
        </form>

        <div id="cfgAuthFeedback" style="display:none;margin-top:12px;padding:10px 12px;border-radius:8px;font-size:0.86rem;font-weight:700;"></div>

        ${state.enabled ? `
          <div style="margin-top:16px;padding-top:14px;border-top:1px dashed var(--fs-border,#cbd5e1);display:flex;gap:10px;flex-wrap:wrap;">
            <button type="button" class="st-btn secondary" onclick="EBIAuthGate.logout()">🔒 Bloquear pantalla (Cerrar sesión)</button>
            <button type="button" class="st-btn secondary mesa-danger-btn" onclick="EBIAuthGate.handleDisablePassword()">🔓 Desactivar contraseña de entrada</button>
          </div>
        ` : ''}
      </div>
    `;
  }

  function preLockIfNeeded() {
    try {
      const isHttp = typeof location !== 'undefined' && /^https?:$/i.test(location.protocol);
      const lcfg = loadLocalConfig();
      if (isHttp || (lcfg.enabled && !isLocalSessionValid(lcfg))) {
        document.body.classList.add('ebi-auth-checking');
      }
    } catch (e) {}
  }

  document.addEventListener('DOMContentLoaded', () => {
    preLockIfNeeded();
    checkStatus().finally(() => {
      document.body.classList.remove('ebi-auth-checking');
    });
  });

  return {
    checkStatus,
    submitLogin,
    logout,
    openAdminUnlockModal,
    closeAdminUnlockModal,
    submitAdminLogin,
    adminLogout,
    handleTopbarAdminClick,
    handleSaveAdminPassword,
    handleDisableAdminPassword,
    isAdminUnlocked,
    isAdminProtected,
    syncAdminLocks,
    togglePassVisibility,
    handleSavePassword,
    handleDisablePassword,
    renderConfigPanel,
    getState: () => Object.assign({}, state)
  };
})();
