// ============================================================================
// SERVIDOR LIGERO PARA CONTABO / COOLIFY (https://ebi.fundamentados.org) Y LOCAL
// Node.js puro (cero dependencias npm).
//  - Autenticación real con contraseña (hash scrypt + cookies HttpOnly firmadas),
//    editable en ⚙️ Configuración -> 🔐 Acceso y Contraseña (/app/estudios/.auth.json).
//  - Almacenamiento de Estudios directamente en GitHub (por defecto:
//    fundamentado-ebi/ebi-herramienta · rama main · carpeta estudios/),
//    configurable en ⚙️ Configuración -> 💾 Sesión y Data o variables Coolify.
// ============================================================================
'use strict';

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { URL } = require('url');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const ROOT_DIR = path.resolve(__dirname);
const DATA_DIR = path.resolve(process.env.EBI_STUDIES_DIR || path.join(ROOT_DIR, 'estudios'));
const AUTH_FILE = path.join(DATA_DIR, '.auth.json');
const GITHUB_CFG_FILE = path.join(DATA_DIR, '.github.json');
const INIT_ACCESS_PASSWORD = (process.env.EBI_ACCESS_PASSWORD || '').trim();
const INIT_ADMIN_PASSWORD = (process.env.EBI_ADMIN_PASSWORD || '').trim();
const MAX_BODY_BYTES = 16 * 1024 * 1024; // 16 MB
const SESSION_COOKIE = 'ebi_session';
const ADMIN_SESSION_COOKIE = 'ebi_admin_session';
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'no-referrer'
};

const DEFAULT_GH_REPO = (process.env.GITHUB_REPO || 'fundamentado-ebi/ebi-herramienta').trim();
const DEFAULT_GH_BRANCH = (process.env.GITHUB_BRANCH || 'main').trim();
const DEFAULT_GH_FOLDER = (process.env.GITHUB_FOLDER || 'estudios').trim().replace(/^\/+|\/+$/g, '');
const ENV_GH_TOKEN = (process.env.GITHUB_TOKEN || '').trim();

const ALLOWED_MODULES = new Set(['packs', 'morphology', 'markup', 'phrasing', 'arcing', 'diagramming', 'compendium', 'pizarra']);
const loginAttempts = new Map();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

