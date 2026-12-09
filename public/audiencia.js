(() => {
  const $ = (id) => document.getElementById(id);
  const form = $('formulario'), esperando = $('esperando'), texto = $('texto'), enviar = $('enviar'), aviso = $('aviso');
  const botonesVoto = document.querySelectorAll('[data-voto]');
  let activa = null, tipo = 'texto', voto = null, bloqueoHasta = 0;

  function mostrarAviso(msg, clase) {
    aviso.textContent = msg;
    aviso.className = 'aviso ' + clase;
  }
  function actualizarContador() {
    const n = texto.value.length;
    $('contador').textContent = n + ' / 140';
    $('contador').classList.toggle('limite', n >= 130);
  }
  function actualizarBoton() {
    const espera = Math.ceil((bloqueoHasta - Date.now()) / 1000);
    if (espera > 0) {
      enviar.disabled = true;
      enviar.textContent = 'Puedes enviar otra en ' + espera + ' s';
    } else {
      enviar.textContent = 'Enviar';
      enviar.disabled = tipo === 'sino' ? !voto : !texto.value.trim();
    }
  }
  setInterval(actualizarBoton, 500);

  function pintar(estado) {
    const p = estado.pregunta;
    if (!p) {
      form.classList.add('oculto');
      esperando.classList.remove('oculto');
      activa = null;
      return;
    }
    esperando.classList.add('oculto');
    form.classList.remove('oculto');
    if (estado.activa !== activa) {
      // Pregunta nueva: limpiar el formulario.
      activa = estado.activa;
      tipo = p.tipo;
      voto = null;
      texto.value = '';
      botonesVoto.forEach((b) => b.setAttribute('aria-pressed', 'false'));
      aviso.classList.add('oculto');
      $('num').textContent = 'Pregunta ' + p.n + ' de ' + estado.total;
      $('pregunta').textContent = p.texto;
      $('bloque-votos').classList.toggle('oculto', p.tipo !== 'sino');
      texto.placeholder = p.tipo === 'sino' ? 'Una razón corta…' : 'Escribe tu respuesta…';
      actualizarContador();
      actualizarBoton();
    }
  }

  botonesVoto.forEach((b) => b.addEventListener('click', () => {
    voto = b.dataset.voto;
    botonesVoto.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    actualizarBoton();
  }));
  texto.addEventListener('input', () => { actualizarContador(); actualizarBoton(); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (enviar.disabled) return;
    enviar.disabled = true;
    try {
      const r = await fetch('/api/responder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ p: activa, texto: texto.value, voto }),
      });
      const datos = await r.json().catch(() => ({}));
      if (r.ok) {
        mostrarAviso('¡Gracias! Tu respuesta ya está en pantalla.', 'ok');
        texto.value = '';
        voto = null;
        botonesVoto.forEach((x) => x.setAttribute('aria-pressed', 'false'));
        actualizarContador();
        bloqueoHasta = Date.now() + 5000;
      } else {
        mostrarAviso(datos.error || 'No se pudo enviar. Intenta de nuevo.', 'error');
        const m = /(\d+) s/.exec(datos.error || '');
        if (r.status === 429 && m) bloqueoHasta = Date.now() + Number(m[1]) * 1000;
      }
    } catch {
      mostrarAviso('Sin conexión. Revisa tu señal e intenta de nuevo.', 'error');
    }
    actualizarBoton();
  });

  const fuente = new EventSource('/eventos?vista=celular');
  fuente.onmessage = (e) => pintar(JSON.parse(e.data));
})();
