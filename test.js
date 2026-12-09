// Prueba de punta a punta: levanta el servidor en un puerto libre y ejercita la API.
// Uso: npm test
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');

const PORT = 3900 + Math.floor(Math.random() * 90);
const BASE = `http://localhost:${PORT}`;
const ARCHIVO = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'preguntas-')), 'respuestas.jsonl');
const K = '?k=talca';
let srv;

function arrancar(extra = {}) {
  return new Promise((resolve, reject) => {
    srv = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: { ...process.env, PORT, ARCHIVO_RESPUESTAS: ARCHIVO, PUBLIC_URL: '', RENDER_EXTERNAL_URL: '', ...extra } });
    srv.stdout.on('data', (d) => { if (String(d).includes('corriendo')) resolve(); });
    srv.stderr.on('data', (d) => process.stderr.write(d));
    srv.on('exit', (c) => reject(new Error('el servidor terminó: ' + c)));
  });
}
function detener() { return new Promise((r) => { srv.removeAllListeners('exit'); srv.on('exit', r); srv.kill(); }); }

async function api(ruta, cuerpo, { cookie, host } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  if (host) headers['X-Forwarded-Host'] = host;
  const r = await fetch(BASE + ruta, cuerpo === undefined ? { headers } : { method: 'POST', headers, body: JSON.stringify(cuerpo) });
  const tipo = r.headers.get('content-type') || '';
  return { status: r.status, headers: r.headers, cuerpo: tipo.includes('json') ? await r.json() : await r.text() };
}
async function cookieNueva() {
  const r = await fetch(BASE + '/');
  return r.headers.get('set-cookie').split(';')[0];
}
// Lee el primer evento SSE que cumpla la condición.
async function esperarEvento(ruta, cond, ms = 3000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  const r = await fetch(BASE + ruta, { signal: ctrl.signal });
  const lector = r.body.getReader();
  let buf = '';
  try {
    for (;;) {
      const { value, done } = await lector.read();
      if (done) break;
      buf += Buffer.from(value).toString();
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const bloque = buf.slice(0, i); buf = buf.slice(i + 2);
        const linea = bloque.split('\n').find((l) => l.startsWith('data: '));
        if (linea) { const d = JSON.parse(linea.slice(6)); if (cond(d)) return d; }
      }
    }
  } finally { clearTimeout(t); ctrl.abort(); }
  throw new Error('no llegó el evento esperado');
}

const pruebas = [];
const prueba = (n, f) => pruebas.push([n, f]);

prueba('las páginas cargan', async () => {
  assert.equal((await api('/')).status, 200);
  assert.equal((await api('/pantalla')).status, 200);
  assert.equal((await api('/admin')).status, 403);
  assert.equal((await api('/admin?k=mala')).status, 403);
  assert.equal((await api('/admin' + K)).status, 200);
  assert.equal((await api('/audiencia.js')).status, 200);
  assert.equal((await api('/../server.js')).status, 404);
});

prueba('sin pregunta activa no se aceptan respuestas', async () => {
  const r = await api('/api/responder', { p: 0, texto: 'hola' }, { cookie: await cookieNueva() });
  assert.equal(r.status, 409);
});

prueba('admin requiere clave', async () => {
  assert.equal((await api('/api/admin/activar', { p: 0 })).status, 403);
  assert.equal((await api('/api/admin/exportar')).status, 403);
});

prueba('activar pregunta 1 llega por SSE a la audiencia', async () => {
  const ev = esperarEvento('/eventos', (d) => d.activa === 0);
  assert.equal((await api('/api/admin/activar' + K, { p: 0 })).status, 200);
  const d = await ev;
  assert.equal(d.pregunta.n, 1);
  assert.match(d.pregunta.texto, /aprendiste algo haciéndolo/);
  assert.equal(d.todas, undefined, 'la vista pública no debe traer datos de admin');
});

prueba('una respuesta aparece en la pantalla, recortada a 140 y como texto', async () => {
  const c = await cookieNueva();
  const ev = esperarEvento('/eventos', (d) => d.respuestas.length === 1);
  const largo = '<img src=x onerror=alert(1)> ' + 'a'.repeat(200);
  const r = await api('/api/responder', { p: 0, texto: largo }, { cookie: c });
  assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
  const d = await ev;
  assert.equal(d.respuestas[0].texto.length, 140);
  assert.ok(d.respuestas[0].texto.startsWith('<img'), 'se guarda tal cual; el navegador lo pinta con textContent');
});

prueba('límite de una respuesta cada 5 s por dispositivo', async () => {
  const c = await cookieNueva();
  assert.equal((await api('/api/responder', { p: 0, texto: 'uno' }, { cookie: c })).status, 200);
  const r = await api('/api/responder', { p: 0, texto: 'dos' }, { cookie: c });
  assert.equal(r.status, 429);
  assert.match(r.cuerpo.error, /Espera \d s/);
  // Otro dispositivo sí puede.
  assert.equal((await api('/api/responder', { p: 0, texto: 'tres' }, { cookie: await cookieNueva() })).status, 200);
});

prueba('respuesta vacía o a la pregunta equivocada se rechaza', async () => {
  assert.equal((await api('/api/responder', { p: 0, texto: '   ' }, { cookie: await cookieNueva() })).status, 400);
  assert.equal((await api('/api/responder', { p: 2, texto: 'x' }, { cookie: await cookieNueva() })).status, 409);
});