// ============================================================================
// AUTENTICACIÓN SCRYPT + COOKIES HTTPONLY FIRMADAS (.auth.json)
// ============================================================================
function hashPasswordScrypt(password, saltHex) {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyPasswordScrypt(password, saltHex, expectedHashHex) {
  if (!saltHex || !expectedHashHex) return false;
  const derived = crypto.scryptSync(String(password), saltHex, 64);
  const expected = Buffer.from(expectedHashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function loadAuthConfig() {
  ensureDir(DATA_DIR);
  let cfg = null;
  let existed = false;
  if (fs.existsSync(AUTH_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8'));
      if (parsed && typeof parsed.enabled === 'boolean' && parsed.secret) {
        cfg = parsed;
        existed = true;
      }
    } catch (e) {}
  }
  let dirty = false;
  if (!cfg) {
    cfg = {
      enabled: false, salt: '', hash: '',
      secret: crypto.randomBytes(32).toString('hex'),
      epoch: 1, updatedAt: 0,
      adminEnabled: false, adminSalt: '', adminHash: '',
      adminEpoch: 1, adminUpdatedAt: 0
    };
  } else {
    if (typeof cfg.adminEnabled !== 'boolean') { cfg.adminEnabled = false; dirty = true; }
    if (typeof cfg.adminSalt !== 'string') { cfg.adminSalt = ''; dirty = true; }
    if (typeof cfg.adminHash !== 'string') { cfg.adminHash = ''; dirty = true; }
    if (!cfg.adminEpoch) { cfg.adminEpoch = 1; dirty = true; }
    if (!cfg.adminUpdatedAt) { cfg.adminUpdatedAt = 0; dirty = true; }
  }
  if (!existed && INIT_ACCESS_PASSWORD) {
    const h = hashPasswordScrypt(INIT_ACCESS_PASSWORD);
    cfg.enabled = true; cfg.salt = h.salt; cfg.hash = h.hash; cfg.updatedAt = Date.now();
    dirty = true;
  }
  if (INIT_ADMIN_PASSWORD && !cfg.adminEnabled) {
    const ha = hashPasswordScrypt(INIT_ADMIN_PASSWORD);
    cfg.adminEnabled = true; cfg.adminSalt = ha.salt; cfg.adminHash = ha.hash; cfg.adminUpdatedAt = Date.now();
    dirty = true;
  }
  if (dirty) {
    fs.writeFileSync(AUTH_FILE, JSON.stringify(cfg, null, 2), 'utf8');
  }
  return cfg;
}

function saveAuthConfig(cfg) {
  ensureDir(DATA_DIR);
  fs.writeFileSync(AUTH_FILE, JSON.stringify(cfg, null, 2), 'utf8');
}

function parseCookies(req) {
  const out = {};
  const raw = String(req.headers.cookie || '');
  raw.split(';').forEach(part => {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      try { out[k] = decodeURIComponent(v); } catch (e) { out[k] = v; }
    }
  });
  return out;
}

function signSessionToken(cfg, maxAgeSec) {
  const exp = Date.now() + (maxAgeSec || 86400 * 30) * 1000;
  const payload = `${cfg.epoch}.${exp}`;
  const sig = crypto.createHmac('sha256', cfg.secret).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

function isRequestAuthenticated(req, cfg) {
  if (!cfg.enabled) return true;
  const tok = parseCookies(req)[SESSION_COOKIE];
  if (!tok) return false;
  const parts = tok.split('.');
  if (parts.length !== 3) return false;
  const [epStr, expStr, sig] = parts;
  if (Number(epStr) !== Number(cfg.epoch)) return false;
  if (Date.now() > Number(expStr)) return false;
  const expectedSig = crypto.createHmac('sha256', cfg.secret).update(`${epStr}.${expStr}`).digest('hex');
  try {
    const a = Buffer.from(sig, 'hex');
    const b = Buffer.from(expectedSig, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch (e) { return false; }
}

function buildCookieHeader(req, token, remember) {
  const isHttps = String(req.headers['x-forwarded-proto'] || '').includes('https');
  const attrs = [`${SESSION_COOKIE}=${encodeURIComponent(token)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax'];
  if (remember) attrs.push('Max-Age=2592000');
  if (isHttps) attrs.push('Secure');
  return attrs.join('; ');
}

function buildClearCookieHeader(req) {
  const isHttps = String(req.headers['x-forwarded-proto'] || '').includes('https');
  const attrs = [`${SESSION_COOKIE}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (isHttps) attrs.push('Secure');
  return attrs.join('; ');
}

function signAdminToken(cfg, maxAgeSec) {
  const exp = Date.now() + (maxAgeSec || 43200) * 1000; // máx. 12 h en servidor + cookie de sesión
  const payload = `adm.${cfg.adminEpoch}.${exp}`;
  const sig = crypto.createHmac('sha256', cfg.secret).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

function isAdminAuthenticated(req, cfg) {
  if (!cfg.adminEnabled) return true;
  const tok = parseCookies(req)[ADMIN_SESSION_COOKIE];
  if (!tok) return false;
  const parts = tok.split('.');
  if (parts.length !== 4 || parts[0] !== 'adm') return false;
  const [, epStr, expStr, sig] = parts;
  if (Number(epStr) !== Number(cfg.adminEpoch)) return false;
  if (Date.now() > Number(expStr)) return false;
  const expectedSig = crypto.createHmac('sha256', cfg.secret).update(`adm.${epStr}.${expStr}`).digest('hex');
  try {
    const a = Buffer.from(sig, 'hex');
    const b = Buffer.from(expectedSig, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch (e) { return false; }
}

function buildAdminCookieHeader(req, token) {
  const isHttps = String(req.headers['x-forwarded-proto'] || '').includes('https');
  // Cookie de sesión sin Max-Age: expira al cerrar el navegador/pestaña
  const attrs = [`${ADMIN_SESSION_COOKIE}=${encodeURIComponent(token)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax'];
  if (isHttps) attrs.push('Secure');
  return attrs.join('; ');
}

function buildClearAdminCookieHeader(req) {
  const isHttps = String(req.headers['x-forwarded-proto'] || '').includes('https');
  const attrs = [`${ADMIN_SESSION_COOKIE}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (isHttps) attrs.push('Secure');
  return attrs.join('; ');
}

function getClientIp(req) {
  return String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local').split(',')[0].trim();
}
function checkRateLimit(ip) {
  const now = Date.now();
  const rec = loginAttempts.get(ip);
  if (!rec || now > rec.resetAt) return { blocked: false };
  if (rec.count >= 6) return { blocked: true, waitSec: Math.ceil((rec.resetAt - now) / 1000) };
  return { blocked: false };
}
function recordFailedLogin(ip) {
  const now = Date.now();
  const rec = loginAttempts.get(ip);
  if (!rec || now > rec.resetAt) loginAttempts.set(ip, { count: 1, resetAt: now + 60000 });
  else { rec.count += 1; rec.resetAt = now + 60000; }
}

// ============================================================================
// CONFIGURACIÓN Y CLIENTE GITHUB CONTENTS API (HTTPS NATIVO, ZERO-DEPS)
// ============================================================================
function normalizeRepo(raw) {
  const clean = String(raw || '').trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const parts = clean.split('/').filter(Boolean);
  if (parts.length >= 2) return `${parts[0]}/${parts[1]}`;
  return DEFAULT_GH_REPO;
}

function loadGithubConfig() {
  ensureDir(DATA_DIR);
  let fileCfg = {};
  if (fs.existsSync(GITHUB_CFG_FILE)) {
    try { fileCfg = JSON.parse(fs.readFileSync(GITHUB_CFG_FILE, 'utf8')) || {}; } catch (e) {}
  }
  return {
    repo: normalizeRepo(fileCfg.repo || DEFAULT_GH_REPO),
    branch: String(fileCfg.branch || DEFAULT_GH_BRANCH || 'main').trim(),
    folder: String(fileCfg.folder !== undefined ? fileCfg.folder : DEFAULT_GH_FOLDER).trim().replace(/^\/+|\/+$/g, '') || 'estudios',
    token: String(fileCfg.token || ENV_GH_TOKEN || '').trim()
  };
}

function saveGithubConfig(next) {
  ensureDir(DATA_DIR);
  const cur = loadGithubConfig();
  const merged = {
    repo: normalizeRepo(next.repo || cur.repo),
    branch: String(next.branch || cur.branch || 'main').trim(),
    folder: String(next.folder !== undefined ? next.folder : cur.folder).trim().replace(/^\/+|\/+$/g, '') || 'estudios',
    token: (next.token !== undefined && String(next.token).trim() !== '') ? String(next.token).trim() : (next.clearToken ? '' : cur.token)
  };
  fs.writeFileSync(GITHUB_CFG_FILE, JSON.stringify(merged, null, 2), 'utf8');
  return merged;
}

function githubApiRequest(method, apiPath, token, bodyObj) {
  return new Promise((resolve, reject) => {
    const body = bodyObj ? JSON.stringify(bodyObj) : null;
    const headers = {
      'User-Agent': 'EBI-Exegesis-Herramienta/1.0',
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (body) {
      headers['Content-Type'] = 'application/json; charset=utf-8';
      headers['Content-Length'] = Buffer.byteLength(body);
    }
    const req = https.request({ hostname: 'api.github.com', port: 443, path: apiPath, method, headers }, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        let parsed = null;
        try { parsed = data ? JSON.parse(data) : null; } catch (e) {}
        resolve({ status: res.statusCode, data: parsed, raw: data });
      });
    });
    req.setTimeout(20000, () => {
      req.destroy(new Error('Tiempo de espera agotado conectando con GitHub (20 s).'));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

function encodeGitHubPath(p) {
  return String(p || '').split('/').filter(Boolean).map(encodeURIComponent).join('/');
}

function isValidGithubStudyPath(targetPath, folder) {
  const cleanFolder = String(folder || 'estudios').replace(/^\/+|\/+$/g, '');
  const raw = String(targetPath || '').trim();
  if (!raw || raw.includes('\\') || raw.includes('..') || raw.startsWith('/')) return false;
  const segments = raw.split('/').filter(Boolean);
  if (segments.some(seg => seg === '.' || seg === '..')) return false;
  const normalized = segments.join('/');
  return normalized.startsWith(cleanFolder + '/') && normalized.toLowerCase().endsWith('.json');
}

async function listStudiesFromGithub(ghCfg, moduleFilter) {
  const mods = (!moduleFilter || moduleFilter === 'all')
    ? Array.from(ALLOWED_MODULES)
    : (ALLOWED_MODULES.has(moduleFilter) ? [moduleFilter] : []);
  const items = [];
  const branchQ = `?ref=${encodeURIComponent(ghCfg.branch)}`;

  // 1. Consultar subcarpetas de módulos y raíz de estudios/ en paralelo
  const tasks = mods.map(mod => {
    const relPath = `${ghCfg.folder}/${mod}`;
    return githubApiRequest('GET', `/repos/${ghCfg.repo}/contents/${encodeGitHubPath(relPath)}${branchQ}`, ghCfg.token)
      .then(res => ({ mod, res }))
      .catch(() => ({ mod, res: { status: 0, data: null } }));
  });
  const includeRoot = (!moduleFilter || moduleFilter === 'all' || moduleFilter === 'packs');
  if (includeRoot) {
    tasks.push(
      githubApiRequest('GET', `/repos/${ghCfg.repo}/contents/${encodeGitHubPath(ghCfg.folder)}${branchQ}`, ghCfg.token)
        .then(res => ({ mod: '__root__', res }))
        .catch(() => ({ mod: '__root__', res: { status: 0, data: null } }))
    );
  }

  const results = await Promise.all(tasks);
  results.forEach(({ mod, res }) => {
    if (res.status === 200 && Array.isArray(res.data)) {
      res.data.forEach(entry => {
        const isRoot = mod === '__root__';
        if (entry.type === 'file' && entry.name.endsWith('.json') && (!isRoot || !entry.name.startsWith('.'))) {
          const baseName = entry.name.replace(/\.json$/i, '');
          items.push({
            id: baseName,
            module: isRoot ? 'packs' : mod,
            title: baseName.replace(/_/g, ' '),
            passageRef: '',
            fileName: entry.name,
            path: entry.path,
            sha: entry.sha,
            sizeBytes: entry.size,
            htmlUrl: entry.html_url || ''
          });
        }
      });
    }
  });
  items.sort((a, b) => String(b.fileName).localeCompare(String(a.fileName)));
  return items;
}

// ============================================================================
// UTILIDADES HTTP
// ============================================================================
function sanitizeId(raw) {
  return String(raw || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80) || ('est_' + Date.now());
}

function sendJson(res, status, obj, extraHeaders) {
  res.writeHead(status, Object.assign({}, SECURITY_HEADERS, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  }, extraHeaders || {}));
  res.end(JSON.stringify(obj));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('Archivo demasiado grande (máx. 16 MB).'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) { reject(new Error('JSON inválido.')); }
    });
    req.on('error', reject);
  });
}

// ============================================================================
// ENDPOINTS DE AUTENTICACIÓN (/api/auth/*)
// ============================================================================
async function handleAuthApi(req, res, urlObj) {
  const pathname = urlObj.pathname;
  const cfg = loadAuthConfig();

  if (pathname === '/api/auth/status' && req.method === 'GET') {
    const authed = isRequestAuthenticated(req, cfg);
    return sendJson(res, 200, {
      ok: true,
      mode: 'server',
      enabled: Boolean(cfg.enabled),
      authenticated: authed,
      adminEnabled: Boolean(cfg.adminEnabled),
      adminAuthenticated: authed && isAdminAuthenticated(req, cfg)
    });
  }

  if (pathname === '/api/auth/login' && req.method === 'POST') {
    const rlKey = 'login:' + getClientIp(req);
    const rl = checkRateLimit(rlKey);
    if (rl.blocked) return sendJson(res, 429, { ok: false, error: `Demasiados intentos. Espera ${rl.waitSec}s.` });
    try {
      const body = await readJsonBody(req);
      if (!cfg.enabled) return sendJson(res, 200, { ok: true, authenticated: true });
      if (!verifyPasswordScrypt(String(body.password || ''), cfg.salt, cfg.hash)) {
        recordFailedLogin(rlKey);
        return sendJson(res, 401, { ok: false, error: 'Contraseña incorrecta.' });
      }
      loginAttempts.delete(rlKey);
      const remember = body.remember !== false;
      const token = signSessionToken(cfg, remember ? 86400 * 30 : 86400);
      return sendJson(res, 200, {
        ok: true,
        authenticated: true,
        adminEnabled: Boolean(cfg.adminEnabled),
        adminAuthenticated: isAdminAuthenticated(req, cfg)
      }, { 'Set-Cookie': buildCookieHeader(req, token, remember) });
    } catch (e) { return sendJson(res, 400, { ok: false, error: e.message }); }
  }

  if (pathname === '/api/auth/logout' && req.method === 'POST') {
    return sendJson(res, 200, { ok: true, authenticated: false, adminAuthenticated: false }, {
      'Set-Cookie': [buildClearCookieHeader(req), buildClearAdminCookieHeader(req)]
    });
  }

  // --- SESIÓN DE ADMINISTRADOR (CLAVE INDEPENDIENTE, SOLO SESIÓN DE NAVEGADOR) ---
  if (pathname === '/api/auth/admin/login' && req.method === 'POST') {
    if (!isRequestAuthenticated(req, cfg)) {
      return sendJson(res, 401, { ok: false, error: 'Inicia sesión de acceso primero.' });
    }
    const rlKey = 'admin:' + getClientIp(req);
    const rl = checkRateLimit(rlKey);
    if (rl.blocked) return sendJson(res, 429, { ok: false, error: `Demasiados intentos de Administrador. Espera ${rl.waitSec}s.` });
    try {
      const body = await readJsonBody(req);
      if (!cfg.adminEnabled) return sendJson(res, 200, { ok: true, adminEnabled: false, adminAuthenticated: true });
      if (!verifyPasswordScrypt(String(body.password || ''), cfg.adminSalt, cfg.adminHash)) {
        recordFailedLogin(rlKey);
        return sendJson(res, 401, { ok: false, error: 'Clave de Administrador incorrecta.' });
      }
      loginAttempts.delete(rlKey);
      const admTok = signAdminToken(cfg, 43200);
      return sendJson(res, 200, { ok: true, adminEnabled: true, adminAuthenticated: true }, {
        'Set-Cookie': buildAdminCookieHeader(req, admTok)
      });
    } catch (e) { return sendJson(res, 400, { ok: false, error: e.message }); }
  }

  if (pathname === '/api/auth/admin/logout' && req.method === 'POST') {
    return sendJson(res, 200, { ok: true, adminEnabled: Boolean(cfg.adminEnabled), adminAuthenticated: !cfg.adminEnabled }, {
      'Set-Cookie': buildClearAdminCookieHeader(req)
    });
  }

  if (pathname === '/api/auth/admin/change-password' && req.method === 'POST') {
    if (!isRequestAuthenticated(req, cfg)) {
      return sendJson(res, 401, { ok: false, error: 'Debes iniciar sesión primero.' });
    }
    const rlKey = 'admin-chg:' + getClientIp(req);
    const rl = checkRateLimit(rlKey);
    if (rl.blocked) return sendJson(res, 429, { ok: false, error: `Demasiados intentos. Espera ${rl.waitSec}s.` });
    try {
      const body = await readJsonBody(req);
      if (cfg.adminEnabled) {
        if (!isAdminAuthenticated(req, cfg)) {
          return sendJson(res, 403, { ok: false, error: 'Desbloquea el Modo Administrador primero.', adminRequired: true });
        }
        if (!verifyPasswordScrypt(String(body.currentPassword || ''), cfg.adminSalt, cfg.adminHash)) {
          recordFailedLogin(rlKey);
          return sendJson(res, 401, { ok: false, error: 'La clave de Administrador actual no es correcta.' });
        }
      }
      loginAttempts.delete(rlKey);
      if (body.disable === true) {
        cfg.adminEnabled = false; cfg.adminSalt = ''; cfg.adminHash = '';
        cfg.adminEpoch = (Number(cfg.adminEpoch) || 1) + 1; cfg.adminUpdatedAt = Date.now();
        saveAuthConfig(cfg);
        return sendJson(res, 200, { ok: true, adminEnabled: false, adminAuthenticated: true }, {
          'Set-Cookie': buildClearAdminCookieHeader(req)
        });
      }
      const newPass = String(body.newPassword || '').trim();
      if (newPass.length < 4) return sendJson(res, 400, { ok: false, error: 'La clave de Administrador debe tener al menos 4 caracteres.' });
      const ha = hashPasswordScrypt(newPass);
      cfg.adminEnabled = true; cfg.adminSalt = ha.salt; cfg.adminHash = ha.hash;
      cfg.adminEpoch = (Number(cfg.adminEpoch) || 1) + 1; cfg.adminUpdatedAt = Date.now();
      saveAuthConfig(cfg);
      const admTok = signAdminToken(cfg, 43200);
      return sendJson(res, 200, { ok: true, adminEnabled: true, adminAuthenticated: true }, {
        'Set-Cookie': buildAdminCookieHeader(req, admTok)
      });
    } catch (e) { return sendJson(res, 400, { ok: false, error: e.message }); }
  }

  // --- CAMBIO DE CONTRASEÑA DE ENTRADA (PROTEGIDO POR ADMIN SI ESTÁ ACTIVO) ---
  if (pathname === '/api/auth/change-password' && req.method === 'POST') {
    const rlKey = 'acc-chg:' + getClientIp(req);
    const rl = checkRateLimit(rlKey);
    if (rl.blocked) return sendJson(res, 429, { ok: false, error: `Demasiados intentos. Espera ${rl.waitSec}s.` });
    try {
      const body = await readJsonBody(req);
      if (!isRequestAuthenticated(req, cfg)) {
        return sendJson(res, 401, { ok: false, error: 'Debes iniciar sesión primero.' });
      }
      if (cfg.adminEnabled) {
        if (!isAdminAuthenticated(req, cfg)) {
          return sendJson(res, 403, { ok: false, error: 'Solo el Administrador puede activar, cambiar o desactivar la contraseña de entrada.', adminRequired: true });
        }
      } else if (cfg.enabled) {
        if (!verifyPasswordScrypt(String(body.currentPassword || ''), cfg.salt, cfg.hash)) {
          recordFailedLogin(rlKey);
          return sendJson(res, 401, { ok: false, error: 'La contraseña actual no es correcta.' });
        }
      }
      loginAttempts.delete(rlKey);
      if (body.disable === true) {
        cfg.enabled = false; cfg.salt = ''; cfg.hash = ''; cfg.epoch = (Number(cfg.epoch) || 1) + 1; cfg.updatedAt = Date.now();
        saveAuthConfig(cfg);
        return sendJson(res, 200, { ok: true, enabled: false, authenticated: true }, { 'Set-Cookie': buildClearCookieHeader(req) });
      }
      const newPass = String(body.newPassword || '').trim();
      if (newPass.length < 4) return sendJson(res, 400, { ok: false, error: 'La contraseña debe tener al menos 4 caracteres.' });
      const h = hashPasswordScrypt(newPass);
      cfg.enabled = true; cfg.salt = h.salt; cfg.hash = h.hash; cfg.epoch = (Number(cfg.epoch) || 1) + 1; cfg.updatedAt = Date.now();
      saveAuthConfig(cfg);
      const token = signSessionToken(cfg, 86400 * 30);
      return sendJson(res, 200, { ok: true, enabled: true, authenticated: true }, { 'Set-Cookie': buildCookieHeader(req, token, true) });
    } catch (e) { return sendJson(res, 400, { ok: false, error: e.message }); }
  }

  return sendJson(res, 404, { ok: false, error: 'Endpoint auth no encontrado.' });
}

// ============================================================================
// ENDPOINTS DE GITHUB Y ESTUDIOS (/api/github/* y /api/estudios/*)
// ============================================================================
async function handleGithubAndStudiesApi(req, res, urlObj) {
  const pathname = urlObj.pathname;
  const authCfg = loadAuthConfig();
  const ghCfg = loadGithubConfig();

  if (pathname === '/api/estudios/health' && req.method === 'GET') {
    const authed = isRequestAuthenticated(req, authCfg);
    const isAdmin = authed && isAdminAuthenticated(req, authCfg);
    return sendJson(res, 200, {
      ok: true,
      mode: 'github-server',
      repo: isAdmin ? ghCfg.repo : '',
      branch: isAdmin ? ghCfg.branch : '',
      folder: isAdmin ? ghCfg.folder : '',
      hasToken: isAdmin ? Boolean(ghCfg.token) : false,
      accessProtected: Boolean(authCfg.enabled),
      authenticated: authed,
      adminProtected: Boolean(authCfg.adminEnabled),
      adminAuthenticated: isAdmin
    });
  }

  if (!isRequestAuthenticated(req, authCfg)) {
    return sendJson(res, 401, { ok: false, error: 'Acceso restringido. Inicia sesión primero.', loginRequired: true });
  }

  // Todo acceso a GitHub (configuración, listado, lectura, guardado y borrado) es exclusivo del Administrador
  if (!isAdminAuthenticated(req, authCfg)) {
    return sendJson(res, 403, {
      ok: false,
      error: 'El repositorio de GitHub es privado del Administrador. Usa «Guardar en PC (.json)» y «Cargar desde PC (.json)».',
      adminRequired: true
    });
  }

  // Configuración GitHub en el servidor
  if (pathname === '/api/github/config' && req.method === 'GET') {
    return sendJson(res, 200, { ok: true, repo: ghCfg.repo, branch: ghCfg.branch, folder: ghCfg.folder, hasToken: Boolean(ghCfg.token) });
  }

  if (pathname === '/api/github/config' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const saved = saveGithubConfig(body);
      return sendJson(res, 200, { ok: true, repo: saved.repo, branch: saved.branch, folder: saved.folder, hasToken: Boolean(saved.token) });
    } catch (e) { return sendJson(res, 400, { ok: false, error: e.message }); }
  }

  if (pathname === '/api/github/test' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const testRepo = normalizeRepo(body.repo || ghCfg.repo);
      const testToken = String(body.token || ghCfg.token || '').trim();
      const r = await githubApiRequest('GET', `/repos/${testRepo}`, testToken);
      if (r.status !== 200) {
        return sendJson(res, r.status, { ok: false, error: (r.data && r.data.message) || `GitHub devolvió HTTP ${r.status}` });
      }
      const canPush = Boolean(r.data && r.data.permissions && r.data.permissions.push);
      return sendJson(res, 200, {
        ok: true,
        fullName: r.data.full_name,
        private: Boolean(r.data.private),
        defaultBranch: r.data.default_branch,
        canWrite: canPush || Boolean(testToken)
      });
    } catch (e) { return sendJson(res, 500, { ok: false, error: e.message }); }
  }

  // Listar estudios desde GitHub
  if (pathname === '/api/estudios' && req.method === 'GET') {
    try {
      const mod = urlObj.searchParams.get('module') || 'all';
      const items = await listStudiesFromGithub(ghCfg, mod);
      return sendJson(res, 200, { ok: true, items, repo: ghCfg.repo, branch: ghCfg.branch, folder: ghCfg.folder, hasToken: Boolean(ghCfg.token) });
    } catch (e) { return sendJson(res, 502, { ok: false, error: 'Error consultando GitHub: ' + e.message }); }
  }

  // Leer un estudio específico desde GitHub
  if (pathname === '/api/estudios/item' && req.method === 'GET') {
    const filePath = String(urlObj.searchParams.get('path') || '').trim();
    const mod = urlObj.searchParams.get('module') || 'packs';
    const id = sanitizeId(urlObj.searchParams.get('id') || '');
    const targetPath = filePath || `${ghCfg.folder}/${ALLOWED_MODULES.has(mod) ? mod : 'packs'}/${id}.json`;
    if (!isValidGithubStudyPath(targetPath, ghCfg.folder)) {
      return sendJson(res, 400, { ok: false, error: 'Ruta de estudio no permitida.' });
    }
    try {
      const r = await githubApiRequest('GET', `/repos/${ghCfg.repo}/contents/${encodeGitHubPath(targetPath)}?ref=${encodeURIComponent(ghCfg.branch)}`, ghCfg.token);
      if (r.status !== 200 || !r.data || !r.data.content) {
        return sendJson(res, r.status || 404, { ok: false, error: (r.data && r.data.message) || 'Estudio no encontrado en GitHub.' });
      }
      const jsonStr = Buffer.from(String(r.data.content).replace(/\n/g, ''), 'base64').toString('utf8');
      const study = JSON.parse(jsonStr);
      return sendJson(res, 200, { ok: true, study, sha: r.data.sha, path: r.data.path });
    } catch (e) { return sendJson(res, 500, { ok: false, error: 'Error leyendo estudio desde GitHub: ' + e.message }); }
  }

  // Guardar estudio directamente en GitHub (commit)
  if (pathname === '/api/estudios' && req.method === 'POST') {
    if (!ghCfg.token) {
      return sendJson(res, 400, { ok: false, error: 'Falta configurar tu GitHub Token en «⚙️ Configuración → 💾 Sesión y Data» (o variable GITHUB_TOKEN en Coolify).' });
    }
    try {
      const body = await readJsonBody(req);
      const mod = ALLOWED_MODULES.has(body.module) ? body.module : 'packs';
      const slug = sanitizeId(body.id || `${body.passageRef || body.title || 'estudio'}_${Date.now().toString(36)}`);
      const targetPath = `${ghCfg.folder}/${mod}/${slug}.json`;
      const record = {
        id: slug,
        module: mod,
        title: String(body.title || body.passageRef || 'Estudio Bíblico').trim(),
        passageRef: String(body.passageRef || '').trim(),
        savedAt: body.savedAt || new Date().toLocaleString(),
        updatedAt: Date.now(),
        data: body.data || {}
      };

      // Verificar si ya existe para obtener su SHA (actualización)
      let existingSha = undefined;
      const cur = await githubApiRequest('GET', `/repos/${ghCfg.repo}/contents/${encodeGitHubPath(targetPath)}?ref=${encodeURIComponent(ghCfg.branch)}`, ghCfg.token);
      if (cur.status === 200 && cur.data && cur.data.sha) existingSha = cur.data.sha;

      const contentB64 = Buffer.from(JSON.stringify(record, null, 2), 'utf8').toString('base64');
      const putBody = {
        message: `Guardar estudio (${mod}): ${record.title} [skip ci]`,
        content: contentB64,
        branch: ghCfg.branch
      };
      if (existingSha) putBody.sha = existingSha;

      const putRes = await githubApiRequest('PUT', `/repos/${ghCfg.repo}/contents/${encodeGitHubPath(targetPath)}`, ghCfg.token, putBody);
      if (putRes.status !== 200 && putRes.status !== 201) {
        return sendJson(res, putRes.status || 502, { ok: false, error: (putRes.data && putRes.data.message) || 'GitHub rechazó el guardado.' });
      }
      return sendJson(res, 200, {
        ok: true,
        id: slug,
        module: mod,
        path: targetPath,
        fileName: `${slug}.json`,
        htmlUrl: putRes.data?.content?.html_url || ''
      });
    } catch (e) { return sendJson(res, 400, { ok: false, error: e.message }); }
  }

  // Eliminar estudio de GitHub
  if (pathname === '/api/estudios' && req.method === 'DELETE') {
    if (!ghCfg.token) return sendJson(res, 400, { ok: false, error: 'Falta GitHub Token para eliminar archivos.' });
    const filePath = String(urlObj.searchParams.get('path') || '').trim();
    const mod = urlObj.searchParams.get('module') || 'packs';
    const id = sanitizeId(urlObj.searchParams.get('id') || '');
    const targetPath = filePath || `${ghCfg.folder}/${ALLOWED_MODULES.has(mod) ? mod : 'packs'}/${id}.json`;
    if (!isValidGithubStudyPath(targetPath, ghCfg.folder)) {
      return sendJson(res, 400, { ok: false, error: 'Ruta de estudio no permitida.' });
    }
    try {
      const cur = await githubApiRequest('GET', `/repos/${ghCfg.repo}/contents/${encodeGitHubPath(targetPath)}?ref=${encodeURIComponent(ghCfg.branch)}`, ghCfg.token);
      if (cur.status !== 200 || !cur.data || !cur.data.sha) {
        return sendJson(res, 404, { ok: false, error: 'Archivo no encontrado en GitHub.' });
      }
      const delRes = await githubApiRequest('DELETE', `/repos/${ghCfg.repo}/contents/${encodeGitHubPath(targetPath)}`, ghCfg.token, {
        message: `Eliminar estudio: ${targetPath} [skip ci]`,
        sha: cur.data.sha,
        branch: ghCfg.branch
      });
      if (delRes.status !== 200) {
        return sendJson(res, delRes.status || 502, { ok: false, error: (delRes.data && delRes.data.message) || 'No se pudo eliminar en GitHub.' });
      }
      return sendJson(res, 200, { ok: true, deleted: targetPath });
    } catch (e) { return sendJson(res, 500, { ok: false, error: e.message }); }
  }

  return sendJson(res, 404, { ok: false, error: 'Endpoint no encontrado.' });
}


// ============================================================================
// ENDPOINT DE CATÁLOGO DINÁMICO DE BIBLIAS Y DICCIONARIOS (/api/biblias/catalogo)
// ============================================================================
function readFileHeadUtf8(filePath, maxBytes = 8192) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(maxBytes);
    const bytesRead = fs.readSync(fd, buf, 0, maxBytes, 0);
    return buf.slice(0, bytesRead).toString('utf8');
  } finally {
    fs.closeSync(fd);
  }
}

function extractJsonMetadataHead(headText) {
  const idx = headText.indexOf('"metadata"');
  if (idx === -1) return null;
  const braceStart = headText.indexOf('{', idx);
  if (braceStart === -1) return null;
  let depth = 0, inStr = false, esc = false;
  for (let i = braceStart; i < headText.length; i++) {
    const ch = headText[i];
    if (inStr) {
      if (esc) { esc = false; }
      else if (ch === '\\') { esc = true; }
      else if (ch === '"') { inStr = false; }
    } else {
      if (ch === '"') inStr = true;
      else if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          try { return JSON.parse(headText.slice(braceStart, i + 1)); } catch (e) { return null; }
        }
      }
    }
  }
  return null;
}

function extractJsGlobalInfo(jsPath) {
  if (!fs.existsSync(jsPath)) return null;
  try {
    const head = readFileHeadUtf8(jsPath, 512);
    const m = head.match(/window\.(__EXEGESIS_[A-Z_]+__)\s*\[\s*["']([^"']+)["']\s*\]/);
    return m ? { globalNs: m[1], globalKey: m[2] } : null;
  } catch (e) {
    return null;
  }
}

function scanBibliasCatalog() {
  const bibDir = path.join(ROOT_DIR, 'biblias');
  const jsDir = path.join(bibDir, 'js');
  const catalog = { plainBibles: [], taggedBibles: [], lexicons: [], morphDicts: [] };
  if (!fs.existsSync(bibDir)) return catalog;

  const jsonFiles = fs.readdirSync(bibDir).filter(f => f.toLowerCase().endsWith('.json')).sort();
  for (const file of jsonFiles) {
    const slug = file.replace(/\.json$/i, '');
    const jsonFull = path.join(bibDir, file);
    const jsFull = path.join(jsDir, slug + '.js');
    let head = '';
    try { head = readFileHeadUtf8(jsonFull, 8192); } catch (e) { continue; }
    const meta = extractJsonMetadataHead(head);
    const nsInfo = extractJsGlobalInfo(jsFull);
    const jsonPath = `./biblias/${file}`;
    const jsPath = fs.existsSync(jsFull) ? `./biblias/js/${slug}.js` : '';

    if (slug === 'strongs_definitions_limpio') {
      catalog.lexicons.push({
        id: 'STRONGS_BASE', slug, shortTitle: 'Strong Base (14,696)',
        name: 'Definiciones Strong Base (Original + Transliteración + Glosa)',
        type: 'strong_base', isMultilexicon: false,
        globalNs: nsInfo ? nsInfo.globalNs : '__EXEGESIS_STRONG__',
        globalKey: nsInfo ? nsInfo.globalKey : 'DEFS',
        jsonPath, jsPath
      });
      continue;
    }
    if (slug === 'rv_1909_strongs') {
      catalog.taggedBibles.push({
        id: 'RV1909', slug, shortTitle: 'RV1909 (Strong)',
        name: 'Biblia Reina-Valera 1909 con Números de Strong',
        type: 'strong_bible', scope: 'FULL', hasStrong: true, hasMorph: false,
        isInterlinear: false, format: 'inline_braces',
        globalNs: nsInfo ? nsInfo.globalNs : '__EXEGESIS_STRONG__',
        globalKey: nsInfo ? nsInfo.globalKey : 'RV1909',
        jsonPath, jsPath
      });
      continue;
    }

    if (meta && meta.type) {
      const t = String(meta.type).toLowerCase();
      if (t === 'morphology_dict' || t.includes('morph')) {
        catalog.morphDicts.push({
          id: meta.id || slug.toUpperCase(), slug,
          shortTitle: meta.shortTitle || meta.name || slug,
          name: meta.name || meta.shortTitle || slug,
          type: 'morphology_dict',
          globalNs: nsInfo ? nsInfo.globalNs : '__EXEGESIS_MORPH_DICT__',
          globalKey: nsInfo ? nsInfo.globalKey : (meta.id || slug.toUpperCase()),
          jsonPath, jsPath,
          schemes: meta.schemes ? Object.keys(meta.schemes) : []
        });
      } else if (t.includes('lexicon') || t.includes('strong_extended') || t.includes('strong_dict') || t.includes('dict') || meta.isExtendedStrong === true) {
        const lexObj = {
          id: meta.id || slug.toUpperCase(), slug,
          shortTitle: meta.shortTitle || meta.name || slug,
          name: meta.name || meta.shortTitle || slug,
          type: meta.type,
          isMultilexicon: Boolean(meta.dictionaries || t.includes('multilexicon')),
          globalNs: nsInfo ? nsInfo.globalNs : '__EXEGESIS_LEXICONS__',
          globalKey: nsInfo ? nsInfo.globalKey : (meta.id || slug.toUpperCase()),
          jsonPath, jsPath
        };
        if (meta.isExtendedStrong === true || t.includes('strong_extended')) {
          lexObj.isExtendedStrong = true;
        }
        if (meta.dictionaries) lexObj.dictionaries = meta.dictionaries;
        catalog.lexicons.push(lexObj);
      } else if (t.includes('tagged') || t.includes('interlinear') || t.includes('strong')) {
        const isHeb = t === 'tagged_he' || String(meta.lang || '').toLowerCase() === 'he' || meta.r2l === true || String(meta.dir || '').toLowerCase() === 'rtl';
        const entryObj = {
          id: meta.id || slug.toUpperCase(), slug,
          shortTitle: meta.shortTitle || meta.name || slug,
          name: meta.name || meta.shortTitle || slug,
          type: meta.type,
          scope: meta.scope || (isHeb ? 'OT' : 'FULL'),
          hasStrong: meta.hasStrong !== undefined ? !!meta.hasStrong : (meta.hasStrongs !== undefined ? !!meta.hasStrongs : true),
          hasMorph: meta.hasMorph !== undefined ? !!meta.hasMorph : Boolean(meta.morphSchemes || t.includes('interlinear') || t.includes('morf') || t === 'tagged_es'),
          isInterlinear: Boolean(meta.isInterlinear || t.includes('interlinear') || isHeb),
          format: 'tokenized',
          globalNs: nsInfo ? nsInfo.globalNs : '__EXEGESIS_INTERLINEAR__',
          globalKey: nsInfo ? nsInfo.globalKey : (meta.id || slug.toUpperCase()),
          jsonPath, jsPath
        };
        if (meta.hasExtendedStrong !== undefined) entryObj.hasExtendedStrong = !!meta.hasExtendedStrong;
        if (meta.hasSegmentation !== undefined) entryObj.hasSegmentation = !!meta.hasSegmentation;
        if (meta.hasKetivQere !== undefined) entryObj.hasKetivQere = !!meta.hasKetivQere;
        if (meta.hasVariants !== undefined) entryObj.hasVariants = !!meta.hasVariants;
        if (isHeb) {
          entryObj.lang = meta.lang || 'he';
          entryObj.dir = meta.dir || 'rtl';
          entryObj.r2l = true;
          if (meta.hasHebrewRef !== undefined) entryObj.hasHebrewRef = !!meta.hasHebrewRef;
        } else {
          if (meta.lang) entryObj.lang = meta.lang;
          if (meta.dir) entryObj.dir = meta.dir;
          if (meta.r2l !== undefined) entryObj.r2l = !!meta.r2l;
        }
        if (meta.morphSchemes) entryObj.morphSchemes = meta.morphSchemes;
        catalog.taggedBibles.push(entryObj);
      }
      continue;
    }

    const id = (nsInfo && nsInfo.globalKey) ? nsInfo.globalKey.toUpperCase() : slug.toUpperCase();
    catalog.plainBibles.push({
      id, slug, shortTitle: id, label: id,
      globalNs: nsInfo ? nsInfo.globalNs : '__EXEGESIS_BIBLES__',
      globalKey: nsInfo ? nsInfo.globalKey : id,
      jsonPath, jsPath
    });
  }
  return catalog;
}

async function handleBibliasCatalogApi(req, res, urlObj) {
  if (urlObj.pathname === '/api/biblias/catalogo' && req.method === 'GET') {
    const catalog = scanBibliasCatalog();
    return sendJson(res, 200, { ok: true, catalog });
  }
  return sendJson(res, 404, { ok: false, error: 'Endpoint no encontrado.' });
}

function serveStatic(req, res, urlObj) {
  let reqPath;
  try { reqPath = decodeURIComponent(urlObj.pathname); } catch (e) { res.writeHead(400); res.end('Bad Request'); return; }
  if (reqPath === '/' || reqPath === '') reqPath = '/index.html';

  const lower = reqPath.toLowerCase();
  if (
    lower === '/server.js' ||
    lower === '/dockerfile' ||
    lower === '/deploy-coolify.md' ||
    lower === '/biblias/actualizar_catalogo.js' ||
    /^\/auditoria_[^/]+\.json$/i.test(lower) ||
    lower.endsWith('.zip') ||
    lower.startsWith('/.') ||
    lower.includes('/.') ||
    lower === '/estudios' ||
    lower.startsWith('/estudios/')
  ) {
    res.writeHead(403); res.end('Forbidden'); return;
  }

  const fullPath = path.resolve(ROOT_DIR, '.' + reqPath);
  if (fullPath !== ROOT_DIR && !fullPath.startsWith(ROOT_DIR + path.sep)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }

  fs.stat(fullPath, (err, stat) => {
    if (err || !stat.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('404 Not Found'); return; }
    const ext = path.extname(fullPath).toLowerCase();
    const isCatalogManifest = lower === '/biblias/catalogo.js' || lower === '/biblias/catalogo_custom.js';
    const isBibleAsset = lower.startsWith('/biblias/') && !isCatalogManifest;
    const cacheHeader = (ext === '.html' || ext === '.css' || isCatalogManifest || (ext === '.js' && !isBibleAsset))
      ? 'no-cache'
      : 'public, max-age=86400';
    res.writeHead(200, Object.assign({}, SECURITY_HEADERS, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': cacheHeader
    }));
    fs.createReadStream(fullPath).pipe(res);
  });
}

ensureDir(DATA_DIR);
const bootAuth = loadAuthConfig();
const bootGh = loadGithubConfig();

const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  if (urlObj.pathname.startsWith('/api/auth')) {
    handleAuthApi(req, res, urlObj).catch(err => sendJson(res, 500, { ok: false, error: err.message }));
  } else if (urlObj.pathname.startsWith('/api/biblias')) {
    handleBibliasCatalogApi(req, res, urlObj).catch(err => sendJson(res, 500, { ok: false, error: err.message }));
  } else if (urlObj.pathname.startsWith('/api/estudios') || urlObj.pathname.startsWith('/api/github')) {
    handleGithubAndStudiesApi(req, res, urlObj).catch(err => sendJson(res, 500, { ok: false, error: err.message }));
  } else {
    serveStatic(req, res, urlObj);
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[EBI Exegesis] Servidor activo en http://${HOST}:${PORT}`);
  console.log(`[EBI Exegesis] GitHub Estudios: ${bootGh.repo}/${bootGh.folder} (rama: ${bootGh.branch}, token: ${bootGh.token ? 'OK' : 'sin token'})`);
  console.log(`[EBI Exegesis] Contraseña de acceso: ${bootAuth.enabled ? 'ACTIVADA' : 'Desactivada'} | Clave Administrador: ${bootAuth.adminEnabled ? 'ACTIVADA' : 'Desactivada'}`);
});
