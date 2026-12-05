// ============================================================================
// SERVIDOR LIGERO PARA CONTABO / COOLIFY (https://ebi.fundamentados.org) Y LOCAL
// Node.js puro (cero dependencias npm).
//  - Autenticación real con contraseña (hash scrypt + cookies HttpOnly firmadas),
//    editable desde ⚙️ Configuración -> 🔐 Acceso y Contraseña, persistente en
//    /app/estudios/.auth.json (y contraseña inicial opcional vía EBI_ACCESS_PASSWORD).
//  - API REST /api/estudios persistiendo cada estudio en ./estudios/ (volumen Coolify).
// ============================================================================
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { URL } = require('url');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const ROOT_DIR = path.resolve(__dirname);
const STUDIES_DIR = path.resolve(process.env.EBI_STUDIES_DIR || path.join(ROOT_DIR, 'estudios'));
const AUTH_FILE = path.join(STUDIES_DIR, '.auth.json');
const INIT_ACCESS_PASSWORD = (process.env.EBI_ACCESS_PASSWORD || '').trim();
const SERVER_PIN = (process.env.EBI_STUDIES_PIN || '').trim();
const MAX_BODY_BYTES = 16 * 1024 * 1024; // 16 MB
const SESSION_COOKIE = 'ebi_session';

const ALLOWED_MODULES = new Set(['packs', 'markup', 'phrasing', 'arcing', 'diagramming', 'pizarra']);
const loginAttempts = new Map(); // ip -> { count, resetAt }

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

function initStudiesDirs() {
  ensureDir(STUDIES_DIR);
  ALLOWED_MODULES.forEach(m => ensureDir(path.join(STUDIES_DIR, m)));
}

// ============================================================================
// AUTENTICACIÓN SCRYPT + COOKIES HTTPONLY FIRMADAS (PERSISTENTE EN .auth.json)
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
  initStudiesDirs();
  if (fs.existsSync(AUTH_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8'));
      if (parsed && typeof parsed.enabled === 'boolean' && parsed.secret) return parsed;
    } catch (e) {}
  }
  const secret = crypto.randomBytes(32).toString('hex');
  if (INIT_ACCESS_PASSWORD) {
    const h = hashPasswordScrypt(INIT_ACCESS_PASSWORD);
    const cfg = { enabled: true, salt: h.salt, hash: h.hash, secret, epoch: 1, updatedAt: Date.now() };
    fs.writeFileSync(AUTH_FILE, JSON.stringify(cfg, null, 2), 'utf8');
    return cfg;
  }
  return { enabled: false, salt: '', hash: '', secret, epoch: 1, updatedAt: 0 };
}

function saveAuthConfig(cfg) {
  initStudiesDirs();
  fs.writeFileSync(AUTH_FILE, JSON.stringify(cfg, null, 2), 'utf8');
}

function parseCookies(req) {
  const out = {};
  const raw = String(req.headers.cookie || '');
  raw.split(';').forEach(part => {
    const idx = part.indexOf('=');
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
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
  const cookies = parseCookies(req);
  const tok = cookies[SESSION_COOKIE];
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
  } catch (e) {
    return false;
  }
}

function buildCookieHeader(req, token, remember) {
  const isHttps = String(req.headers['x-forwarded-proto'] || '').includes('https');
  const attrs = [`${SESSION_COOKIE}=${encodeURIComponent(token)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax'];
  if (remember) attrs.push('Max-Age=2592000'); // 30 días
  if (isHttps) attrs.push('Secure');
  return attrs.join('; ');
}

function buildClearCookieHeader(req) {
  const isHttps = String(req.headers['x-forwarded-proto'] || '').includes('https');
  const attrs = [`${SESSION_COOKIE}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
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
  if (!rec || now > rec.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 60000 });
  } else {
    rec.count += 1;
    rec.resetAt = now + 60000;
  }
}

function clearLoginAttempts(ip) {
  loginAttempts.delete(ip);
}

// ============================================================================
// UTILIDADES HTTP Y ESTUDIOS
// ============================================================================
function sanitizeId(raw) {
  return String(raw || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80) || ('est_' + Date.now());
}

function sendJson(res, status, obj, extraHeaders) {
  const body = JSON.stringify(obj);
  res.writeHead(status, Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  }, extraHeaders || {}));
  res.end(body);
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
      } catch (e) {
        reject(new Error('JSON inválido en el cuerpo de la petición.'));
      }
    });
    req.on('error', reject);
  });
}

function checkWritePin(req, res) {
  if (!SERVER_PIN) return true;
  const provided = String(req.headers['x-ebi-pin'] || '').trim();
  if (provided === SERVER_PIN) return true;
  sendJson(res, 401, { ok: false, error: 'PIN requerido o incorrecto para guardar/borrar estudios.', authRequired: true });
  return false;
}

