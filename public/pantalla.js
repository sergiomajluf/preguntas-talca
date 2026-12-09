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
    const lista = e.respuestas.filter((r) => r.texto).reverse();
    const ids = new Set(lista.map((r) => r.id));
    const cont = $('tarjetas');
    // Con muchas respuestas, tres columnas y letra algo menor para que quepan más.
    cont.classList.toggle('densa', lista.length > 6);
    const hijos = lista.map((r) => {
      const existente = cont.querySelector('[data-id="' + r.id + '"]');
      if (existente) { existente.style.animation = 'none'; return existente; }
      const t = tarjeta(r);
      t.dataset.id = r.id;
      if (vistas.size === 0 && ids.size > 1) t.style.animation = 'none';
      return t;
    });
    cont.replaceChildren(...hijos);
    recortar();
    vistas = ids;
    $('vacio').classList.toggle('oculto', e.respuestas.length > 0);
  }

  // Oculta las tarjetas que no caben completas (las más antiguas, al final).
  // Se saca una a una la primera que no cabe, para que las siguientes ocupen su lugar sin dejar huecos.
  function recortar() {
    const cont = $('tarjetas');
    const limite = cont.getBoundingClientRect().bottom + 1;
    for (const t of cont.children) t.style.display = '';
    for (;;) {
      const sobra = [...cont.children].find((t) => t.style.display !== 'none' && t.getBoundingClientRect().bottom > limite);
      if (!sobra) break;
      sobra.style.display = 'none';
    }
  }
  window.addEventListener('resize', recortar);

  const fuente = new EventSource('/eventos');
  fuente.onmessage = (ev) => pintar(JSON.parse(ev.data));
})();
