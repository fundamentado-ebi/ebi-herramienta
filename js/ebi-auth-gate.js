// ============================================================================
// CONTROL DE ACCESO CON CONTRASEÑA (PANTALLA DE INGRESO + CAMBIO EN CONFIGURACIÓN)
// Modo Híbrido Automático:
//   - En VPS / Coolify (https://ebi.fundamentados.org) o `node server.js`:
//     Autenticación real contra /api/auth/* (hash scrypt + cookie HttpOnly)
//     persistente en /app/estudios/.auth.json (protege a todos los visitantes).
//   - En PC local (file:// sin servidor):
//     Hash local en localStorage para probar o proteger tu equipo local.
// ============================================================================
window.EBIAuthGate = (function () {
  const LOCAL_AUTH_KEY = 'ebi_local_access_auth_v1';
  const LOCAL_SESSION_KEY = 'ebi_local_access_session_v1';

  let state = {
    mode: 'local', // 'server' | 'local'
    enabled: false,
    authenticated: true,
    checked: false
  };

  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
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
    // Fallback determinístico multi-ronda (solo en file:// sin crypto.subtle)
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
    } catch (e) {}
  }

  // ==========================================================================
  // DETECCIÓN INICIAL Y BLOQUEO DE PANTALLA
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
          }
        }
      } catch (e) {}
    }

    if (!serverDetected) {
      const lcfg = loadLocalConfig();
      state.mode = 'local';
      state.enabled = Boolean(lcfg.enabled);
      state.authenticated = isLocalSessionValid(lcfg);
    }

    state.checked = true;
    syncLockScreen();
    syncTopbarLockButton();
    renderConfigPanel();
    return state;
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

  function syncTopbarLockButton() {
    const btn = document.getElementById('btnLockAppSession');
    if (!btn) return;
    btn.style.display = (state.enabled && state.authenticated) ? 'inline-flex' : 'none';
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
          <p class="ebi-auth-sub">Herramienta privada de estudio bíblico inductivo.<br>Ingresa tu contraseña para continuar.</p>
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
      } else {
        const lcfg = loadLocalConfig();
        const h = await hashLocal(password, lcfg.salt);
        if (h !== lcfg.hash) throw new Error('Contraseña incorrecta.');
        setLocalSession(lcfg, remember);
        state.authenticated = true;
      }

      syncLockScreen();
      syncTopbarLockButton();
      renderConfigPanel();
      if (window.EBIStudiesStore && typeof window.EBIStudiesStore.detectBackend === 'function') {
        window.EBIStudiesStore.detectBackend();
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
    syncLockScreen();
    syncTopbarLockButton();
    renderConfigPanel();
  }

  // ==========================================================================
  // PANEL EN ⚙️ CONFIGURACIÓN GLOBAL -> 🔐 ACCESO Y CONTRASEÑA
  // ==========================================================================
  async function handleSavePassword(evt) {
    if (evt) evt.preventDefault();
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
        if (lcfg.enabled) {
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

      syncTopbarLockButton();
      renderConfigPanel();
      const postMsg = document.getElementById('cfgAuthFeedback');
      if (postMsg) {
        postMsg.style.display = 'block';
        postMsg.style.color = '#15803d';
        postMsg.style.background = 'rgba(22,163,74,0.12)';
        postMsg.textContent = state.mode === 'server'
          ? '✅ Contraseña guardada en el servidor (/app/estudios/.auth.json). Cualquier otro navegador deberá ingresar la nueva contraseña.'
          : '✅ Contraseña guardada en este navegador. Puedes probarla pulsando «🔒 Bloquear ahora».';
      }
    } catch (e) {
      showMsg(false, '⚠️ ' + e.message);
    }
  }

  async function handleDisablePassword() {
    if (!state.enabled) return;
    const curPass = prompt('Para desactivar la protección por contraseña, confirma tu contraseña actual:');
    if (curPass === null) return;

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
        const curH = await hashLocal(curPass, lcfg.salt);
        if (curH !== lcfg.hash) throw new Error('Contraseña actual incorrecta.');
        saveLocalConfig({ enabled: false, salt: '', hash: '', epoch: (Number(lcfg.epoch) || 1) + 1 });
        clearLocalSession();
        state.enabled = false;
        state.authenticated = true;
      }
      syncTopbarLockButton();
      renderConfigPanel();
      if (window.EBIWorkspaceBridge) window.EBIWorkspaceBridge.showToast('🔓 Protección por contraseña desactivada');
    } catch (e) {
      alert('⚠️ ' + e.message);
    }
  }

  function renderConfigPanel() {
    const mount = document.getElementById('configSecurityMount');
    if (!mount) return;

    const badge = state.enabled
      ? (state.mode === 'server'
        ? '<span style="display:inline-block;padding:4px 10px;border-radius:999px;background:rgba(22,163,74,0.15);color:#15803d;font-weight:800;font-size:0.8rem;">🔒 PROTEGIDO EN SERVIDOR VPS (/app/estudios/.auth.json)</span>'
        : '<span style="display:inline-block;padding:4px 10px;border-radius:999px;background:rgba(22,163,74,0.15);color:#15803d;font-weight:800;font-size:0.8rem;">🔒 PROTEGIDO EN ESTE NAVEGADOR (LOCAL)</span>')
      : '<span style="display:inline-block;padding:4px 10px;border-radius:999px;background:rgba(234,179,8,0.16);color:#a16207;font-weight:800;font-size:0.8rem;">🔓 ACCESO ABIERTO (SIN CONTRASEÑA)</span>';

    mount.innerHTML = `
      <div class="config-panel-card glass-card" style="grid-column: 1 / -1;">
        <div class="config-panel-header">
          <div class="config-panel-icon-box" style="background:linear-gradient(135deg,#0f766e,#0d9488);color:#fff;">🔐</div>
          <div>
            <h3 style="margin:0;">Acceso Privado y Contraseña de Entrada</h3>
            <p style="margin:4px 0 0;opacity:0.8;font-size:0.88rem;">
              Impide que cualquier persona con el enlace entre a tu herramienta o a tus estudios.
              ${state.mode === 'server'
                ? 'En tu VPS Coolify la contraseña se cifra con <code>scrypt</code> en <code>/app/estudios/.auth.json</code> y aplica a todos los dispositivos.'
                : 'En modo local se guarda cifrada en este navegador; al subir a Coolify funcionará a nivel de servidor para todos los visitantes.'}
            </p>
          </div>
        </div>

        <div style="margin:12px 0 16px;">${badge}</div>

        <form onsubmit="EBIAuthGate.handleSavePassword(event)" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;align-items:end;">
          ${state.enabled ? `
            <div>
              <label class="st-lbl" for="cfgAuthCurPass">Contraseña actual</label>
              <input type="password" id="cfgAuthCurPass" class="st-input" placeholder="Tu contraseña actual" autocomplete="current-password" required />
            </div>
          ` : ''}
          <div>
            <label class="st-lbl" for="cfgAuthNewPass">${state.enabled ? 'Nueva contraseña' : 'Crear contraseña de acceso'}</label>
            <input type="password" id="cfgAuthNewPass" class="st-input" placeholder="Mínimo 4 caracteres" autocomplete="new-password" required />
          </div>
          <div>
            <label class="st-lbl" for="cfgAuthConfirmPass">Confirmar contraseña</label>
            <input type="password" id="cfgAuthConfirmPass" class="st-input" placeholder="Repite la contraseña" autocomplete="new-password" required />
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="submit" class="st-btn primary" style="padding:9px 16px;">
              💾 ${state.enabled ? 'Cambiar contraseña' : 'Activar contraseña'}
            </button>
          </div>
        </form>

        <div id="cfgAuthFeedback" style="display:none;margin-top:12px;padding:10px 12px;border-radius:8px;font-size:0.86rem;font-weight:700;"></div>

        ${state.enabled ? `
          <div style="margin-top:16px;padding-top:14px;border-top:1px dashed var(--fs-border,#cbd5e1);display:flex;gap:10px;flex-wrap:wrap;">
            <button type="button" class="st-btn secondary" onclick="EBIAuthGate.logout()">🔒 Bloquear ahora (Cerrar sesión)</button>
            <button type="button" class="st-btn secondary mesa-danger-btn" onclick="EBIAuthGate.handleDisablePassword()">🔓 Desactivar contraseña</button>
          </div>
        ` : ''}
      </div>
    `;
  }

  // Ocultar contenido inmediatamente mientras valida si estamos en servidor HTTP(S) o si existe clave local activa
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
    togglePassVisibility,
    handleSavePassword,
    handleDisablePassword,
    renderConfigPanel,
    getState: () => Object.assign({}, state)
  };
})();
