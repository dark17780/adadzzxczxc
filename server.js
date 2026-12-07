// Servidor de WorldAnti: sirve la web e inicia sesión con Steam (OpenID 2.0). Sin dependencias.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const BASE = (process.env.BASE_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const KEY = process.env.STEAM_API_KEY || '';
const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const STEAM = 'https://steamcommunity.com/openid/login';
const ROOT = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mp4': 'video/mp4', '.png': 'image/png', '.jpg': 'image/jpeg' };
const usedNonces = new Set();

const sign = d => crypto.createHmac('sha256', SECRET).update(d).digest('base64url');
const cookie = (v, age) => `wa=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${BASE.startsWith('https') ? '; Secure' : ''}`;

function readSession(req) {
  const m = /(?:^|;\s*)wa=([\w-]+)\.([\w-]+)/.exec(req.headers.cookie || '');
  if (!m) return null;
  const good = Buffer.from(sign(m[1])), got = Buffer.from(m[2]);
  if (good.length !== got.length || !crypto.timingSafeEqual(good, got)) return null;
  const s = JSON.parse(Buffer.from(m[1], 'base64url'));
  return s.exp > Date.now() ? s : null;
}

async function verifySteam(q) {
  const id = /^https:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/.exec(q.get('openid.claimed_id') || '');
  const signed = (q.get('openid.signed') || '').split(',');
  const nonce = q.get('openid.response_nonce');
  if (!id || q.get('openid.mode') !== 'id_res' || q.get('openid.op_endpoint') !== STEAM) return null;
  if (q.get('openid.return_to') !== `${BASE}/auth/steam/return`) return null;
  if (!['claimed_id', 'return_to', 'response_nonce'].every(f => signed.includes(f))) return null;
  if (!nonce || usedNonces.has(nonce)) return null;
  const body = new URLSearchParams(q);
  body.set('openid.mode', 'check_authentication');
  const text = await (await fetch(STEAM, { method: 'POST', body })).text();
  if (!/is_valid\s*:\s*true/.test(text)) return null;
  usedNonces.add(nonce);
  return id[1];
}

async function steamProfile(id) {
  const user = { id, name: `Jugador ${id.slice(-4)}`, avatar: '', url: `https://steamcommunity.com/profiles/${id}`, hours: null };
  if (!KEY) return user;
  const api = async p => (await fetch(`https://api.steampowered.com/${p}`)).json();
  try {
    const p = (await api(`ISteamUser/GetPlayerSummaries/v2/?key=${KEY}&steamids=${id}`)).response.players[0];
    Object.assign(user, { name: p.personaname, avatar: p.avatarfull });
    const g = (await api(`IPlayerService/GetOwnedGames/v1/?key=${KEY}&steamid=${id}&include_played_free_games=1`)).response.games;
    const l4d2 = g && g.find(x => x.appid === 550);
    if (l4d2) user.hours = Math.round(l4d2.playtime_forever / 60);
  } catch (e) { console.error('No se pudo leer el perfil de Steam:', e.message); }
  return user;
}

const go = (res, to, headers = {}) => { res.writeHead(302, { Location: to, ...headers }); res.end(); };

// El video se envía por partes (necesario en Safari y iPhone)
function sendVideo(req, res, file) {
  fs.stat(file, (err, st) => {
    if (err) { res.writeHead(404); return res.end(); }
    const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
    const start = m ? Number(m[1]) : 0;
    const end = m && m[2] ? Math.min(Number(m[2]), st.size - 1) : st.size - 1;
    if (start > end) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
    const headers = { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 };
    if (m) headers['Content-Range'] = `bytes ${start}-${end}/${st.size}`;
    res.writeHead(m ? 206 : 200, headers);
    fs.createReadStream(file, { start, end }).on('error', () => res.destroy()).pipe(res);
  });
}

// ---- Sala en vivo: chat, jugadores en línea y colas (se guardan en memoria) ----
const MODOS = { '4v4': 8, '5v5': 10, '1v1': 2 };
const MAPAS = ['Dead Center', 'Dark Carnival', 'Swamp Fever', 'Hard Rain', 'The Parish', 'No Mercy'];
const jugadores = new Map(), chat = [], historial = [];
const colas = { '4v4': [], '5v5': [], '1v1': [] }, encontradas = {};

function limpiar() {
  const ahora = Date.now();
  for (const m in MODOS) {
    colas[m] = colas[m].filter(id => ahora - jugadores.get(id).visto < 15000);
    if (encontradas[m] && ahora > encontradas[m].fin) delete encontradas[m];
  }
}

