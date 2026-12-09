// Preguntas en vivo para la charla de Talca.
// Un solo servidor Node (18+), sin base de datos. Ver README.md.

// ── Preguntas: edítalas aquí ────────────────────────────────────────────────
// tipo "texto": respuesta libre. tipo "sino": SÍ / NO + razón corta.
const PREGUNTAS = [
  { tipo: 'texto', texto: '¿Cuándo fue la última vez que aprendiste algo haciéndolo?' },
  { tipo: 'texto', texto: '¿Qué evidencia tienes de que tus estudiantes están aprendiendo?' },
  { tipo: 'sino', texto: '¿Dónde sí y dónde no dejarías que una IA acompañe a tus estudiantes?' },
  { tipo: 'texto', texto: '¿Qué vas a probar la próxima semana en tu clase?' },
];

const PORT = Number(process.env.PORT) || 3000;
const CLAVE_ADMIN = process.env.ADMIN_KEY || 'talca';
const MAX_CARACTERES = 140;
const ESPERA_MS = 5000; // una respuesta cada 5 s por dispositivo
const ARCHIVO = process.env.ARCHIVO_RESPUESTAS || 'respuestas.jsonl';
// ────────────────────────────────────────────────────────────────────────────

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const QRCode = require('qrcode');

const PUBLIC = path.join(__dirname, 'public');
const RUTA_ARCHIVO = path.resolve(__dirname, ARCHIVO);

// ── Estado en memoria, reconstruido desde respuestas.jsonl al arrancar ──────
// En Render, RENDER_EXTERNAL_URL trae la dirección pública del servicio.
const estado = { activa: null, respuestas: [], urlPublica: process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || '' };

function aplicar(ev) {
  switch (ev.tipo) {
    case 'respuesta': estado.respuestas.push({ id: ev.id, p: ev.p, texto: ev.texto, voto: ev.voto || null, t: ev.t, oculta: false }); break;
    case 'ocultar': case 'mostrar': {
      const r = estado.respuestas.find((x) => x.id === ev.id);
      if (r) r.oculta = ev.tipo === 'ocultar';
      break;
    }
    case 'activar': estado.activa = ev.p; break;
    case 'borrar': estado.respuestas = []; break;
  }
}

function registrar(ev) {
  ev.t = ev.t || new Date().toISOString();
  aplicar(ev);
  fs.appendFileSync(RUTA_ARCHIVO, JSON.stringify(ev) + '\n');
}

if (fs.existsSync(RUTA_ARCHIVO)) {
  for (const linea of fs.readFileSync(RUTA_ARCHIVO, 'utf8').split('\n')) {
    if (!linea.trim()) continue;
    try { aplicar(JSON.parse(linea)); } catch { /* línea dañada: se ignora */ }
  }
}

// ── Server-Sent Events ──────────────────────────────────────────────────────
const clientes = new Set(); // { res, admin }

// Lo mínimo para el celular de la audiencia: solo la pregunta activa, sin respuestas.
function vistaCelular() {
  return {
    activa: estado.activa,
    pregunta: estado.activa === null ? null : { n: estado.activa + 1, ...PREGUNTAS[estado.activa] },
    total: PREGUNTAS.length,
  };
}
// Para el proyector: además, las últimas respuestas visibles y los totales.
function vistaPublica() {
  const visibles = estado.respuestas.filter((r) => !r.oculta && r.p === estado.activa);
  return {
    ...vistaCelular(),
    respuestas: visibles.slice(-60),
    cantidad: visibles.length,
    conteo: conteo(estado.activa),
    urlPublica: estado.urlPublica,
  };
}
function conteo(p) {
  const c = { si: 0, no: 0 };
  for (const r of estado.respuestas) if (r.p === p && !r.oculta && r.voto) c[r.voto]++;
  return c;
}
function vistaAdmin() {
  return { ...vistaPublica(), todas: estado.respuestas, preguntas: PREGUNTAS, urlPublica: estado.urlPublica };
}
// En una ráfaga de respuestas, agrupa los envíos: como máximo uno cada 250 ms.
// El celular solo recibe algo cuando cambia la pregunta activa.
const INTERVALO_MS = 250;
let pendiente = null, ultimoEnvioMs = 0, ultimoCelular = '';
function difundir() {
  if (pendiente) return;
  const falta = Math.max(0, ultimoEnvioMs + INTERVALO_MS - Date.now());
  pendiente = setTimeout(enviarATodos, falta);
}
function enviarATodos() {
  pendiente = null;
  ultimoEnvioMs = Date.now();
  const cel = 'data: ' + JSON.stringify(vistaCelular()) + '\n\n';
  const pub = 'data: ' + JSON.stringify(vistaPublica()) + '\n\n';
  const adm = 'data: ' + JSON.stringify(vistaAdmin()) + '\n\n';
  const celularCambio = cel !== ultimoCelular;
  ultimoCelular = cel;
  for (const c of clientes) {
    if (c.vista === 'admin') c.res.write(adm);
    else if (c.vista === 'pantalla') c.res.write(pub);
    else if (celularCambio) c.res.write(cel);
  }
}
setInterval(() => { for (const c of clientes) c.res.write(': ping\n\n'); }, 20000);

