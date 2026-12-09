(() => {
  const $ = (id) => document.getElementById(id);
  // ?red=local muestra el QR con la IP del notebook (plan sin internet).
  const red = new URLSearchParams(location.search).get('red') === 'local' ? 'local' : '';
  const sufijo = red ? '?red=local' : '';
  let ultimaUrl = null, activa = undefined, vistas = new Set();

  async function refrescarQR(urlPublica) {
    if (urlPublica === ultimaUrl) return;
    ultimaUrl = urlPublica;
    $('qr').src = '/qr' + sufijo + (sufijo ? '&' : '?') + 'v=' + Date.now();
    try {
      const { destino } = await (await fetch('/destino' + sufijo)).json();
      // Aviso si el QR apunta a localhost: desde otro celular no funcionaría.
      const local = /\/\/(localhost|127\.)/.test(destino);
      $('url').classList.toggle('alerta', local);
      $('url').textContent = local ? '⚠ El QR apunta a este notebook. Pega la URL del túnel en /admin.' : destino.replace(/\/$/, '');
    } catch { /* se reintenta con el próximo evento */ }
  }

  function tarjeta(r) {
    const div = document.createElement('div');
    div.className = 'tarjeta' + (r.voto ? ' ' + r.voto : '');
    if (r.voto) {
      const v = document.createElement('span');
      v.className = 'voto';
      v.textContent = r.voto === 'si' ? 'SÍ' : 'NO';
      div.appendChild(v);
    }
    div.appendChild(document.createTextNode(r.texto || ''));
    return div;
  }

  function pintar(e) {
    refrescarQR(e.urlPublica || '');
    const p = e.pregunta;
    $('portada').classList.toggle('oculto', !!p);
    $('vivo').classList.toggle('oculto', !p);
    const n = e.cantidad || 0;
    $('total').textContent = p && n ? n + (n === 1 ? ' respuesta' : ' respuestas') : '';
    if (!p) { activa = null; return; }

    if (e.activa !== activa) {
      activa = e.activa;
      vistas = new Set();
      cache.clear();
      $('tarjetas').replaceChildren();
      $('num').textContent = 'Pregunta ' + p.n;
      $('pregunta').textContent = p.texto;
    }

    $('marcador').classList.toggle('oculto', p.tipo !== 'sino');
    if (p.tipo === 'sino') {
      const { si, no } = e.conteo;
      $('si').textContent = si;
      $('no').textContent = no;
      $('barra').style.width = (si + no ? (100 * si) / (si + no) : 50) + '%';
    }

    // Más nuevas primero. Solo se animan las que no estaban.
    // Los votos sin razón suman al contador, pero no ocupan tarjeta.
    lista = e.respuestas.filter((r) => r.texto).reverse();
    const ids = new Set(lista.map((r) => r.id));
    for (const id of [...cache.keys()]) if (!ids.has(id)) cache.delete(id);
    for (const r of lista) {
      if (cache.has(r.id)) { cache.get(r.id).style.animation = 'none'; continue; }
      const t = tarjeta(r);
      if (vistas.size === 0 && ids.size > 1) t.style.animation = 'none';
      cache.set(r.id, t);
    }
    acomodar();
    vistas = ids;
    $('vacio').classList.toggle('oculto', e.respuestas.length > 0);
  }

  // Muro tipo masonry: cada tarjeta, de la más nueva a la más antigua, va a la columna
  // más corta. Las que no caben completas no se muestran (la siguiente puede caber).
  let lista = [];
  const cache = new Map(); // id -> tarjeta, para no recrearlas ni repetir la animación
  function acomodar() {
    const cont = $('tarjetas');
    const densa = lista.length > 6;
    cont.classList.toggle('densa', densa);
    const n = innerWidth < 900 ? 1 : densa ? 3 : 2;
    const cols = Array.from({ length: n }, () => { const c = document.createElement('div'); c.className = 'col'; return c; });
    cont.replaceChildren(...cols);
    const alto = cont.clientHeight;
    for (const r of lista) {
      const t = cache.get(r.id);
      const col = cols.reduce((a, b) => (b.offsetHeight < a.offsetHeight ? b : a));
      col.appendChild(t);
      if (col.offsetHeight > alto) t.remove();
    }
  }
  window.addEventListener('resize', acomodar);

  const fuente = new EventSource('/eventos');
  fuente.onmessage = (ev) => pintar(JSON.parse(ev.data));
})();
