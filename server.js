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
const FEATURES_FILE = path.join(DATA_DIR, '.features.json');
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
const DEFAULT_GH_FOLDER = (process.env.GITHUB_FOLDER || 'estudios').trim().replace(/^\/+|\/+$/g, '') || 'estudios';
const DEFAULT_GH_SERMONS_FOLDER = (process.env.GITHUB_SERMONS_FOLDER || 'sermones').trim().replace(/^\/+|\/+$/g, '') || 'sermones';
const DEFAULT_GH_NOTES_FOLDER = (process.env.GITHUB_NOTES_FOLDER || 'notas').trim().replace(/^\/+|\/+$/g, '') || 'notas';
const ENV_GH_TOKEN = (process.env.GITHUB_TOKEN || '').trim();
const DRAFTS_DIR = path.join(DATA_DIR, '.drafts');
const SERMON_DRAFTS_DIR = path.join(DRAFTS_DIR, 'sermones');
const NOTES_DRAFTS_DIR = path.join(DRAFTS_DIR, 'notas');
const RAM_CACHE_TTL_MS = 60 * 1000; // 60 s de caché ligero en RAM para índices GitHub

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

function cleanFolderName(raw, fallback) {
  const cleaned = String(raw !== undefined ? raw : fallback)
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '');
  if (!cleaned || cleaned.includes('..')) return fallback;
  return cleaned;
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
    folder: cleanFolderName(fileCfg.folder, DEFAULT_GH_FOLDER),
    sermonsFolder: cleanFolderName(fileCfg.sermonsFolder, DEFAULT_GH_SERMONS_FOLDER),
    notesFolder: cleanFolderName(fileCfg.notesFolder, DEFAULT_GH_NOTES_FOLDER),
    token: String(fileCfg.token || ENV_GH_TOKEN || '').trim()
  };
}