function listStudies(moduleFilter) {
  initStudiesDirs();
  const mods = (!moduleFilter || moduleFilter === 'all')
    ? Array.from(ALLOWED_MODULES)
    : (ALLOWED_MODULES.has(moduleFilter) ? [moduleFilter] : []);
  const items = [];
  mods.forEach(mod => {
    const dir = path.join(STUDIES_DIR, mod);
    if (!fs.existsSync(dir)) return;
    fs.readdirSync(dir).forEach(fn => {
      if (!fn.endsWith('.json')) return;
      const fp = path.join(dir, fn);
      try {
        const stat = fs.statSync(fp);
        const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
        items.push({
          id: parsed.id || fn.replace(/\.json$/i, ''),
          module: mod,
          title: parsed.title || parsed.passageRef || fn.replace(/\.json$/i, ''),
          passageRef: parsed.passageRef || '',
          savedAt: parsed.savedAt || new Date(stat.mtimeMs).toLocaleString(),
          updatedAt: parsed.updatedAt || stat.mtimeMs,
          sizeBytes: stat.size,
          fileName: fn
        });
      } catch (e) {}
    });
  });
  items.sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
  return items;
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
      authenticated: authed
    });
  }

  if (pathname === '/api/auth/login' && req.method === 'POST') {
    const ip = getClientIp(req);
    const rl = checkRateLimit(ip);
    if (rl.blocked) {
      return sendJson(res, 429, { ok: false, error: `Demasiados intentos fallidos. Espera ${rl.waitSec} segundos.` });
    }
    try {
      const body = await readJsonBody(req);
      if (!cfg.enabled) {
        return sendJson(res, 200, { ok: true, authenticated: true });
      }
      const pass = String(body.password || '');
      if (!verifyPasswordScrypt(pass, cfg.salt, cfg.hash)) {
        recordFailedLogin(ip);
        return sendJson(res, 401, { ok: false, error: 'Contraseña incorrecta.' });
      }
      clearLoginAttempts(ip);
      const remember = body.remember !== false;
      const token = signSessionToken(cfg, remember ? 86400 * 30 : 86400);
      return sendJson(res, 200, { ok: true, authenticated: true }, { 'Set-Cookie': buildCookieHeader(req, token, remember) });
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: e.message });
    }
  }

  if (pathname === '/api/auth/logout' && req.method === 'POST') {
    return sendJson(res, 200, { ok: true, authenticated: false }, { 'Set-Cookie': buildClearCookieHeader(req) });
  }

  if (pathname === '/api/auth/change-password' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      if (cfg.enabled) {
        if (!isRequestAuthenticated(req, cfg)) {
          return sendJson(res, 401, { ok: false, error: 'Debes iniciar sesión primero para cambiar la contraseña.' });
        }
        const curPass = String(body.currentPassword || '');
        if (!verifyPasswordScrypt(curPass, cfg.salt, cfg.hash)) {
          return sendJson(res, 401, { ok: false, error: 'La contraseña actual no es correcta.' });
        }
      }

      if (body.disable === true) {
        cfg.enabled = false;
        cfg.salt = '';
        cfg.hash = '';
        cfg.epoch = (Number(cfg.epoch) || 1) + 1;
        cfg.updatedAt = Date.now();
        saveAuthConfig(cfg);
        return sendJson(res, 200, { ok: true, enabled: false, authenticated: true }, { 'Set-Cookie': buildClearCookieHeader(req) });
      }

      const newPass = String(body.newPassword || '').trim();
      if (newPass.length < 4) {
        return sendJson(res, 400, { ok: false, error: 'La nueva contraseña debe tener al menos 4 caracteres.' });
      }
      const h = hashPasswordScrypt(newPass);
      cfg.enabled = true;
      cfg.salt = h.salt;
      cfg.hash = h.hash;
      cfg.epoch = (Number(cfg.epoch) || 1) + 1; // Invalida sesiones previas en otros navegadores
      cfg.updatedAt = Date.now();
      saveAuthConfig(cfg);

      const token = signSessionToken(cfg, 86400 * 30);
      return sendJson(res, 200, { ok: true, enabled: true, authenticated: true }, { 'Set-Cookie': buildCookieHeader(req, token, true) });
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: e.message });
    }
  }

  return sendJson(res, 404, { ok: false, error: 'Endpoint de autenticación no encontrado.' });
}