// ── Utilidades ──────────────────────────────────────────────────────────────
function enviarJSON(res, codigo, obj) {
  res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}
function leerCuerpo(req) {
  return new Promise((resolve, reject) => {
    let datos = '';
    req.on('data', (c) => { datos += c; if (datos.length > 4096) { reject(new Error('muy grande')); req.destroy(); } });
    req.on('end', () => { try { resolve(datos ? JSON.parse(datos) : {}); } catch { reject(new Error('JSON inválido')); } });
    req.on('error', reject);
  });
}
function limpiar(s) {
  // Solo texto plano: sin caracteres de control; el navegador lo muestra con textContent.
  return String(s || '').replace(/[\u0000-\u001f\u007f​-‏‪-‮]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_CARACTERES);
}
function cookies(req) {
  const out = {};
  for (const par of (req.headers.cookie || '').split(';')) {
    const i = par.indexOf('=');
    if (i > 0) out[par.slice(0, i).trim()] = decodeURIComponent(par.slice(i + 1).trim());
  }
  return out;
}
function esAdmin(url) {
  const k = url.searchParams.get('k') || '';
  const a = Buffer.from(k), b = Buffer.from(CLAVE_ADMIN);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function ipsLocales() {
  const ips = [];
  for (const lista of Object.values(os.networkInterfaces())) {
    for (const i of lista || []) if (i.family === 'IPv4' && !i.internal) ips.push(i.address);
  }
  return ips;
}
function urlDesdePeticion(req) {
  const host = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`;
  const proto = req.headers['x-forwarded-proto'] || (/trycloudflare\.com$/.test(host) ? 'https' : 'http');
  return `${proto}://${host}`;
}

const ultimoEnvio = new Map(); // dispositivo -> ms

const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml' };
function servirArchivo(res, nombre) {
  const ruta = path.join(PUBLIC, nombre);
  fs.readFile(ruta, (err, datos) => {
    if (err) { res.writeHead(404); return res.end('No encontrado'); }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(ruta)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(datos);
  });
}

// ── Rutas ───────────────────────────────────────────────────────────────────
const servidor = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const ruta = url.pathname;
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'");

  // La primera visita por el túnel fija la URL pública del QR, si nadie la puso.
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
  if (!estado.urlPublica && /^[a-z0-9-]+\.trycloudflare\.com$/i.test(host)) {
    estado.urlPublica = `https://${host}`;
    setImmediate(difundir);
  }

  try {
    if (req.method === 'GET' && ruta === '/') {
      // Identificador anónimo del dispositivo, solo para el límite de 5 s.
      if (!cookies(req).dispositivo) {
        res.setHeader('Set-Cookie', `dispositivo=${crypto.randomUUID()}; Path=/; Max-Age=86400; SameSite=Lax; HttpOnly`);
      }
      return servirArchivo(res, 'index.html');
    }
    if (req.method === 'GET' && ruta === '/pantalla') return servirArchivo(res, 'pantalla.html');
    if (req.method === 'GET' && ruta === '/admin') {
      if (!esAdmin(url)) { res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Clave incorrecta'); }
      return servirArchivo(res, 'admin.html');
    }
    if (req.method === 'GET' && /^\/(estilos\.css|[a-z]+\.js)$/.test(ruta)) return servirArchivo(res, ruta.slice(1));

    if (req.method === 'GET' && ruta === '/eventos') {
      const vista = url.searchParams.has('k') && esAdmin(url) ? 'admin'
        : url.searchParams.get('vista') === 'celular' ? 'celular' : 'pantalla';
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.write('retry: 2000\n\n');
      const inicial = vista === 'admin' ? vistaAdmin() : vista === 'celular' ? vistaCelular() : vistaPublica();
      res.write('data: ' + JSON.stringify(inicial) + '\n\n');
      const c = { res, vista };
      clientes.add(c);
      req.on('close', () => clientes.delete(c));
      return;
    }

    // QR en SVG. ?red=local usa la IP del notebook en la red local.
    if (req.method === 'GET' && ruta === '/qr') {
      let destino;
      if (url.searchParams.get('red') === 'local') destino = `http://${ipsLocales()[0] || 'localhost'}:${PORT}/`;
      else destino = (estado.urlPublica || urlDesdePeticion(req)).replace(/\/+$/, '') + '/';
      const svg = await QRCode.toString(destino, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } });
      res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store', 'X-Destino': encodeURI(destino) });
      return res.end(svg);
    }
    if (req.method === 'GET' && ruta === '/destino') {
      const destino = url.searchParams.get('red') === 'local'
        ? `http://${ipsLocales()[0] || 'localhost'}:${PORT}/`
        : (estado.urlPublica || urlDesdePeticion(req)).replace(/\/+$/, '') + '/';
      return enviarJSON(res, 200, { destino });
    }

    if (req.method === 'POST' && ruta === '/api/responder') {
      const cuerpo = await leerCuerpo(req);
      if (estado.activa === null) return enviarJSON(res, 409, { error: 'No hay una pregunta activa ahora.' });
      const p = PREGUNTAS[estado.activa];
      if (Number(cuerpo.p) !== estado.activa) return enviarJSON(res, 409, { error: 'La pregunta cambió. Revisa la nueva.' });

      const disp = cookies(req).dispositivo || req.socket.remoteAddress;
      const ahora = Date.now();
      const falta = ESPERA_MS - (ahora - (ultimoEnvio.get(disp) || 0));
      if (falta > 0) return enviarJSON(res, 429, { error: `Espera ${Math.ceil(falta / 1000)} s para enviar otra.` });

      const texto = limpiar(cuerpo.texto);
      let voto = null;
      if (p.tipo === 'sino') {
        if (cuerpo.voto !== 'si' && cuerpo.voto !== 'no') return enviarJSON(res, 400, { error: 'Elige SÍ o NO.' });
        voto = cuerpo.voto;
      } else if (!texto) {
        return enviarJSON(res, 400, { error: 'Escribe una respuesta.' });
      }

      ultimoEnvio.set(disp, ahora);
      registrar({ tipo: 'respuesta', id: crypto.randomUUID().slice(0, 8), p: estado.activa, texto, voto });
      difundir();
      return enviarJSON(res, 200, { ok: true });
    }

    if (ruta.startsWith('/api/admin/')) {
      if (!esAdmin(url)) return enviarJSON(res, 403, { error: 'Clave incorrecta' });
      const accion = ruta.slice('/api/admin/'.length);

      if (req.method === 'GET' && accion === 'exportar') {
        const formato = url.searchParams.get('formato') === 'csv' ? 'csv' : 'json';
        const fecha = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
        if (formato === 'csv') {
          const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
          const filas = [['pregunta', 'texto_pregunta', 'voto', 'respuesta', 'oculta', 'hora'].join(',')];
          for (const r of estado.respuestas) filas.push([r.p + 1, esc(PREGUNTAS[r.p]?.texto), r.voto || '', esc(r.texto), r.oculta ? 'si' : 'no', r.t].join(','));
          res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="respuestas-${fecha}.csv"` });
          return res.end('﻿' + filas.join('\n'));
        }
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="respuestas-${fecha}.json"` });
        return res.end(JSON.stringify({ preguntas: PREGUNTAS, respuestas: estado.respuestas }, null, 2));
      }

      if (req.method !== 'POST') return enviarJSON(res, 405, { error: 'Método no permitido' });
      const cuerpo = await leerCuerpo(req);
      if (accion === 'activar') {
        const p = cuerpo.p === null ? null : Number(cuerpo.p);
        if (p !== null && !(p >= 0 && p < PREGUNTAS.length)) return enviarJSON(res, 400, { error: 'Pregunta inválida' });
        registrar({ tipo: 'activar', p });
      } else if (accion === 'ocultar' || accion === 'mostrar') {
        registrar({ tipo: accion, id: String(cuerpo.id) });
      } else if (accion === 'borrar') {
        registrar({ tipo: 'borrar' });
      } else if (accion === 'url') {
        const u = String(cuerpo.url || '').trim();
        if (u && !/^https?:\/\/[^\s]+$/.test(u)) return enviarJSON(res, 400, { error: 'URL inválida' });
        estado.urlPublica = u;
      } else {
        return enviarJSON(res, 404, { error: 'Acción desconocida' });
      }
      difundir();
      return enviarJSON(res, 200, { ok: true });
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('No encontrado');
  } catch (err) {
    if (!res.headersSent) enviarJSON(res, 400, { error: err.message || 'Error' });
    else res.end();
  }
});

servidor.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\nEl puerto ${PORT} ya está en uso (¿quedó otro "npm start" abierto?).`);
    console.error(`Ciérralo, o usa otro puerto:  PORT=${PORT + 1} npm start\n`);
    process.exit(1);
  }
  throw err;
});

servidor.listen(PORT, () => {
  console.log(`\nPreguntas en vivo corriendo en el puerto ${PORT}`);
  console.log(`  Audiencia: http://localhost:${PORT}/`);
  console.log(`  Pantalla:  http://localhost:${PORT}/pantalla`);
  console.log(`  Admin:     http://localhost:${PORT}/admin?k=${CLAVE_ADMIN}`);
  for (const ip of ipsLocales()) console.log(`  Red local: http://${ip}:${PORT}/`);
  console.log(`  Respuestas se guardan en ${RUTA_ARCHIVO}\n`);
});
