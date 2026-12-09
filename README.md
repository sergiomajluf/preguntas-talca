# Preguntas en vivo · charla de Talca

La audiencia escanea un QR, responde desde el celular y las respuestas aparecen en la pantalla en vivo. Un solo servidor Node, sin base de datos, sin cuentas y sin datos personales.

![La pantalla del proyector con el contador SÍ / NO y respuestas en vivo](docs/img/pantalla-3-si-no.png)

## Cómo funciona

Tres páginas, una para cada quien:

| Página | Para quién | Qué hace |
|---|---|---|
| `/pantalla` | Proyector | QR grande, la pregunta activa y las respuestas apareciendo en vivo. En la pregunta 3, contador SÍ / NO. |
| `/` | Celular de la audiencia | Muestra la pregunta activa. Respuesta de hasta 140 caracteres; en la pregunta 3, SÍ / NO más una razón corta. |
| `/admin?k=CLAVE` | Quien presenta (notebook o celular) | Activa cada pregunta, oculta respuestas, borra todo y descarga CSV o JSON. |

### 1. Antes de la primera pregunta: el QR en el proyector

`/pantalla` muestra el QR y la dirección. Quien lo escanea queda esperando en su celular; la pregunta le aparece sola, sin recargar.

<table>
  <tr>
    <td width="70%"><img src="docs/img/pantalla-1-portada.png" alt="Portada del proyector con el QR"></td>
    <td width="30%"><img src="docs/img/movil-1-espera.png" alt="Celular esperando la primera pregunta"></td>
  </tr>
  <tr>
    <td align="center">Proyector: portada con el QR</td>
    <td align="center">Celular: esperando la pregunta</td>
  </tr>
</table>

### 2. Se activa una pregunta y la audiencia responde

Desde `/admin` activas la pregunta. En cada celular aparece con un campo de hasta 140 caracteres. Al enviar, la respuesta llega al proyector al instante y el botón espera 5 segundos antes de permitir otra (evita el spam).

<table>
  <tr>
    <td width="33%"><img src="docs/img/movil-2-pregunta.png" alt="Celular escribiendo una respuesta"></td>
    <td width="33%"><img src="docs/img/movil-3-enviada.png" alt="Celular con la respuesta enviada"></td>
    <td width="33%"><img src="docs/img/movil-4-si-no.png" alt="Celular votando SÍ en la pregunta 3"></td>
  </tr>
  <tr>
    <td align="center">Escribiendo</td>
    <td align="center">Enviada: gracias + espera de 5 s</td>
    <td align="center">Pregunta 3: SÍ / NO + razón</td>
  </tr>
</table>

### 3. Las respuestas aparecen en el proyector

Tarjetas grandes, las más nuevas primero, legibles desde el fondo de la sala. Se acomodan como un muro tipo masonry: cada tarjeta va a la columna más corta, así las cajas encajan según su alto sin dejar huecos. Con más de 6 respuestas pasa de dos a tres columnas, y solo muestra las tarjetas que caben completas (entre 9 y 14, según el largo). El contador de la izquierda siempre muestra el total real.

![Proyector mostrando las respuestas de la pregunta 1](docs/img/pantalla-2-respuestas.png)

En la pregunta de SÍ / NO, el proyector muestra además el contador y la barra de proporción. Los votos sin razón suman al contador, pero no ocupan tarjeta.

![Proyector con el contador SÍ / NO de la pregunta 3](docs/img/pantalla-3-si-no.png)

### 4. Quien presenta controla todo desde `/admin`

Activar cada pregunta (o volver a la portada), ocultar una respuesta inapropiada, borrar la pantalla y descargar todo en CSV o JSON. Funciona igual desde el celular.

<img src="docs/img/admin.png" alt="Panel de administración" width="600">

## Correrlo en tu computador

Necesitas Node 18 o más nuevo (`node --version`).

```bash
npm install
npm start
```

Queda en `http://localhost:3000`. La terminal muestra también la dirección en la red local. Si el puerto 3000 está ocupado, usa otro: `PORT=3001 npm start`.

### Cargar respuestas de demostración

Con el servidor corriendo, en otra terminal:

```bash
npm run demo
```

Carga 30 respuestas de ejemplo en las 4 preguntas, como si vinieran de celulares distintos, y deja activa la pregunta 3. Abre `/pantalla` para verlas. Para limpiar, usa «Borrar todo» en `/admin`.

También funciona contra Render (indica la dirección y tu clave), pero **recuerda borrarlas antes de la charla**:

```bash
npm run demo -- https://tu-app.onrender.com TU_CLAVE
```

## Publicar en internet con Render (recomendado)

Queda en una dirección fija, sin depender del notebook ni de un túnel. Puedes imprimir el QR con anticipación.