function saveGithubConfig(next) {
  ensureDir(DATA_DIR);
  const cur = loadGithubConfig();
  const merged = {
    repo: normalizeRepo(next.repo || cur.repo),
    branch: String(next.branch || cur.branch || 'main').trim(),
    folder: cleanFolderName(next.folder !== undefined ? next.folder : cur.folder, DEFAULT_GH_FOLDER),
    sermonsFolder: cleanFolderName(next.sermonsFolder !== undefined ? next.sermonsFolder : cur.sermonsFolder, DEFAULT_GH_SERMONS_FOLDER),
    notesFolder: cleanFolderName(next.notesFolder !== undefined ? next.notesFolder : cur.notesFolder, DEFAULT_GH_NOTES_FOLDER),
    token: (next.token !== undefined && String(next.token).trim() !== '') ? String(next.token).trim() : (next.clearToken ? '' : cur.token)
  };
  fs.writeFileSync(GITHUB_CFG_FILE, JSON.stringify(merged, null, 2), 'utf8');
  invalidateRamCache();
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

// ============================================================================
// POLÍTICA DE VISIBILIDAD Y PERMISOS POR ROL (v23.5 — ADMIN vs TODOS)
// Persistencia atómica en DATA_DIR/.features.json (volumen persistente Coolify)
// ============================================================================
const DEFAULT_FEATURES_POLICY = Object.freeze({
  schemaVersion: 'ebi-features-v2',
  modules: {
    'mesa-morfologia':   'all',
    'mesa-markup':       'all',
    'mesa-herramientas': 'all',
    'mesa-arcing':       'all',
    'mesa-diagramming':  'all',
    'mesa-compendio':    'all',
    'mesa-sermon':       'admin',
    'mesa-pizarra':      'admin',
    'mesa-ai':           'admin'
  },
  automations: {
    // 1. Morfología (4 funciones independientes)
    'morf_offline':    'all',
    'morf_complete':   'admin',
    'morf_auto_all':   'admin',
    'morf_ai':         'admin',
    // 2. Estudio Markup — 7 Lentes (5 funciones independientes)
    'markup_offline':  'all',
    'markup_complete': 'admin',
    'markup_premark':  'admin',
    'markup_mandato':  'admin',
    'markup_ai':       'admin',
    // 3. Fraseo DIALS (4 funciones independientes)
    'fraseo_offline':  'all',
    'fraseo_complete': 'admin',
    'fraseo_auto_all': 'admin',
    'fraseo_ai':       'admin',
    // 4. Arqueo / Arcing (4 funciones independientes)
    'arcing_offline':  'all',
    'arcing_complete': 'admin',
    'arcing_auto_all': 'admin',
    'arcing_ai':       'admin',
    // 5. Diagramming (4 funciones independientes)
    'diag_offline':    'all',
    'diag_complete':   'admin',
    'diag_auto_all':   'admin',
    'diag_ai':         'admin',
    // 6. Compendio (3 funciones independientes)
    'comp_auto':       'all',
    'comp_ai':         'admin',
    'comp_sermon':     'admin',
    // Panel lateral y Configuración (2 funciones independientes)
    'rail_tutor':      'admin',
    'config_ai_tab':   'admin'
  }
});

const LEGACY_AUTO_FALLBACKS = Object.freeze({
  'morf_offline':    'morf_auto',
  'morf_complete':   'morf_auto',
  'morf_auto_all':   'morf_auto',
  'markup_offline':  'markup_auto',
  'markup_complete': 'markup_auto',
  'markup_premark':  'markup_auto',
  'markup_mandato':  'markup_auto',
  'fraseo_offline':  'fraseo_auto',
  'fraseo_complete': 'fraseo_auto',
  'fraseo_auto_all': 'fraseo_auto',
  'arcing_offline':  'arcing_auto',
  'arcing_complete': 'arcing_auto',
  'arcing_auto_all': 'arcing_auto',
  'diag_offline':    'diag_auto',
  'diag_complete':   'diag_auto',
  'diag_auto_all':   'diag_auto'
});

function normalizeFeatureScope(val, fallback) {
  const s = String(val || '').toLowerCase().trim();
  if (s === 'all' || s === 'admin') return s;
  return fallback || 'all';
}

function normalizeFeaturesPolicy(raw) {
  const src = (raw && typeof raw === 'object') ? raw : {};
  const srcMods = (src.modules && typeof src.modules === 'object') ? src.modules : {};
  const srcAutos = (src.automations && typeof src.automations === 'object') ? src.automations : {};

  const modules = {};
  Object.keys(DEFAULT_FEATURES_POLICY.modules).forEach(k => {
    modules[k] = normalizeFeatureScope(srcMods[k], DEFAULT_FEATURES_POLICY.modules[k]);
  });

  const automations = {};
  Object.keys(DEFAULT_FEATURES_POLICY.automations).forEach(k => {
    let val = srcAutos[k];
    if (val === undefined && LEGACY_AUTO_FALLBACKS[k] && srcAutos[LEGACY_AUTO_FALLBACKS[k]] !== undefined) {
      val = srcAutos[LEGACY_AUTO_FALLBACKS[k]];
    }
    automations[k] = normalizeFeatureScope(val, DEFAULT_FEATURES_POLICY.automations[k]);
  });

  return {
    schemaVersion: 'ebi-features-v2',
    modules,
    automations,
    updatedAt: src.updatedAt || new Date().toISOString()
  };
}

function loadFeaturesPolicy() {
  try {
    if (fs.existsSync(FEATURES_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(FEATURES_FILE, 'utf8'));
      return normalizeFeaturesPolicy(parsed);
    }
  } catch (e) {}
  return normalizeFeaturesPolicy(DEFAULT_FEATURES_POLICY);
}

function saveFeaturesPolicy(policyObj) {
  ensureDir(DATA_DIR);
  const clean = normalizeFeaturesPolicy(policyObj);
  clean.updatedAt = new Date().toISOString();
  const tmpFile = `${FEATURES_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(clean, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpFile, FEATURES_FILE);
  return clean;
}

async function handleFeaturesConfigApi(req, res, urlObj) {
  const pathname = urlObj.pathname;
  const authCfg = loadAuthConfig();
  const authed = isRequestAuthenticated(req, authCfg);
  const adminOk = authed && isAdminAuthenticated(req, authCfg);

  if (!authed) {
    return sendJson(res, 401, { ok: false, error: 'Sesión no autenticada.' });
  }

  if (pathname === '/api/config/features' && req.method === 'GET') {
    const policy = loadFeaturesPolicy();
    return sendJson(res, 200, {
      ok: true,
      policy,
      defaults: DEFAULT_FEATURES_POLICY,
      isAdmin: adminOk
    });
  }

  if (pathname === '/api/config/features' && req.method === 'PUT') {
    if (!adminOk) {
      return sendJson(res, 403, { ok: false, error: 'Solo el Administrador puede modificar la visibilidad de módulos y funciones.' });
    }
    try {
      const body = await readJsonBody(req);
      const incoming = (body && body.policy && typeof body.policy === 'object') ? body.policy : body;
      const saved = saveFeaturesPolicy(incoming);
      return sendJson(res, 200, { ok: true, policy: saved, isAdmin: true });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message || 'Payload de permisos inválido.' });
    }
  }

  if (pathname === '/api/config/features/reset' && req.method === 'POST') {
    if (!adminOk) {
      return sendJson(res, 403, { ok: false, error: 'Solo el Administrador puede restablecer los permisos.' });
    }
    const saved = saveFeaturesPolicy(DEFAULT_FEATURES_POLICY);
    return sendJson(res, 200, { ok: true, policy: saved, isAdmin: true });
  }

  return sendJson(res, 404, { ok: false, error: 'Ruta de configuración de funciones no encontrada.' });
}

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
      sermonsFolder: isAdmin ? ghCfg.sermonsFolder : '',
      notesFolder: isAdmin ? ghCfg.notesFolder : '',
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
    return sendJson(res, 200, { ok: true, repo: ghCfg.repo, branch: ghCfg.branch, folder: ghCfg.folder, sermonsFolder: ghCfg.sermonsFolder, notesFolder: ghCfg.notesFolder, hasToken: Boolean(ghCfg.token) });
  }

  if (pathname === '/api/github/config' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const saved = saveGithubConfig(body);
      return sendJson(res, 200, { ok: true, repo: saved.repo, branch: saved.branch, folder: saved.folder, sermonsFolder: saved.sermonsFolder, notesFolder: saved.notesFolder, hasToken: Boolean(saved.token) });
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
// MOTOR DE SERMONES Y BÓVEDA PASTORAL (FASE 1 — COOLIFY + GITHUB + BORRADORES)
//  - Cola secuencial por archivo/índice anti-conflictos SHA (409 retry).
//  - Caché ligero en RAM para índices (_index.json) con invalidación inmediata.
//  - Borrador atómico de seguridad en volumen Coolify (DATA_DIR/.drafts/).
//  - Endpoints: /api/sermones/* y /api/notas/* (exclusivo Admin con Auth).
// ============================================================================
const githubWriteQueues = new Map();
const ramCache = new Map();

function enqueueGithubWrite(lockKey, taskFn) {
  const prev = githubWriteQueues.get(lockKey) || Promise.resolve();
  const next = prev.catch(() => {}).then(() => taskFn());
  const tracked = next.finally(() => {
    if (githubWriteQueues.get(lockKey) === tracked) {
      githubWriteQueues.delete(lockKey);
    }
  });
  githubWriteQueues.set(lockKey, tracked);
  return next;
}

function getRamCache(key) {
  const entry = ramCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    ramCache.delete(key);
    return null;
  }
  return entry.value;
}

function setRamCache(key, value, ttlMs) {
  ramCache.set(key, { value, expiresAt: Date.now() + (ttlMs || RAM_CACHE_TTL_MS) });
}

function invalidateRamCache(prefix) {
  if (!prefix) {
    ramCache.clear();
    return;
  }
  for (const k of Array.from(ramCache.keys())) {
    if (k.startsWith(prefix)) ramCache.delete(k);
  }
}

function writeAtomicJsonFile(filePath, obj) {
  ensureDir(path.dirname(filePath));
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(obj, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function removeFileQuietly(filePath) {
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch (e) {}
}

function normalizeSearchText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function normalizeStrongCode(raw) {
  const m = String(raw || '').trim().toUpperCase().match(/^([HG])0*(\d+)([A-Z]?)$/);
  if (!m) return String(raw || '').trim().toUpperCase();
  return `${m[1]}${m[2]}${m[3] || ''}`;
}

function isValidGithubJsonPathInFolder(targetPath, rootFolder) {
  const cleanFolder = String(rootFolder || '').replace(/^\/+|\/+$/g, '');
  const raw = String(targetPath || '').trim();
  if (!cleanFolder || !raw || raw.includes('\\') || raw.includes('..') || raw.startsWith('/')) return false;
  const segments = raw.split('/').filter(Boolean);
  if (segments.some(seg => seg === '.' || seg === '..')) return false;
  const normalized = segments.join('/');
  return normalized.startsWith(cleanFolder + '/') && normalized.toLowerCase().endsWith('.json');
}

async function githubGetJsonFile(ghCfg, targetPath) {
  const apiPath = `/repos/${ghCfg.repo}/contents/${encodeGitHubPath(targetPath)}?ref=${encodeURIComponent(ghCfg.branch)}`;
  const r = await githubApiRequest('GET', apiPath, ghCfg.token);
  if (r.status === 404) {
    return { exists: false, status: 404, sha: null, data: null, htmlUrl: '' };
  }
  if (r.status !== 200 || !r.data) {
    const err = new Error((r.data && r.data.message) || `GitHub devolvió HTTP ${r.status} leyendo ${targetPath}`);
    err.httpStatus = r.status || 502;
    throw err;
  }
  const rawStr = Buffer.from(String(r.data.content || '').replace(/\n/g, ''), 'base64').toString('utf8');
  let parsed = null;
  try {
    parsed = rawStr ? JSON.parse(rawStr) : null;
  } catch (e) {
    const err = new Error(`JSON inválido en GitHub (${targetPath}): ${e.message}`);
    err.httpStatus = 500;
    throw err;
  }
  return {
    exists: true,
    status: 200,
    sha: r.data.sha || null,
    path: r.data.path || targetPath,
    htmlUrl: r.data.html_url || '',
    data: parsed
  };
}

async function githubPutJsonFile(ghCfg, targetPath, payloadObj, commitMessage, knownSha) {
  const contentB64 = Buffer.from(JSON.stringify(payloadObj, null, 2), 'utf8').toString('base64');
  const apiPath = `/repos/${ghCfg.repo}/contents/${encodeGitHubPath(targetPath)}`;

  const attemptPut = async (shaToUse) => {
    const body = {
      message: `${commitMessage} [skip ci]`,
      content: contentB64,
      branch: ghCfg.branch
    };
    if (shaToUse) body.sha = shaToUse;
    return githubApiRequest('PUT', apiPath, ghCfg.token, body);
  };

  let sha = knownSha;
  if (!sha) {
    const cur = await githubApiRequest('GET', `${apiPath}?ref=${encodeURIComponent(ghCfg.branch)}`, ghCfg.token);
    if (cur.status === 200 && cur.data && cur.data.sha) sha = cur.data.sha;
  }

  let res = await attemptPut(sha);

  // Reintento automático ante 409 Conflict (SHA desactualizado en GitHub)
  if (res.status === 409) {
    const fresh = await githubApiRequest('GET', `${apiPath}?ref=${encodeURIComponent(ghCfg.branch)}`, ghCfg.token);
    const freshSha = (fresh.status === 200 && fresh.data && fresh.data.sha) ? fresh.data.sha : undefined;
    res = await attemptPut(freshSha);
  }

  if (res.status !== 200 && res.status !== 201) {
    const err = new Error((res.data && res.data.message) || `GitHub rechazó el guardado (${res.status}).`);
    err.httpStatus = res.status || 502;
    throw err;
  }

  return {
    sha: (res.data && res.data.content && res.data.content.sha) || null,
    path: (res.data && res.data.content && res.data.content.path) || targetPath,
    htmlUrl: (res.data && res.data.content && res.data.content.html_url) || ''
  };
}

async function githubDeleteJsonFile(ghCfg, targetPath, commitMessage) {
  const apiPath = `/repos/${ghCfg.repo}/contents/${encodeGitHubPath(targetPath)}`;
  const cur = await githubApiRequest('GET', `${apiPath}?ref=${encodeURIComponent(ghCfg.branch)}`, ghCfg.token);
  if (cur.status === 404) return { deleted: false, notFound: true };
  if (cur.status !== 200 || !cur.data || !cur.data.sha) {
    const err = new Error((cur.data && cur.data.message) || 'No se pudo localizar el archivo en GitHub.');
    err.httpStatus = cur.status || 502;
    throw err;
  }
  const delRes = await githubApiRequest('DELETE', apiPath, ghCfg.token, {
    message: `${commitMessage} [skip ci]`,
    sha: cur.data.sha,
    branch: ghCfg.branch
  });
  if (delRes.status !== 200) {
    const err = new Error((delRes.data && delRes.data.message) || 'GitHub rechazó la eliminación.');
    err.httpStatus = delRes.status || 502;
    throw err;
  }
  return { deleted: true, path: targetPath };
}

// --- Plantillas homiléticas por defecto ---
const DEFAULT_SERMON_TEMPLATES = [
  {
    id: 'tpl_expositivo_clasico',
    name: 'Expositivo Clásico',
    description: 'Estructura tradicional del texto bíblico: introducción, idea central, puntos exegéticos, aplicación y llamado.',
    targetMinutes: 40,
    blocks: [
      { type: 'scripture', title: 'Lectura del pasaje base', content: '', color: 'indigo', includeInOutline: true, includeInHandout: true, includeInSlides: true },
      { type: 'explanation', title: 'Introducción y contexto', content: '', color: 'slate', includeInOutline: true, includeInHandout: false, includeInSlides: false },
      { type: 'proposition', title: 'Idea central / Proposición', content: '', color: 'violet', includeInOutline: true, includeInHandout: true, includeInSlides: true },
      { type: 'heading', level: 1, title: 'I. Primer punto principal', content: '', color: 'blue', includeInOutline: true, includeInHandout: true, includeInSlides: true },
      { type: 'exegesis', title: 'Observación del texto original', content: '', color: 'teal', includeInOutline: false, includeInHandout: false, includeInSlides: false },
      { type: 'illustration', title: 'Ilustración', content: '', color: 'amber', includeInOutline: false, includeInHandout: false, includeInSlides: false },
      { type: 'application', title: 'Aplicación práctica', content: '', color: 'emerald', includeInOutline: true, includeInHandout: true, includeInSlides: false },
      { type: 'heading', level: 1, title: 'II. Segundo punto principal', content: '', color: 'blue', includeInOutline: true, includeInHandout: true, includeInSlides: true },
      { type: 'application', title: 'Conclusión y llamado pastoral', content: '', color: 'emerald', includeInOutline: true, includeInHandout: true, includeInSlides: true }
    ]
  },
  {
    id: 'tpl_narrativo_biblico',
    name: 'Narrativo Bíblico',
    description: 'Ideal para relatos del AT y Evangelios: escenario, tensión, clímax redentor y respuesta.',
    targetMinutes: 35,
    blocks: [
      { type: 'scripture', title: 'Texto narrativo principal', content: '', color: 'indigo', includeInOutline: true, includeInHandout: true, includeInSlides: true },
      { type: 'heading', level: 1, title: '1. Escenario y personajes', content: '', color: 'blue', includeInOutline: true, includeInHandout: true, includeInSlides: true },
      { type: 'heading', level: 1, title: '2. La tensión o conflicto del relato', content: '', color: 'blue', includeInOutline: true, includeInHandout: true, includeInSlides: true },
      { type: 'heading', level: 1, title: '3. La intervención de Dios (clímax)', content: '', color: 'blue', includeInOutline: true, includeInHandout: true, includeInSlides: true },
      { type: 'proposition', title: 'Verdad central del relato', content: '', color: 'violet', includeInOutline: true, includeInHandout: true, includeInSlides: true },
      { type: 'application', title: 'Cómo vivimos esta verdad hoy', content: '', color: 'emerald', includeInOutline: true, includeInHandout: true, includeInSlides: true }
    ]
  },
  {
    id: 'tpl_estudio_biblico',
    name: 'Estudio Bíblico / Enseñanza',
    description: 'Enfocado en enseñanza detallada versículo a versículo con notas léxicas y preguntas de reflexión.',
    targetMinutes: 45,
    blocks: [
      { type: 'scripture', title: 'Pasaje de estudio', content: '', color: 'indigo', includeInOutline: true, includeInHandout: true, includeInSlides: true },
      { type: 'explanation', title: 'Contexto histórico y literario', content: '', color: 'slate', includeInOutline: true, includeInHandout: true, includeInSlides: false },
      { type: 'exegesis', title: 'Palabras clave (Hebreo / Griego / Strong)', content: '', color: 'teal', includeInOutline: true, includeInHandout: true, includeInSlides: true },
      { type: 'heading', level: 1, title: 'Desarrollo del pasaje', content: '', color: 'blue', includeInOutline: true, includeInHandout: true, includeInSlides: true },
      { type: 'application', title: 'Preguntas para aplicación y diálogo', content: '', color: 'emerald', includeInOutline: true, includeInHandout: true, includeInSlides: true }
    ]
  },
  {
    id: 'tpl_devocional',
    name: 'Devocional / Meditación Breve',
    description: 'Formato ágil de 15–20 minutos para reuniones de oración, células o vigilias.',
    targetMinutes: 20,
    blocks: [
      { type: 'scripture', title: 'Lectura devocional', content: '', color: 'indigo', includeInOutline: true, includeInHandout: true, includeInSlides: true },
      { type: 'proposition', title: 'Una verdad para recordar hoy', content: '', color: 'violet', includeInOutline: true, includeInHandout: true, includeInSlides: true },
      { type: 'explanation', title: 'Reflexión sobre el texto', content: '', color: 'slate', includeInOutline: true, includeInHandout: false, includeInSlides: false },
      { type: 'application', title: 'Paso de obediencia y oración', content: '', color: 'emerald', includeInOutline: true, includeInHandout: true, includeInSlides: true }
    ]
  }
];

function countWordsServer(text) {
  const clean = String(text || '').replace(/<[^>]+>/g, ' ').trim();
  if (!clean) return 0;
  return clean.split(/\s+/).filter(Boolean).length;
}

function normalizeSermonRecord(raw, existingPath) {
  const nowIso = new Date().toISOString();
  const rawMeta = (raw && typeof raw.meta === 'object' && raw.meta) ? raw.meta : {};
  const rawCore = (raw && typeof raw.core === 'object' && raw.core) ? raw.core : {};
  const title = String(rawMeta.title || raw.title || 'Sermón sin título').trim();
  const passage = String(rawMeta.passage || raw.passage || '').trim();
  const id = sanitizeId(raw.id || `${passage || title}_${Date.now().toString(36)}`);
  const preachDate = String(rawMeta.preachDate || '').trim();
  const yearMatch = preachDate.match(/^(\d{4})/);
  const year = yearMatch ? yearMatch[1] : String(new Date().getFullYear());
  const wpm = Math.max(80, Math.min(240, Number(rawMeta.wpm) || 130));
  const targetMinutes = Math.max(5, Math.min(180, Number(rawMeta.targetMinutes) || 40));
  const validStatuses = new Set(['borrador', 'en_preparacion', 'listo', 'predicado', 'archivado']);
  const statusRaw = String(rawMeta.status || 'borrador').toLowerCase().trim();
  const status = validStatuses.has(statusRaw) ? statusRaw : 'borrador';

  const blocks = Array.isArray(raw.blocks) ? raw.blocks.map((b, idx) => {
    const obj = (b && typeof b === 'object') ? b : {};
    return {
      id: String(obj.id || `blk_${String(idx + 1).padStart(2, '0')}`),
      type: String(obj.type || 'explanation').trim(),
      level: obj.level ? Number(obj.level) : undefined,
      title: String(obj.title || '').trim(),
      content: String(obj.content || ''),
      color: String(obj.color || 'slate').trim(),
      source: (obj.source && typeof obj.source === 'object') ? obj.source : undefined,
      vaultNoteId: obj.vaultNoteId ? String(obj.vaultNoteId) : undefined,
      includeInOutline: obj.includeInOutline !== undefined ? Boolean(obj.includeInOutline) : (obj.type === 'heading' || obj.type === 'proposition' || obj.type === 'scripture'),
      includeInHandout: obj.includeInHandout !== undefined ? Boolean(obj.includeInHandout) : (obj.type === 'heading' || obj.type === 'proposition' || obj.type === 'scripture' || obj.type === 'application'),
      includeInSlides: obj.includeInSlides !== undefined ? Boolean(obj.includeInSlides) : (obj.type === 'heading' || obj.type === 'proposition' || obj.type === 'scripture')
    };
  }) : [];

  const tags = Array.isArray(rawMeta.tags)
    ? Array.from(new Set(rawMeta.tags.map(t => String(t || '').trim().toLowerCase()).filter(Boolean)))
    : [];
  const passageRefs = Array.isArray(rawMeta.passageRefs)
    ? Array.from(new Set(rawMeta.passageRefs.map(r => String(r || '').trim()).filter(Boolean)))
    : [];

  let spokenWords = 0;
  blocks.forEach(b => {
    if (b.type !== 'prompt') {
      spokenWords += countWordsServer(b.title) + countWordsServer(b.content);
    }
  });
  const estimatedMinutes = Math.max(0, Math.round((spokenWords / wpm) * 10) / 10);

  return {
    schemaVersion: 'ebi-sermon-v1',
    id,
    meta: {
      title,
      subtitle: String(rawMeta.subtitle || '').trim(),
      series: String(rawMeta.series || '').trim(),
      passage,
      passageRefs,
      studyRef: String(rawMeta.studyRef || '').trim(),
      preachDate,
      occasion: String(rawMeta.occasion || '').trim(),
      status,
      targetMinutes,
      wpm,
      tags,
      wordCount: spokenWords,
      estimatedMinutes
    },
    core: {
      exegeticalIdea: String(rawCore.exegeticalIdea || '').trim(),
      homileticalProposition: String(rawCore.homileticalProposition || '').trim(),
      purpose: String(rawCore.purpose || '').trim()
    },
    blocks,
    deliveryLog: Array.isArray(raw.deliveryLog) ? raw.deliveryLog : [],
    createdAt: raw.createdAt || nowIso,
    updatedAt: nowIso,
    _computedYear: year,
    _existingPath: existingPath || ''
  };
}

function buildSermonIndexEntry(sermon, relPath, sha) {
  return {
    id: sermon.id,
    path: relPath,
    sha: sha || '',
    title: sermon.meta.title,
    subtitle: sermon.meta.subtitle,
    series: sermon.meta.series,
    passage: sermon.meta.passage,
    passageRefs: sermon.meta.passageRefs,
    studyRef: sermon.meta.studyRef,
    preachDate: sermon.meta.preachDate,
    occasion: sermon.meta.occasion,
    status: sermon.meta.status,
    tags: sermon.meta.tags,
    wordCount: sermon.meta.wordCount || 0,
    estimatedMinutes: sermon.meta.estimatedMinutes || 0,
    blockCount: Array.isArray(sermon.blocks) ? sermon.blocks.length : 0,
    updatedAt: sermon.updatedAt
  };
}

function collectSeriesSummary(items) {
  const map = new Map();
  (items || []).forEach(it => {
    const s = String(it.series || '').trim();
    if (!s) return;
    map.set(s, (map.get(s) || 0) + 1);
  });
  return Array.from(map.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

async function readSermonsIndex(ghCfg, forceRefresh) {
  const indexPath = `${ghCfg.sermonsFolder}/_index.json`;
  const cacheKey = `sermons_index:${ghCfg.repo}:${ghCfg.branch}:${indexPath}`;
  if (!forceRefresh) {
    const cached = getRamCache(cacheKey);
    if (cached) return cached;
  }
  const res = await githubGetJsonFile(ghCfg, indexPath);
  const indexObj = (res.exists && res.data && Array.isArray(res.data.items))
    ? res.data
    : { schemaVersion: 'ebi-sermons-index-v1', items: [], series: [], updatedAt: null };
  if (!Array.isArray(indexObj.series)) {
    indexObj.series = collectSeriesSummary(indexObj.items);
  }
  const wrapped = { index: indexObj, sha: res.sha, exists: res.exists, path: indexPath };
  setRamCache(cacheKey, wrapped);
  return wrapped;
}

function normalizeVaultNote(raw) {
  const nowIso = new Date().toISOString();
  const obj = (raw && typeof raw === 'object') ? raw : {};
  const id = sanitizeId(obj.id || `note_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`);
  const validCategories = new Set(['ilustracion', 'cita', 'exegesis', 'doctrina', 'aplicacion', 'bosquejo', 'personal']);
  const catRaw = String(obj.category || 'personal').toLowerCase().trim();
  const category = validCategories.has(catRaw) ? catRaw : 'personal';
  const tags = Array.isArray(obj.tags)
    ? Array.from(new Set(obj.tags.map(t => String(t || '').trim().toLowerCase().replace(/^#/, '')).filter(Boolean)))
    : [];
  const refs = Array.isArray(obj.refs)
    ? Array.from(new Set(obj.refs.map(r => String(r || '').trim()).filter(Boolean)))
    : [];
  const strongs = Array.isArray(obj.strongs)
    ? Array.from(new Set(obj.strongs.map(normalizeStrongCode).filter(Boolean)))
    : [];
  const usedInSermons = Array.isArray(obj.usedInSermons)
    ? Array.from(new Set(obj.usedInSermons.map(s => String(s || '').trim()).filter(Boolean)))
    : [];

  return {
    id,
    category,
    title: String(obj.title || 'Nota sin título').trim(),
    body: String(obj.body || ''),
    authorOrSource: String(obj.authorOrSource || '').trim(),
    refs,
    strongs,
    tags,
    usedInSermons,
    pinned: Boolean(obj.pinned),
    createdAt: obj.createdAt || nowIso,
    updatedAt: nowIso
  };
}

function buildNotesIndexFromVault(vault) {
  const notes = Array.isArray(vault.notes) ? vault.notes : [];
  const tagCounts = {};
  const strongCounts = {};
  const categoryCounts = {};

  const items = notes.map(n => {
    categoryCounts[n.category] = (categoryCounts[n.category] || 0) + 1;
    (n.tags || []).forEach(t => { tagCounts[t] = (tagCounts[t] || 0) + 1; });
    (n.strongs || []).forEach(s => { strongCounts[s] = (strongCounts[s] || 0) + 1; });
    return {
      id: n.id,
      category: n.category,
      title: n.title,
      excerpt: String(n.body || '').replace(/\s+/g, ' ').trim().slice(0, 160),
      authorOrSource: n.authorOrSource || '',
      refs: n.refs || [],
      strongs: n.strongs || [],
      tags: n.tags || [],
      pinned: Boolean(n.pinned),
      usedCount: Array.isArray(n.usedInSermons) ? n.usedInSermons.length : 0,
      updatedAt: n.updatedAt
    };
  });

  items.sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
  });

  return {
    schemaVersion: 'ebi-notes-index-v1',
    totalNotes: items.length,
    categories: categoryCounts,
    tags: tagCounts,
    strongs: strongCounts,
    items,
    updatedAt: new Date().toISOString()
  };
}

async function readNotesVault(ghCfg, forceRefresh) {
  const vaultPath = `${ghCfg.notesFolder}/boveda_notas.json`;
  const cacheKey = `notes_vault:${ghCfg.repo}:${ghCfg.branch}:${vaultPath}`;
  if (!forceRefresh) {
    const cached = getRamCache(cacheKey);
    if (cached) return cached;
  }
  const res = await githubGetJsonFile(ghCfg, vaultPath);
  const vaultObj = (res.exists && res.data && Array.isArray(res.data.notes))
    ? res.data
    : { schemaVersion: 'ebi-notes-vault-v1', notes: [], updatedAt: null };
  const wrapped = { vault: vaultObj, sha: res.sha, exists: res.exists, path: vaultPath };
  setRamCache(cacheKey, wrapped);
  return wrapped;
}

async function readNotesIndex(ghCfg, forceRefresh) {
  const indexPath = `${ghCfg.notesFolder}/_index.json`;
  const cacheKey = `notes_index:${ghCfg.repo}:${ghCfg.branch}:${indexPath}`;
  if (!forceRefresh) {
    const cached = getRamCache(cacheKey);
    if (cached) return cached;
  }
  const res = await githubGetJsonFile(ghCfg, indexPath);
  const indexObj = (res.exists && res.data && Array.isArray(res.data.items))
    ? res.data
    : { schemaVersion: 'ebi-notes-index-v1', totalNotes: 0, categories: {}, tags: {}, strongs: {}, items: [], updatedAt: null };
  const wrapped = { index: indexObj, sha: res.sha, exists: res.exists, path: indexPath };
  setRamCache(cacheKey, wrapped);
  return wrapped;
}

function listLocalDraftFiles(dirPath) {
  ensureDir(dirPath);
  const out = [];
  try {
    const files = fs.readdirSync(dirPath).filter(f => f.endsWith('.json')).sort();
    for (const file of files) {
      const full = path.join(dirPath, file);
      try {
        const st = fs.statSync(full);
        const parsed = JSON.parse(fs.readFileSync(full, 'utf8'));
        out.push({
          file,
          sizeBytes: st.size,
          savedAt: new Date(st.mtimeMs).toISOString(),
          targetPath: parsed._targetPath || '',
          id: (parsed.record && parsed.record.id) || file.replace(/\.json$/i, ''),
          title: (parsed.record && parsed.record.meta && parsed.record.meta.title) || file,
          lastError: parsed._lastError || ''
        });
      } catch (e) {}
    }
  } catch (e) {}
  return out;
}

// ============================================================================
// ENDPOINTS DE SERMONES (/api/sermones/*)
// ============================================================================
async function handleSermonsApi(req, res, urlObj) {
  const pathname = urlObj.pathname;
  const authCfg = loadAuthConfig();
  const ghCfg = loadGithubConfig();

  if (pathname === '/api/sermones/health' && req.method === 'GET') {
    const authed = isRequestAuthenticated(req, authCfg);
    const isAdmin = authed && isAdminAuthenticated(req, authCfg);
    const pendingDrafts = isAdmin ? listLocalDraftFiles(SERMON_DRAFTS_DIR).length : 0;
    const hasNotesDraft = isAdmin && fs.existsSync(path.join(NOTES_DRAFTS_DIR, 'boveda_notas.draft.json'));
    return sendJson(res, 200, {
      ok: true,
      phase: 'v23.0-fase1',
      mode: 'github-server',
      repo: isAdmin ? ghCfg.repo : '',
      branch: isAdmin ? ghCfg.branch : '',
      sermonsFolder: isAdmin ? ghCfg.sermonsFolder : '',
      notesFolder: isAdmin ? ghCfg.notesFolder : '',
      hasToken: isAdmin ? Boolean(ghCfg.token) : false,
      authenticated: authed,
      adminAuthenticated: isAdmin,
      pendingSermonDrafts: pendingDrafts,
      hasPendingNotesDraft: hasNotesDraft
    });
  }

  if (!isRequestAuthenticated(req, authCfg)) {
    return sendJson(res, 401, { ok: false, error: 'Acceso restringido. Inicia sesión primero.', loginRequired: true });
  }
  if (!isAdminAuthenticated(req, authCfg)) {
    return sendJson(res, 403, {
      ok: false,
      error: 'Los sermones en GitHub son privados del Administrador. Usa el modo local (.json).',
      adminRequired: true
    });
  }

  // Listar sermones desde _index.json (con filtros opcionales)
  if (pathname === '/api/sermones' && req.method === 'GET') {
    try {
      const refresh = urlObj.searchParams.get('refresh') === '1';
      const { index, exists } = await readSermonsIndex(ghCfg, refresh);
      let items = Array.isArray(index.items) ? index.items.slice() : [];
      const seriesF = normalizeSearchText(urlObj.searchParams.get('series') || '');
      const statusF = normalizeSearchText(urlObj.searchParams.get('status') || '');
      const tagF = normalizeSearchText(urlObj.searchParams.get('tag') || '');
      const qF = normalizeSearchText(urlObj.searchParams.get('q') || '');

      if (seriesF) items = items.filter(it => normalizeSearchText(it.series) === seriesF);
      if (statusF) items = items.filter(it => normalizeSearchText(it.status) === statusF);
      if (tagF) items = items.filter(it => Array.isArray(it.tags) && it.tags.some(t => normalizeSearchText(t) === tagF));
      if (qF) {
        items = items.filter(it => {
          const hay = normalizeSearchText(`${it.title} ${it.subtitle} ${it.passage} ${it.series} ${(it.tags || []).join(' ')}`);
          return hay.includes(qF);
        });
      }

      return sendJson(res, 200, {
        ok: true,
        items,
        total: items.length,
        series: index.series || collectSeriesSummary(index.items),
        indexExists: exists,
        updatedAt: index.updatedAt || null,
        folder: ghCfg.sermonsFolder,
        pendingDrafts: listLocalDraftFiles(SERMON_DRAFTS_DIR).length
      });
    } catch (e) {
      return sendJson(res, e.httpStatus || 502, { ok: false, error: 'Error listando sermones: ' + e.message });
    }
  }

  // Leer un sermón individual
  if (pathname === '/api/sermones/item' && req.method === 'GET') {
    try {
      let targetPath = String(urlObj.searchParams.get('path') || '').trim();
      const idParam = String(urlObj.searchParams.get('id') || '').trim();
      if (!targetPath && idParam) {
        const { index } = await readSermonsIndex(ghCfg, false);
        const found = (index.items || []).find(it => it.id === idParam);
        if (found && found.path) targetPath = found.path;
      }
      if (!isValidGithubJsonPathInFolder(targetPath, ghCfg.sermonsFolder)) {
        return sendJson(res, 400, { ok: false, error: 'Ruta de sermón no permitida o inexistente.' });
      }
      const r = await githubGetJsonFile(ghCfg, targetPath);
      if (!r.exists) {
        return sendJson(res, 404, { ok: false, error: 'Sermón no encontrado en GitHub.' });
      }
      return sendJson(res, 200, { ok: true, sermon: r.data, sha: r.sha, path: r.path, htmlUrl: r.htmlUrl });
    } catch (e) {
      return sendJson(res, e.httpStatus || 500, { ok: false, error: 'Error leyendo sermón: ' + e.message });
    }
  }

  // Crear o actualizar sermón (POST /api/sermones o PUT /api/sermones/item)
  if ((pathname === '/api/sermones' && req.method === 'POST') || (pathname === '/api/sermones/item' && req.method === 'PUT')) {
    if (!ghCfg.token) {
      return sendJson(res, 400, { ok: false, error: 'Falta configurar GITHUB_TOKEN para guardar sermones en GitHub.' });
    }
    try {
      const body = await readJsonBody(req);
      const rawSermon = (body && body.sermon && typeof body.sermon === 'object') ? body.sermon : body;
      const requestedPath = String(body.path || rawSermon._path || '').trim();
      const knownSha = body.sha ? String(body.sha) : undefined;
      const normalized = normalizeSermonRecord(rawSermon, requestedPath);
      const year = normalized._computedYear;
      delete normalized._computedYear;
      delete normalized._existingPath;

      let targetPath = requestedPath;
      if (targetPath) {
        if (!isValidGithubJsonPathInFolder(targetPath, ghCfg.sermonsFolder)) {
          return sendJson(res, 400, { ok: false, error: 'Ruta de destino de sermón no permitida.' });
        }
      } else {
        const datePrefix = (normalized.meta.preachDate && /^\d{4}-\d{2}-\d{2}$/.test(normalized.meta.preachDate))
          ? `${normalized.meta.preachDate}_`
          : '';
        const slug = sanitizeId(normalized.id);
        targetPath = `${ghCfg.sermonsFolder}/${year}/${datePrefix}${slug}.json`;
      }

      // 1) Borrador atómico de seguridad en volumen Coolify ANTES de tocar GitHub
      const draftFile = path.join(SERMON_DRAFTS_DIR, `${sanitizeId(normalized.id)}.json`);
      writeAtomicJsonFile(draftFile, {
        _targetPath: targetPath,
        _savedAt: new Date().toISOString(),
        _lastError: '',
        record: normalized
      });

      // 2) Escritura serializada en GitHub (sermón + _index.json)
      try {
        const result = await enqueueGithubWrite(`sermons:${ghCfg.repo}:${ghCfg.branch}`, async () => {
          const putInfo = await githubPutJsonFile(
            ghCfg,
            targetPath,
            normalized,
            `Guardar sermón: ${normalized.meta.title}`,
            knownSha
          );

          // Actualizar _index.json
          const idxRes = await readSermonsIndex(ghCfg, true);
          const idxObj = idxRes.index;
          const entry = buildSermonIndexEntry(normalized, putInfo.path, putInfo.sha);
          const filtered = (idxObj.items || []).filter(it => it.id !== normalized.id && it.path !== putInfo.path);
          filtered.push(entry);
          filtered.sort((a, b) => String(b.preachDate || b.updatedAt || '').localeCompare(String(a.preachDate || a.updatedAt || '')));
          const nextIndex = {
            schemaVersion: 'ebi-sermons-index-v1',
            items: filtered,
            series: collectSeriesSummary(filtered),
            updatedAt: new Date().toISOString()
          };
          const indexPath = `${ghCfg.sermonsFolder}/_index.json`;
          await githubPutJsonFile(ghCfg, indexPath, nextIndex, `Actualizar índice de sermones (${filtered.length})`, idxRes.sha || undefined);
          invalidateRamCache(`sermons_index:${ghCfg.repo}:${ghCfg.branch}:`);
          return { putInfo, indexCount: filtered.length };
        });

        // GitHub confirmó el guardado -> limpiar borrador temporal
        removeFileQuietly(draftFile);

        return sendJson(res, 200, {
          ok: true,
          id: normalized.id,
          path: result.putInfo.path,
          sha: result.putInfo.sha,
          htmlUrl: result.putInfo.htmlUrl,
          sermon: normalized,
          indexCount: result.indexCount
        });
      } catch (ghErr) {
        // Mantener borrador en Coolify con el error registrado para recuperación
        writeAtomicJsonFile(draftFile, {
          _targetPath: targetPath,
          _savedAt: new Date().toISOString(),
          _lastError: ghErr.message,
          record: normalized
        });
        return sendJson(res, ghErr.httpStatus || 502, {
          ok: false,
          error: 'No se pudo sincronizar con GitHub, pero tu sermón quedó protegido como borrador en el servidor Coolify: ' + ghErr.message,
          savedDraftLocally: true,
          draftFile: path.basename(draftFile)
        });
      }
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: e.message });
    }
  }

  // Eliminar sermón y actualizar _index.json
  if ((pathname === '/api/sermones/item' || pathname === '/api/sermones') && req.method === 'DELETE') {
    if (!ghCfg.token) return sendJson(res, 400, { ok: false, error: 'Falta GITHUB_TOKEN para eliminar sermones.' });
    try {
      let targetPath = String(urlObj.searchParams.get('path') || '').trim();
      const idParam = String(urlObj.searchParams.get('id') || '').trim();
      if (!targetPath && idParam) {
        const { index } = await readSermonsIndex(ghCfg, false);
        const found = (index.items || []).find(it => it.id === idParam);
        if (found && found.path) targetPath = found.path;
      }
      if (!isValidGithubJsonPathInFolder(targetPath, ghCfg.sermonsFolder) || targetPath.endsWith('/_index.json')) {
        return sendJson(res, 400, { ok: false, error: 'Ruta de sermón no permitida para eliminación.' });
      }
      const resDel = await enqueueGithubWrite(`sermons:${ghCfg.repo}:${ghCfg.branch}`, async () => {
        const delInfo = await githubDeleteJsonFile(ghCfg, targetPath, `Eliminar sermón: ${targetPath}`);
        const idxRes = await readSermonsIndex(ghCfg, true);
        const filtered = (idxRes.index.items || []).filter(it => it.path !== targetPath && (!idParam || it.id !== idParam));
        const nextIndex = {
          schemaVersion: 'ebi-sermons-index-v1',
          items: filtered,
          series: collectSeriesSummary(filtered),
          updatedAt: new Date().toISOString()
        };
        const indexPath = `${ghCfg.sermonsFolder}/_index.json`;
        await githubPutJsonFile(ghCfg, indexPath, nextIndex, `Actualizar índice de sermones tras eliminar`, idxRes.sha || undefined);
        invalidateRamCache(`sermons_index:${ghCfg.repo}:${ghCfg.branch}:`);
        return { delInfo, remaining: filtered.length };
      });
      return sendJson(res, 200, { ok: true, deleted: targetPath, remaining: resDel.remaining });
    } catch (e) {
      return sendJson(res, e.httpStatus || 500, { ok: false, error: e.message });
    }
  }

  // Plantillas homiléticas (GET / PUT)
  if (pathname === '/api/sermones/templates' && req.method === 'GET') {
    try {
      const tplPath = `${ghCfg.sermonsFolder}/plantillas/_plantillas.json`;
      const r = await githubGetJsonFile(ghCfg, tplPath);
      if (!r.exists || !r.data || !Array.isArray(r.data.templates)) {
        return sendJson(res, 200, { ok: true, templates: DEFAULT_SERMON_TEMPLATES, isDefault: true, path: tplPath });
      }
      return sendJson(res, 200, { ok: true, templates: r.data.templates, isDefault: false, sha: r.sha, path: tplPath });
    } catch (e) {
      return sendJson(res, e.httpStatus || 502, { ok: false, error: 'Error cargando plantillas: ' + e.message });
    }
  }

  if (pathname === '/api/sermones/templates' && req.method === 'PUT') {
    if (!ghCfg.token) return sendJson(res, 400, { ok: false, error: 'Falta GITHUB_TOKEN para guardar plantillas.' });
    try {
      const body = await readJsonBody(req);
      const templates = Array.isArray(body.templates) ? body.templates : [];
      const tplPath = `${ghCfg.sermonsFolder}/plantillas/_plantillas.json`;
      const payload = { schemaVersion: 'ebi-sermon-templates-v1', templates, updatedAt: new Date().toISOString() };
      const putInfo = await enqueueGithubWrite(`templates:${ghCfg.repo}:${ghCfg.branch}`, () =>
        githubPutJsonFile(ghCfg, tplPath, payload, 'Actualizar plantillas de sermones', body.sha || undefined)
      );
      return sendJson(res, 200, { ok: true, templates, sha: putInfo.sha, path: putInfo.path });
    } catch (e) {
      return sendJson(res, e.httpStatus || 400, { ok: false, error: e.message });
    }
  }

  // Borradores locales de seguridad en Coolify (GET / DELETE)
  if (pathname === '/api/sermones/drafts' && req.method === 'GET') {
    const fileParam = String(urlObj.searchParams.get('file') || '').trim();
    if (fileParam) {
      const safeName = path.basename(fileParam);
      const full = path.join(SERMON_DRAFTS_DIR, safeName);
      if (!safeName.endsWith('.json') || !fs.existsSync(full)) {
        return sendJson(res, 404, { ok: false, error: 'Borrador no encontrado.' });
      }
      try {
        const parsed = JSON.parse(fs.readFileSync(full, 'utf8'));
        return sendJson(res, 200, { ok: true, file: safeName, draft: parsed });
      } catch (e) {
        return sendJson(res, 500, { ok: false, error: 'Borrador corrupto: ' + e.message });
      }
    }
    return sendJson(res, 200, { ok: true, drafts: listLocalDraftFiles(SERMON_DRAFTS_DIR) });
  }

  if (pathname === '/api/sermones/drafts' && req.method === 'DELETE') {
    const fileParam = path.basename(String(urlObj.searchParams.get('file') || '').trim());
    if (!fileParam || !fileParam.endsWith('.json')) {
      return sendJson(res, 400, { ok: false, error: 'Nombre de borrador inválido.' });
    }
    removeFileQuietly(path.join(SERMON_DRAFTS_DIR, fileParam));
    return sendJson(res, 200, { ok: true, deleted: fileParam });
  }

  return sendJson(res, 404, { ok: false, error: 'Endpoint de sermones no encontrado.' });
}

// ============================================================================
// ENDPOINTS DE BÓVEDA PASTORAL DE NOTAS (/api/notas/*)
// ============================================================================
async function handleNotesVaultApi(req, res, urlObj) {
  const pathname = urlObj.pathname;
  const authCfg = loadAuthConfig();
  const ghCfg = loadGithubConfig();

  if (!isRequestAuthenticated(req, authCfg)) {
    return sendJson(res, 401, { ok: false, error: 'Acceso restringido. Inicia sesión primero.', loginRequired: true });
  }
  if (!isAdminAuthenticated(req, authCfg)) {
    return sendJson(res, 403, {
      ok: false,
      error: 'La Bóveda de Notas en GitHub es privada del Administrador. Usa el modo local (.json).',
      adminRequired: true
    });
  }

  // Índice ligero de notas
  if (pathname === '/api/notas/index' && req.method === 'GET') {
    try {
      const refresh = urlObj.searchParams.get('refresh') === '1';
      const { index, exists } = await readNotesIndex(ghCfg, refresh);
      return sendJson(res, 200, { ok: true, index, indexExists: exists, folder: ghCfg.notesFolder });
    } catch (e) {
      return sendJson(res, e.httpStatus || 502, { ok: false, error: 'Error leyendo índice de notas: ' + e.message });
    }
  }

  // Leer bóveda completa (con filtros opcionales)
  if (pathname === '/api/notas' && req.method === 'GET') {
    try {
      const refresh = urlObj.searchParams.get('refresh') === '1';
      const { vault, sha, exists } = await readNotesVault(ghCfg, refresh);
      let notes = Array.isArray(vault.notes) ? vault.notes.slice() : [];
      const catF = normalizeSearchText(urlObj.searchParams.get('category') || '');
      const tagF = normalizeSearchText(urlObj.searchParams.get('tag') || '').replace(/^#/, '');
      const strongF = normalizeStrongCode(urlObj.searchParams.get('strong') || '');
      const refF = normalizeSearchText(urlObj.searchParams.get('ref') || '');
      const qF = normalizeSearchText(urlObj.searchParams.get('q') || '');

      if (catF) notes = notes.filter(n => normalizeSearchText(n.category) === catF);
      if (tagF) notes = notes.filter(n => Array.isArray(n.tags) && n.tags.some(t => normalizeSearchText(t) === tagF));
      if (strongF) notes = notes.filter(n => Array.isArray(n.strongs) && n.strongs.some(s => normalizeStrongCode(s) === strongF));
      if (refF) notes = notes.filter(n => Array.isArray(n.refs) && n.refs.some(r => normalizeSearchText(r).includes(refF)));
      if (qF) {
        notes = notes.filter(n => {
          const hay = normalizeSearchText(`${n.title} ${n.body} ${n.authorOrSource} ${(n.tags || []).join(' ')} ${(n.refs || []).join(' ')} ${(n.strongs || []).join(' ')}`);
          return hay.includes(qF);
        });
      }

      return sendJson(res, 200, {
        ok: true,
        vault: {
          schemaVersion: vault.schemaVersion || 'ebi-notes-vault-v1',
          notes,
          totalNotes: notes.length,
          updatedAt: vault.updatedAt || null
        },
        sha,
        vaultExists: exists,
        folder: ghCfg.notesFolder
      });
    } catch (e) {
      return sendJson(res, e.httpStatus || 502, { ok: false, error: 'Error cargando bóveda de notas: ' + e.message });
    }
  }

  // Upsert de una nota individual (POST /api/notas/item o PUT /api/notas/item)
  if (pathname === '/api/notas/item' && (req.method === 'POST' || req.method === 'PUT')) {
    if (!ghCfg.token) return sendJson(res, 400, { ok: false, error: 'Falta GITHUB_TOKEN para guardar notas en GitHub.' });
    try {
      const body = await readJsonBody(req);
      const rawNote = (body && body.note && typeof body.note === 'object') ? body.note : body;
      const normalizedNote = normalizeVaultNote(rawNote);
      const draftFile = path.join(NOTES_DRAFTS_DIR, 'boveda_notas.draft.json');

      const result = await enqueueGithubWrite(`notes:${ghCfg.repo}:${ghCfg.branch}`, async () => {
        const cur = await readNotesVault(ghCfg, true);
        const notes = Array.isArray(cur.vault.notes) ? cur.vault.notes.slice() : [];
        const existingIdx = notes.findIndex(n => n.id === normalizedNote.id);
        if (existingIdx >= 0) {
          normalizedNote.createdAt = notes[existingIdx].createdAt || normalizedNote.createdAt;
          notes[existingIdx] = normalizedNote;
        } else {
          notes.unshift(normalizedNote);
        }
        const nextVault = {
          schemaVersion: 'ebi-notes-vault-v1',
          notes,
          updatedAt: new Date().toISOString()
        };
        const nextIndex = buildNotesIndexFromVault(nextVault);

        // Borrador de seguridad en Coolify antes de GitHub
        writeAtomicJsonFile(draftFile, { _savedAt: new Date().toISOString(), vault: nextVault });

        const vaultPath = `${ghCfg.notesFolder}/boveda_notas.json`;
        const indexPath = `${ghCfg.notesFolder}/_index.json`;
        const putVault = await githubPutJsonFile(ghCfg, vaultPath, nextVault, `Guardar nota en bóveda: ${normalizedNote.title}`, cur.sha || undefined);
        const curIdx = await readNotesIndex(ghCfg, true);
        await githubPutJsonFile(ghCfg, indexPath, nextIndex, `Actualizar índice de bóveda (${nextIndex.totalNotes})`, curIdx.sha || undefined);

        invalidateRamCache(`notes_vault:${ghCfg.repo}:${ghCfg.branch}:`);
        invalidateRamCache(`notes_index:${ghCfg.repo}:${ghCfg.branch}:`);
        removeFileQuietly(draftFile);

        return { note: normalizedNote, totalNotes: notes.length, sha: putVault.sha, index: nextIndex };
      });

      return sendJson(res, 200, { ok: true, note: result.note, totalNotes: result.totalNotes, sha: result.sha, index: result.index });
    } catch (e) {
      return sendJson(res, e.httpStatus || 502, {
        ok: false,
        error: 'No se pudo sincronizar la nota con GitHub (respaldo local guardado si aplicó): ' + e.message,
        savedDraftLocally: fs.existsSync(path.join(NOTES_DRAFTS_DIR, 'boveda_notas.draft.json'))
      });
    }
  }

  // Reemplazar / importar bóveda completa (PUT /api/notas)
  if (pathname === '/api/notas' && req.method === 'PUT') {
    if (!ghCfg.token) return sendJson(res, 400, { ok: false, error: 'Falta GITHUB_TOKEN para sincronizar la bóveda.' });
    try {
      const body = await readJsonBody(req);
      const rawNotes = Array.isArray(body.notes) ? body.notes : (body.vault && Array.isArray(body.vault.notes) ? body.vault.notes : null);
      if (!rawNotes) return sendJson(res, 400, { ok: false, error: 'Formato inválido: se esperaba un arreglo "notes".' });

      const normalizedNotes = rawNotes.map(normalizeVaultNote);
      const nextVault = {
        schemaVersion: 'ebi-notes-vault-v1',
        notes: normalizedNotes,
        updatedAt: new Date().toISOString()
      };
      const nextIndex = buildNotesIndexFromVault(nextVault);
      const draftFile = path.join(NOTES_DRAFTS_DIR, 'boveda_notas.draft.json');
      writeAtomicJsonFile(draftFile, { _savedAt: new Date().toISOString(), vault: nextVault });

      const result = await enqueueGithubWrite(`notes:${ghCfg.repo}:${ghCfg.branch}`, async () => {
        const cur = await readNotesVault(ghCfg, true);
        const vaultPath = `${ghCfg.notesFolder}/boveda_notas.json`;
        const indexPath = `${ghCfg.notesFolder}/_index.json`;
        const putVault = await githubPutJsonFile(ghCfg, vaultPath, nextVault, `Sincronizar bóveda de notas (${normalizedNotes.length})`, cur.sha || undefined);
        const curIdx = await readNotesIndex(ghCfg, true);
        await githubPutJsonFile(ghCfg, indexPath, nextIndex, `Actualizar índice de bóveda (${nextIndex.totalNotes})`, curIdx.sha || undefined);
        invalidateRamCache(`notes_vault:${ghCfg.repo}:${ghCfg.branch}:`);
        invalidateRamCache(`notes_index:${ghCfg.repo}:${ghCfg.branch}:`);
        removeFileQuietly(draftFile);
        return { sha: putVault.sha };
      });

      return sendJson(res, 200, { ok: true, totalNotes: normalizedNotes.length, sha: result.sha, index: nextIndex });
    } catch (e) {
      return sendJson(res, e.httpStatus || 502, { ok: false, error: e.message, savedDraftLocally: true });
    }
  }

  // Eliminar una nota por id
  if (pathname === '/api/notas/item' && req.method === 'DELETE') {
    if (!ghCfg.token) return sendJson(res, 400, { ok: false, error: 'Falta GITHUB_TOKEN para eliminar notas.' });
    const noteId = String(urlObj.searchParams.get('id') || '').trim();
    if (!noteId) return sendJson(res, 400, { ok: false, error: 'Falta parámetro id.' });
    try {
      const result = await enqueueGithubWrite(`notes:${ghCfg.repo}:${ghCfg.branch}`, async () => {
        const cur = await readNotesVault(ghCfg, true);
        const before = Array.isArray(cur.vault.notes) ? cur.vault.notes : [];
        const notes = before.filter(n => n.id !== noteId);
        if (notes.length === before.length) {
          const err = new Error('Nota no encontrada en la bóveda.');
          err.httpStatus = 404;
          throw err;
        }
        const nextVault = { schemaVersion: 'ebi-notes-vault-v1', notes, updatedAt: new Date().toISOString() };
        const nextIndex = buildNotesIndexFromVault(nextVault);
        const vaultPath = `${ghCfg.notesFolder}/boveda_notas.json`;
        const indexPath = `${ghCfg.notesFolder}/_index.json`;
        await githubPutJsonFile(ghCfg, vaultPath, nextVault, `Eliminar nota de bóveda: ${noteId}`, cur.sha || undefined);
        const curIdx = await readNotesIndex(ghCfg, true);
        await githubPutJsonFile(ghCfg, indexPath, nextIndex, `Actualizar índice de bóveda (${nextIndex.totalNotes})`, curIdx.sha || undefined);
        invalidateRamCache(`notes_vault:${ghCfg.repo}:${ghCfg.branch}:`);
        invalidateRamCache(`notes_index:${ghCfg.repo}:${ghCfg.branch}:`);
        return { remaining: notes.length, index: nextIndex };
      });
      return sendJson(res, 200, { ok: true, deleted: noteId, remaining: result.remaining, index: result.index });
    } catch (e) {
      return sendJson(res, e.httpStatus || 500, { ok: false, error: e.message });
    }
  }

  // Recuperar borrador de bóveda en Coolify
  if (pathname === '/api/notas/draft' && req.method === 'GET') {
    const draftFile = path.join(NOTES_DRAFTS_DIR, 'boveda_notas.draft.json');
    if (!fs.existsSync(draftFile)) return sendJson(res, 200, { ok: true, hasDraft: false, draft: null });
    try {
      const parsed = JSON.parse(fs.readFileSync(draftFile, 'utf8'));
      return sendJson(res, 200, { ok: true, hasDraft: true, draft: parsed });
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: 'Error leyendo borrador local de bóveda: ' + e.message });
    }
  }

  return sendJson(res, 404, { ok: false, error: 'Endpoint de bóveda de notas no encontrado.' });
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
    lower.startsWith('/estudios/') ||
    lower === '/sermones' ||
    lower.startsWith('/sermones/') ||
    lower === '/notas' ||
    lower.startsWith('/notas/')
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
ensureDir(SERMON_DRAFTS_DIR);
ensureDir(NOTES_DRAFTS_DIR);
const bootAuth = loadAuthConfig();
const bootGh = loadGithubConfig();

const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  if (urlObj.pathname.startsWith('/api/config/features')) {
    handleFeaturesConfigApi(req, res, urlObj).catch(err => sendJson(res, 500, { ok: false, error: err.message }));
  } else if (urlObj.pathname.startsWith('/api/auth')) {
    handleAuthApi(req, res, urlObj).catch(err => sendJson(res, 500, { ok: false, error: err.message }));
  } else if (urlObj.pathname.startsWith('/api/biblias')) {
    handleBibliasCatalogApi(req, res, urlObj).catch(err => sendJson(res, 500, { ok: false, error: err.message }));
  } else if (urlObj.pathname.startsWith('/api/sermones')) {
    handleSermonsApi(req, res, urlObj).catch(err => sendJson(res, 500, { ok: false, error: err.message }));
  } else if (urlObj.pathname.startsWith('/api/notas')) {
    handleNotesVaultApi(req, res, urlObj).catch(err => sendJson(res, 500, { ok: false, error: err.message }));
  } else if (urlObj.pathname.startsWith('/api/estudios') || urlObj.pathname.startsWith('/api/github')) {
    handleGithubAndStudiesApi(req, res, urlObj).catch(err => sendJson(res, 500, { ok: false, error: err.message }));
  } else {
    serveStatic(req, res, urlObj);
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[EBI Exegesis] Servidor activo en http://${HOST}:${PORT}`);
  console.log(`[EBI Exegesis] GitHub Estudios: ${bootGh.repo}/${bootGh.folder} | Sermones: ${bootGh.sermonsFolder}/ | Notas: ${bootGh.notesFolder}/ (rama: ${bootGh.branch}, token: ${bootGh.token ? 'OK' : 'sin token'})`);
  console.log(`[EBI Exegesis] Contraseña de acceso: ${bootAuth.enabled ? 'ACTIVADA' : 'Desactivada'} | Clave Administrador: ${bootAuth.adminEnabled ? 'ACTIVADA' : 'Desactivada'}`);
});