// ============================================================================
// ENDPOINTS DE ESTUDIOS (/api/estudios/*) — PROTEGIDOS POR SESIÓN SI HAY CLAVE
// ============================================================================
async function handleStudiesApi(req, res, urlObj) {
  const pathname = urlObj.pathname;
  const cfg = loadAuthConfig();

  if (pathname === '/api/estudios/health' && req.method === 'GET') {
    const authed = isRequestAuthenticated(req, cfg);
    return sendJson(res, 200, {
      ok: true,
      mode: 'server',
      authRequired: Boolean(SERVER_PIN),
      accessProtected: Boolean(cfg.enabled),
      authenticated: authed,
      studiesCount: authed ? listStudies('all').length : 0
    });
  }

  if (!isRequestAuthenticated(req, cfg)) {
    return sendJson(res, 401, { ok: false, error: 'Acceso restringido. Inicia sesión con tu contraseña.', loginRequired: true });
  }

  if (pathname === '/api/estudios' && req.method === 'GET') {
    const mod = urlObj.searchParams.get('module') || 'all';
    const items = listStudies(mod);
    return sendJson(res, 200, { ok: true, items, authRequired: Boolean(SERVER_PIN) });
  }

  if (pathname === '/api/estudios/item' && req.method === 'GET') {
    const mod = urlObj.searchParams.get('module') || '';
    const id = sanitizeId(urlObj.searchParams.get('id') || '');
    if (!ALLOWED_MODULES.has(mod)) return sendJson(res, 400, { ok: false, error: 'Módulo inválido.' });
    const fp = path.join(STUDIES_DIR, mod, `${id}.json`);
    if (!fp.startsWith(STUDIES_DIR) || !fs.existsSync(fp)) {
      return sendJson(res, 404, { ok: false, error: 'Estudio no encontrado.' });
    }
    try {
      const data = JSON.parse(fs.readFileSync(fp, 'utf8'));
      return sendJson(res, 200, { ok: true, study: data });
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: 'No se pudo leer el archivo JSON.' });
    }
  }

  if (pathname === '/api/estudios' && req.method === 'POST') {
    if (!checkWritePin(req, res)) return;
    try {
      const body = await readJsonBody(req);
      const mod = ALLOWED_MODULES.has(body.module) ? body.module : 'packs';
      const baseSlug = sanitizeId(body.id || `${body.passageRef || body.title || 'estudio'}_${Date.now().toString(36)}`);
      initStudiesDirs();
      const fp = path.join(STUDIES_DIR, mod, `${baseSlug}.json`);
      if (!fp.startsWith(STUDIES_DIR)) return sendJson(res, 400, { ok: false, error: 'Ruta inválida.' });
      const record = {
        id: baseSlug,
        module: mod,
        title: String(body.title || body.passageRef || 'Estudio Bíblico').trim(),
        passageRef: String(body.passageRef || '').trim(),
        savedAt: body.savedAt || new Date().toLocaleString(),
        updatedAt: Date.now(),
        data: body.data || {}
      };
      fs.writeFileSync(fp, JSON.stringify(record, null, 2), 'utf8');
      return sendJson(res, 200, { ok: true, id: baseSlug, module: mod, fileName: `${baseSlug}.json`, item: record });
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: e.message });
    }
  }

  if (pathname === '/api/estudios' && req.method === 'DELETE') {
    if (!checkWritePin(req, res)) return;
    const mod = urlObj.searchParams.get('module') || '';
    const id = sanitizeId(urlObj.searchParams.get('id') || '');
    if (!ALLOWED_MODULES.has(mod)) return sendJson(res, 400, { ok: false, error: 'Módulo inválido.' });
    const fp = path.join(STUDIES_DIR, mod, `${id}.json`);
    if (!fp.startsWith(STUDIES_DIR)) return sendJson(res, 400, { ok: false, error: 'Ruta inválida.' });
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
    return sendJson(res, 200, { ok: true, deleted: id });
  }

  return sendJson(res, 404, { ok: false, error: 'Endpoint no encontrado.' });
}

function serveStatic(req, res, urlObj) {
  let reqPath;
  try {
    reqPath = decodeURIComponent(urlObj.pathname);
  } catch (e) {
    res.writeHead(400); res.end('Bad Request'); return;
  }
  if (reqPath === '/' || reqPath === '') reqPath = '/index.html';

  // Bloquear archivos internos del servidor, docker, ocultos y carpeta privada /estudios/
  const lower = reqPath.toLowerCase();
  if (
    lower === '/server.js' ||
    lower === '/dockerfile' ||
    lower.startsWith('/.') ||
    lower.includes('/.') ||
    lower === '/estudios' ||
    lower.startsWith('/estudios/')
  ) {
    res.writeHead(403); res.end('Forbidden'); return;
  }

  const fullPath = path.resolve(ROOT_DIR, '.' + reqPath);
  if (!fullPath.startsWith(ROOT_DIR)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }

  fs.stat(fullPath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': mime,
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600'
    });
    fs.createReadStream(fullPath).pipe(res);
  });
}

initStudiesDirs();
const bootCfg = loadAuthConfig();

const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  if (urlObj.pathname.startsWith('/api/auth')) {
    handleAuthApi(req, res, urlObj).catch(err => sendJson(res, 500, { ok: false, error: err.message }));
  } else if (urlObj.pathname.startsWith('/api/estudios')) {
    handleStudiesApi(req, res, urlObj).catch(err => sendJson(res, 500, { ok: false, error: err.message }));
  } else {
    serveStatic(req, res, urlObj);
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[EBI Exegesis] Servidor activo en http://${HOST}:${PORT}`);
  console.log(`[EBI Exegesis] Carpeta de estudios: ${STUDIES_DIR}`);
  console.log(`[EBI Exegesis] Contraseña de acceso: ${bootCfg.enabled ? 'ACTIVADA (scrypt)' : 'Desactivada (configurable en ⚙️ Configuración)'}`);
});
