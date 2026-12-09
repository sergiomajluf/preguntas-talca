(() => {
  const $ = (id) => document.getElementById(id);
  const k = new URLSearchParams(location.search).get('k') || '';
  const q = '?k=' + encodeURIComponent(k);
  let urlEditada = false;

  $('exp-csv').href = '/api/admin/exportar' + q + '&formato=csv';
  $('exp-json').href = '/api/admin/exportar' + q + '&formato=json';

  async function accion(nombre, cuerpo) {
    const r = await fetch('/api/admin/' + nombre + q, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo || {}) });
    if (!r.ok) alert((await r.json().catch(() => ({}))).error || 'Error');
  }

  function el(tag, clase, texto) {
    const e = document.createElement(tag);
    if (clase) e.className = clase;
    if (texto !== undefined) e.textContent = texto;
    return e;
  }

  function pintar(e) {
    const visibles = e.todas.filter((r) => !r.oculta).length;
    $('estado').replaceChildren(
      document.createTextNode('Activa: '),
      el('b', '', e.activa === null ? 'ninguna (portada)' : 'pregunta ' + (e.activa + 1)),
      document.createTextNode(' · ' + e.todas.length + ' respuestas en total, ' + visibles + ' visibles'),
    );

    $('preguntas').replaceChildren(...e.preguntas.map((p, i) => {
      const b = el('button', i === e.activa ? 'activa' : '');
      const n = e.todas.filter((r) => r.p === i).length;
      b.append(el('span', 'n', String(i + 1)), document.createTextNode(p.texto + (p.tipo === 'sino' ? ' (SÍ / NO)' : '')), el('span', 'c', n + ' resp.'));
      b.onclick = () => accion('activar', { p: i });
      return b;
    }));

    if (!urlEditada) $('url').value = e.urlPublica || '';

    // Con una pregunta activa, solo sus respuestas; en la portada, todas. Más nuevas primero.
    const lista = e.activa === null ? e.todas : e.todas.filter((r) => r.p === e.activa);
    $('titulo-respuestas').textContent = (e.activa === null ? 'Respuestas · todas las preguntas' : 'Respuestas · pregunta ' + (e.activa + 1)) + ' (' + lista.length + ')';
    $('respuestas').replaceChildren(...lista.slice().reverse().map((r) => {
      const fila = el('div', 'resp' + (r.oculta ? ' oculta' : ''));
      const txt = el('div', 'txt');
      if (r.voto) txt.append(el('span', 'voto ' + r.voto, r.voto === 'si' ? 'SÍ' : 'NO'));
      txt.append(document.createTextNode(r.texto || '(sin razón)'));
      txt.append(el('div', 'meta', 'P' + (r.p + 1) + ' · ' + new Date(r.t).toLocaleTimeString('es-CL')));
      const b = el('button', 'btn' + (r.oculta ? '' : ' peligro'), r.oculta ? 'Mostrar' : 'Ocultar');
      b.onclick = () => accion(r.oculta ? 'mostrar' : 'ocultar', { id: r.id });
      fila.append(txt, b);
      return fila;
    }));
  }

  $('ninguna').onclick = () => accion('activar', { p: null });
  $('borrar').onclick = () => {
    if (confirm('¿Borrar todas las respuestas de la pantalla? (respuestas.jsonl conserva el historial)')) accion('borrar');
  };
  $('url').addEventListener('input', () => { urlEditada = true; });
  $('guardar-url').onclick = async () => { await accion('url', { url: $('url').value.trim() }); urlEditada = false; };

  const fuente = new EventSource('/eventos' + q);
  fuente.onmessage = (ev) => pintar(JSON.parse(ev.data));
})();