prueba('pregunta 3: SÍ / NO con contador', async () => {
  await api('/api/admin/activar' + K, { p: 2 });
  assert.equal((await api('/api/responder', { p: 2, texto: 'razón' }, { cookie: await cookieNueva() })).status, 400, 'sin voto');
  for (const voto of ['si', 'si', 'no']) {
    assert.equal((await api('/api/responder', { p: 2, voto, texto: 'porque sí' }, { cookie: await cookieNueva() })).status, 200);
  }
  assert.equal((await api('/api/responder', { p: 2, voto: 'si' }, { cookie: await cookieNueva() })).status, 200, 'razón opcional');
  const d = await esperarEvento('/eventos', () => true);
  assert.deepEqual(d.conteo, { si: 3, no: 1 });
  assert.equal(d.respuestas.length, 4, 'solo las de la pregunta activa');
});

prueba('ocultar quita la respuesta de la pantalla y del contador', async () => {
  const adm = await esperarEvento('/eventos' + K, () => true);
  const unSi = adm.todas.find((r) => r.p === 2 && r.voto === 'si');
  await api('/api/admin/ocultar' + K, { id: unSi.id });
  let d = await esperarEvento('/eventos', () => true);
  assert.deepEqual(d.conteo, { si: 2, no: 1 });
  assert.ok(!d.respuestas.some((r) => r.id === unSi.id));
  await api('/api/admin/mostrar' + K, { id: unSi.id });
  d = await esperarEvento('/eventos', () => true);
  assert.deepEqual(d.conteo, { si: 3, no: 1 });
});

prueba('exportar CSV y JSON', async () => {
  const csv = await api('/api/admin/exportar' + K + '&formato=csv');
  assert.equal(csv.status, 200);
  assert.match(csv.headers.get('content-disposition'), /attachment; filename="respuestas-.*\.csv"/);
  assert.equal(csv.cuerpo.trim().split('\n').length, 1 + 7);
  const json = await api('/api/admin/exportar' + K);
  assert.equal(json.cuerpo.respuestas.length, 7);
});

prueba('QR en SVG; la visita por el túnel fija la URL pública', async () => {
  let r = await api('/destino');
  assert.equal(r.cuerpo.destino, `http://localhost:${PORT}/`);
  await api('/', undefined, { host: 'prueba-uno-dos.trycloudflare.com' });
  r = await api('/destino');
  assert.equal(r.cuerpo.destino, 'https://prueba-uno-dos.trycloudflare.com/');
  const qr = await fetch(BASE + '/qr');
  assert.equal(qr.headers.get('content-type'), 'image/svg+xml');
  assert.match(await qr.text(), /^<svg/);
  r = await api('/destino?red=local');
  assert.match(r.cuerpo.destino, new RegExp(`^http://[\\d.]+|localhost:${PORT}/$`));
});

prueba('en Render el QR usa RENDER_EXTERNAL_URL', async () => {
  await detener();
  await arrancar({ RENDER_EXTERNAL_URL: 'https://preguntas-talca.onrender.com' });
  const r = await api('/destino');
  assert.equal(r.cuerpo.destino, 'https://preguntas-talca.onrender.com/');
});

prueba('reinicio: las respuestas se recuperan desde respuestas.jsonl', async () => {
  await detener();
  await arrancar();
  const d = await esperarEvento('/eventos' + K, () => true);
  assert.equal(d.activa, 2);
  assert.equal(d.todas.length, 7);
});

prueba('borrar todo limpia la pantalla pero conserva el archivo', async () => {
  await api('/api/admin/borrar' + K, {});
  const d = await esperarEvento('/eventos' + K, () => true);
  assert.equal(d.todas.length, 0);
  assert.ok(fs.readFileSync(ARCHIVO, 'utf8').split('\n').filter((l) => l.includes('"respuesta"')).length >= 7);
});

prueba('el celular recibe solo la pregunta, sin la lista de respuestas', async () => {
  await api('/api/admin/activar' + K, { p: 1 });
  await api('/api/responder', { p: 1, texto: 'hola' }, { cookie: await cookieNueva() });
  const d = await esperarEvento('/eventos?vista=celular', (x) => x.activa === 1);
  assert.equal(d.pregunta.n, 2);
  assert.equal(d.respuestas, undefined);
  assert.equal(d.conteo, undefined);
});

prueba('con más de 60 respuestas, la pantalla muestra el total real', async () => {
  await api('/api/admin/borrar' + K, {});
  await api('/api/admin/activar' + K, { p: 3 });
  for (let i = 0; i < 65; i++) {
    const r = await api('/api/responder', { p: 3, texto: 'respuesta ' + i }, { cookie: await cookieNueva() });
    assert.equal(r.status, 200);
  }
  const d = await esperarEvento('/eventos', (x) => x.cantidad === 65);
  assert.equal(d.respuestas.length, 60, 'la lista se recorta, el total no');
  assert.equal(d.respuestas.at(-1).texto, 'respuesta 64');
});

(async () => {
  await arrancar();
  let fallas = 0;
  for (const [nombre, f] of pruebas) {
    try { await f(); console.log('  ✓ ' + nombre); }
    catch (e) { fallas++; console.log('  ✗ ' + nombre + '\n    ' + e.message); }
  }
  await detener();
  console.log(fallas ? `\n${fallas} prueba(s) fallaron` : `\nTodas las pruebas pasaron (${pruebas.length})`);
  process.exit(fallas ? 1 : 0);
})();