function estado(yo) {
  limpiar();
  const ficha = id => { const j = jugadores.get(id); return { id, name: j.name, avatar: j.avatar, mmr: j.mmr }; };
  const todos = [...jugadores.keys()];
  return {
    yo: ficha(yo),
    online: todos.filter(id => Date.now() - jugadores.get(id).visto < 15000).map(ficha),
    ranking: todos.map(ficha).sort((a, b) => b.mmr - a.mmr),
    chat, historial,
    colas: Object.fromEntries(Object.keys(MODOS).map(m => [m, encontradas[m] ? encontradas[m].jugadores : colas[m].map(ficha)])),
    encontradas: Object.fromEntries(Object.entries(encontradas).map(([m, p]) => [m, p.mapa]))
  };
}

function leerJSON(req) {
  return new Promise((ok, mal) => {
    let d = '';
    req.on('data', c => { d += c; if (d.length > 2000) req.destroy(); });
    req.on('end', () => { try { ok(JSON.parse(d) || {}); } catch (e) { mal(e); } });
    req.on('error', mal);
  });
}

async function api(req, res, ruta, user) {
  const enviar = (codigo, datos) => {
    res.writeHead(codigo, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(datos));
  };
  if (ruta === '/api/me') return enviar(200, { user });
  if (!user) return enviar(401, { error: 'Sin sesión' });
  const j = jugadores.get(user.id) || { mmr: 1000, ultimo: 0 };
  Object.assign(j, { name: user.name, avatar: user.avatar, visto: Date.now() });
  jugadores.set(user.id, j);

  if (req.method === 'POST') {
    if (!(req.headers['content-type'] || '').startsWith('application/json')) return enviar(415, {});
    const body = await leerJSON(req);
    if (ruta === '/api/chat') {
      const texto = String(body.texto || '').trim().slice(0, 200);
      if (texto && Date.now() - j.ultimo > 800) {
        j.ultimo = Date.now();
        chat.push({ name: user.name, avatar: user.avatar, texto, hora: Date.now() });
        if (chat.length > 60) chat.shift();
      }
    } else if (ruta === '/api/cola') {
      limpiar();
      for (const m in MODOS) colas[m] = colas[m].filter(id => id !== user.id);
      const m = body.modo;
      if (Object.hasOwn(MODOS, m) && !encontradas[m]) {
        colas[m].push(user.id);
        if (colas[m].length >= MODOS[m]) {
          const mapa = MAPAS[Math.random() * MAPAS.length | 0];
          encontradas[m] = { mapa, fin: Date.now() + 30000, jugadores: colas[m].map(id => ({ id, ...jugadores.get(id) })).map(({ id, name, avatar, mmr }) => ({ id, name, avatar, mmr })) };
          historial.unshift({ modo: m, mapa, hora: Date.now() });
          historial.splice(10);
          colas[m] = [];
        }
      }
    } else return enviar(404, {});
  }
  enviar(200, estado(user.id));
}

http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, BASE);
    if (u.pathname === '/auth/steam') {
      return go(res, `${STEAM}?` + new URLSearchParams({
        'openid.ns': 'http://specs.openid.net/auth/2.0',
        'openid.mode': 'checkid_setup',
        'openid.return_to': `${BASE}/auth/steam/return`,
        'openid.realm': BASE,
        'openid.identity': 'http://specs.openid.net/auth/2.0/identifier_select',
        'openid.claimed_id': 'http://specs.openid.net/auth/2.0/identifier_select'
      }));
    }
    if (u.pathname === '/auth/steam/return') {
      const id = await verifySteam(u.searchParams);
      if (!id) return go(res, '/index.html?error=1');
      const data = Buffer.from(JSON.stringify({ ...(await steamProfile(id)), exp: Date.now() + 864e5 })).toString('base64url');
      return go(res, '/panel.html', { 'Set-Cookie': cookie(`${data}.${sign(data)}`, 86400) });
    }
    if (u.pathname === '/auth/logout') return go(res, '/index.html', { 'Set-Cookie': cookie('', 0) });
    if (u.pathname === '/api/me') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify({ user: readSession(req) }));
    }
    if (u.pathname.startsWith('/api/')) return api(req, res, u.pathname, readSession(req));
    const file = path.join(ROOT, u.pathname === '/' ? 'index.html' : u.pathname);
    if (!file.startsWith(ROOT + path.sep) || !TYPES[path.extname(file)]) { res.writeHead(404); return res.end('No encontrado'); }
    if (path.extname(file) === '.mp4') return sendVideo(req, res, file);
    fs.readFile(file, (err, data) => {
      res.writeHead(err ? 404 : 200, { 'Content-Type': err ? 'text/plain' : TYPES[path.extname(file)] });
      res.end(err ? 'No encontrado' : data);
    });
  } catch (e) {
    console.error(e);
    res.writeHead(500); res.end('Error del servidor');
  }
}).listen(PORT, () => console.log(`WorldAnti en ${BASE}`));
