# Preguntas en vivo · charla de Talca

La audiencia escanea un QR, responde desde el celular y las respuestas aparecen en la pantalla en vivo. Un solo servidor Node, sin base de datos y sin cuentas.

| Página | Para quién | Qué hace |
|---|---|---|
| `/` | Celular de la audiencia | Muestra la pregunta activa. Respuesta de hasta 140 caracteres; en la pregunta 3, SÍ / NO más una razón corta. |
| `/pantalla` | Proyector | QR grande, la pregunta activa y las respuestas apareciendo en vivo. En la pregunta 3, contador SÍ / NO. |
| `/admin?k=talca` | Tú (notebook o celular) | Activar cada pregunta, ocultar respuestas, borrar todo y descargar CSV o JSON. |

## Correrlo

Necesitas Node 18 o más nuevo (`node --version`).

```bash
npm install
npm start
```

Queda en `http://localhost:3000`. La terminal muestra también la dirección en la red local.

## Publicar en internet con Render (recomendado)

Queda en una dirección fija, sin depender del notebook ni de un túnel. Puedes imprimir el QR con anticipación.

1. Entra a [render.com](https://render.com) con tu cuenta de GitHub.
2. **New → Blueprint** y elige el repositorio `preguntas-talca`. Render lee `render.yaml` y arma el servicio.
3. Te pide `ADMIN_KEY`: escribe una clave **solo con letras y números** (por ejemplo `talca2026xyz`). Es la que va en `/admin?k=...`.
4. Confirma el plan **Starter** (pagado, sin pausa) y espera que diga *Live* (2 a 3 minutos).
5. Abre `https://preguntas-talca.onrender.com/pantalla` (la dirección exacta aparece arriba en Render). El QR ya apunta ahí.
6. Prueba desde tu celular con datos móviles y entra a `/admin?k=TU_CLAVE`.

Cuidados:
- **No uses el plan Free para la charla.** Se duerme tras un rato sin visitas y, al reiniciarse, pierde la pregunta activa y las respuestas.
- **El disco de Render no es permanente.** Después de la charla, descarga el CSV o el JSON desde `/admin`.
- **No hagas deploys durante la charla.** `autoDeploy` está apagado: un push no reinicia el servidor. Para publicar cambios, usa *Manual Deploy* en Render, antes de empezar.
- Después de la charla puedes suspender o borrar el servicio para no seguir pagando.

## Plan alternativo: notebook + Cloudflare Tunnel

1. Instala cloudflared una vez: `brew install cloudflared` (Mac).
2. Con el servidor corriendo, en otra terminal:
   ```bash
   cloudflared tunnel --url http://localhost:3000
   ```
   Te da una URL `https://algo.trycloudflare.com`, sin cuenta.
3. Abre `/pantalla` **desde esa URL** (`https://algo.trycloudflare.com/pantalla`). El QR apunta a la dirección desde donde abriste la pantalla.
   - Si prefieres abrirla en `localhost`, pega la URL del túnel en `/admin` → «URL pública del QR». Si no lo haces, la pantalla muestra un aviso naranja.
   - También se completa sola apenas alguien entra por el túnel.
4. **No reinicies el túnel durante la charla:** la URL cambia cada vez. Si lo reinicias, recarga `/pantalla` y vuelve a imprimir el QR.

## Si falla internet

- **Hotspot del celular:** conecta el notebook al hotspot y el túnel sigue funcionando.
- **Red local sin internet:** abre `http://localhost:3000/pantalla?red=local`. El QR apunta a `http://IP-DEL-NOTEBOOK:3000`, y la audiencia tiene que estar en la misma WiFi.
- **Sin tecnología:** las preguntas funcionan a viva voz. Si a los 90 segundos del QR no hay respuestas, pasa a ese plan.

## Durante la charla

- En `/admin?k=talca`, toca una pregunta para activarla. Los celulares y la pantalla cambian solos, sin recargar.
- «Ocultar pregunta (portada)» deja la pantalla de bienvenida con el QR.
- «Ocultar» saca una respuesta de la pantalla (y del contador SÍ / NO). «Mostrar» la devuelve.
- «Borrar todo» limpia la pantalla, pero `respuestas.jsonl` conserva el historial.

## Datos

- Cada respuesta y cada acción del admin se agregan a `respuestas.jsonl`. Si el servidor se cae, al volver a correrlo recupera todo.
- No se piden nombres ni correos. Una cookie anónima sirve solo para el límite de una respuesta cada 5 segundos por celular.
- Las respuestas se muestran como texto plano: nadie puede inyectar HTML ni código.

## Configuración

- **Preguntas:** están en el arreglo `PREGUNTAS` al inicio de `server.js`. `tipo: 'sino'` activa los botones SÍ / NO.
- **Variables de entorno (opcionales):**
  - `PORT`: puerto (por defecto `3000`).
  - `ADMIN_KEY`: clave del admin (por defecto `talca`). Cámbiala si la URL va a circular.
  - `PUBLIC_URL`: URL fija para el QR. En Render no hace falta: usa `RENDER_EXTERNAL_URL`, que Render define solo.
  - `ARCHIVO_RESPUESTAS`: dónde guardar el historial (por defecto `respuestas.jsonl`).

## Prueba antes de la charla

```bash
npm test
```

Levanta el servidor en otro puerto y prueba la API completa: respuestas, límite de 5 s, SÍ / NO, ocultar, exportar, QR y recuperación tras un reinicio. Después, haz la prueba real: responde desde tu celular **con datos móviles** a través de la URL del túnel.