1. Entra a [render.com](https://render.com) con tu cuenta de GitHub.
2. **New → Blueprint** y elige el repositorio `preguntas-talca`. En *Blueprint path* deja `render.yaml`. Render arma el servicio con ese archivo.
3. Te pide `ADMIN_KEY`: escribe una clave **solo con letras y números** (por ejemplo `talca2026xyz`). Es la que va en `/admin?k=...`.
4. Confirma el plan **Starter** (pagado, sin pausa) y espera que diga *Live* (2 a 3 minutos).
5. Abre `https://<tu-app>.onrender.com/pantalla` (la dirección exacta aparece arriba en Render). El QR ya apunta ahí.
6. Prueba desde tu celular con datos móviles y entra a `/admin?k=TU_CLAVE`.

Cuidados:
- **No uses el plan Free para la charla.** Se duerme tras un rato sin visitas y, al reiniciarse, pierde la pregunta activa y las respuestas.
- **El disco de Render no es permanente.** Después de la charla, descarga el CSV o el JSON desde `/admin`.
- **No hagas deploys durante la charla.** `autoDeploy` está apagado: un push no reinicia el servidor. Para publicar cambios, usa *Manual Deploy* en Render, antes de empezar.
- Después de la charla puedes suspender o borrar el servicio para no seguir pagando.

## El día de la charla

Cada uno se conecta directo a Render, por su propia vía:

- **Proyector:** el notebook abre `/pantalla`, conectado al WiFi del lugar o al hotspot del celular.
- **Admin:** el celular de quien presenta abre `/admin?k=CLAVE` con sus datos móviles.
- **Audiencia:** escanea el QR desde el WiFi del lugar o con sus datos.

Si se cae la conexión del proyector, las respuestas siguen llegando a Render. Al volver, `/pantalla` se reconecta sola en unos segundos y muestra todo lo que llegó.

Durante la charla:
- En `/admin`, toca una pregunta para activarla. Los celulares y la pantalla cambian solos.
- La lista de respuestas del admin muestra solo las de la pregunta activa. Con «Ocultar pregunta (portada)» muestra todas.
- «Ocultar pregunta (portada)» vuelve a la pantalla de bienvenida con el QR.
- «Ocultar» saca una respuesta de la pantalla (y del contador SÍ / NO). «Mostrar» la devuelve.
- «Borrar todo» limpia la pantalla, pero `respuestas.jsonl` conserva el historial.

Lista para llevar: cargador, adaptador HDMI, QR impreso, la URL y la clave anotadas, el celular cargando si comparte internet.

## Si falla internet

- **WiFi del lugar sin salida a internet:** corre el servidor en el notebook (`npm start`) y abre `http://localhost:3000/pantalla?red=local`. El QR apunta a `http://IP-DEL-NOTEBOOK:3000`, y la audiencia tiene que estar en la misma WiFi.
- **Sin tecnología:** las preguntas funcionan a viva voz. Si a los 90 segundos del QR no hay respuestas, pasa a ese plan sin disculparte.

### Alternativa: notebook + Cloudflare Tunnel

Sirve si no usas Render: publica el notebook en internet con una URL temporal.

1. Instala cloudflared una vez: `brew install cloudflared` (Mac).
2. Con el servidor corriendo, en otra terminal:
   ```bash
   cloudflared tunnel --url http://localhost:3000
   ```
   Te da una URL `https://algo.trycloudflare.com`, sin cuenta.
3. Abre `/pantalla` **desde esa URL**. El QR apunta a la dirección desde donde abriste la pantalla. Si la abres en `localhost`, pega la URL del túnel en `/admin` → «URL pública del QR» (la pantalla muestra un aviso naranja hasta que lo hagas).
4. **No reinicies el túnel durante la charla:** la URL cambia cada vez.

## Salas grandes

Probado con 150 celulares conectados y 600 respuestas (150 por pregunta, unas 8 por segundo):

- Cada celular recibe solo la pregunta activa, no la lista de respuestas: unos pocos KB en toda la charla.
- En las ráfagas, el servidor agrupa las actualizaciones de la pantalla y del admin (como máximo una cada 250 ms).
- El admin carga las 600 respuestas en una décima de segundo, y el CSV las incluye todas.

## Datos y privacidad

- Cada respuesta y cada acción del admin se agregan a `respuestas.jsonl`. Si el servidor se cae, al volver a correrlo recupera todo.
- No se piden nombres ni correos. Una cookie anónima sirve solo para el límite de una respuesta cada 5 segundos por celular.
- Las respuestas se muestran como texto plano: nadie puede inyectar HTML ni código.

## Configuración

- **Preguntas:** están en el arreglo `PREGUNTAS` al inicio de `server.js`. `tipo: 'sino'` activa los botones SÍ / NO.
- **Variables de entorno (opcionales):**
  - `PORT`: puerto (por defecto `3000`).
  - `ADMIN_KEY`: clave del admin (por defecto `talca`). En Render es obligatoria.
  - `PUBLIC_URL`: URL fija para el QR. En Render no hace falta: usa `RENDER_EXTERNAL_URL`, que Render define solo.
  - `ARCHIVO_RESPUESTAS`: dónde guardar el historial (por defecto `respuestas.jsonl`).

## Archivos

```
server.js         servidor (preguntas, API, tiempo real, QR)
public/           páginas: index.html (celular), pantalla.html, admin.html, estilos y scripts
demo.js           carga respuestas de ejemplo (npm run demo)
test.js           prueba de punta a punta (npm test)
render.yaml       configuración para Render
docs/img/         capturas de este README
```

## Pruebas

```bash
npm test
```

Levanta el servidor en otro puerto y prueba la API completa: respuestas, límite de 5 s, SÍ / NO, ocultar, exportar, QR, URL de Render y recuperación tras un reinicio. Después, haz la prueba real: responde desde tu celular **con datos móviles**.
