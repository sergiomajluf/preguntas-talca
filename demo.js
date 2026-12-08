// Carga respuestas de demostración en un servidor que ya está corriendo.
//
//   npm run demo                                   → http://localhost:3000, clave "talca"
//   npm run demo -- https://tu-app.onrender.com MI_CLAVE
//
// Cada respuesta se envía como un celular distinto (cookie nueva), igual que la audiencia real.
// Al terminar deja activa la pregunta 3. Para limpiar: «Borrar todo» en /admin.

const BASE = (process.argv[2] || 'http://localhost:3000').replace(/\/+$/, '');
const CLAVE = process.argv[3] || process.env.ADMIN_KEY || 'talca';
const PAUSA_MS = Number(process.env.PAUSA_MS ?? 150); // para ver cómo van apareciendo

const DEMO = [
  [
    'Armando un mueble con mi hijo, sin leer las instrucciones.',
    'Aprendiendo a hacer pan de masa madre. Fallé cuatro veces.',
    'En un taller de cerámica: la clase fue equivocarme.',
    'Ayer, configurando las planillas de notas del colegio.',
    'Cuando aprendí a nadar de adulta, el verano pasado.',
    'Arreglando la bicicleta con un video de YouTube.',
    'Haciendo huerta con mis estudiantes de quinto básico.',
    'Aprendiendo ukelele con mi hija, de oído.',
  ],
  [
    'Cuando explican a un compañero con sus palabras.',
    'Las preguntas que hacen al final de la clase.',
    'Honestamente, casi siempre solo las pruebas.',
    'Cuando aplican lo visto en otro ramo sin que se los pida.',
    'Sus cuadernos: los errores cambian de tipo.',
    'Que lleguen con dudas nuevas, no las mismas.',
  ],
  [
    ['si', 'Para practicar ejercicios con retroalimentación inmediata.'],
    ['si', 'Como tutor de escritura, con revisión docente después.'],
    ['no', 'En evaluaciones: ahí quiero ver lo que saben ellos.'],
    ['si', 'Para explicar de otra forma algo que no entendieron.'],
    ['no', 'En la primera escritura: primero que piensen solos.'],
    ['si', 'Para preparar preguntas antes de una entrevista o salida.'],
    ['no', 'En reflexiones personales y en la orientación.'],
    ['si', 'Con estudiantes con NEE, como apoyo de lectura.'],
    ['si', ''],
    ['no', ''],
  ],
  [
    'Empezar la clase con un problema real, antes de la teoría.',
    'Que cada grupo enseñe una parte a otro grupo.',
    'Una salida de 20 minutos al patio a medir cosas.',
    'Dejar que usen IA en un ejercicio y discutir dónde se equivocó.',
    'Ticket de salida: una pregunta que les quedó.',
    'Menos diapositivas, más tiempo haciendo.',
  ],
];

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function admin(accion, cuerpo) {
  const r = await fetch(`${BASE}/api/admin/${accion}?k=${encodeURIComponent(CLAVE)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo),
  });
  if (!r.ok) throw new Error(`admin/${accion}: ${(await r.json().catch(() => ({}))).error || r.status}`);
}

async function responder(p, texto, voto) {
  // Visitar "/" entrega una cookie nueva: cuenta como otro celular.
  const visita = await fetch(BASE + '/');
  const cookie = (visita.headers.get('set-cookie') || '').split(';')[0];
  const r = await fetch(BASE + '/api/responder', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ p, texto, voto }),
  });
  if (!r.ok) throw new Error(`responder: ${(await r.json().catch(() => ({}))).error || r.status}`);
}

(async () => {
  console.log(`Cargando demo en ${BASE} …`);
  let total = 0;
  for (const [p, respuestas] of DEMO.entries()) {
    await admin('activar', { p });
    for (const r of respuestas) {
      if (Array.isArray(r)) await responder(p, r[1], r[0]);
      else await responder(p, r);
      total++;
      await espera(PAUSA_MS);
    }
    console.log(`  Pregunta ${p + 1}: ${respuestas.length} respuestas`);
  }
  await admin('activar', { p: 2 });
  console.log(`Listo: ${total} respuestas. Quedó activa la pregunta 3. Abre ${BASE}/pantalla`);
})().catch((e) => {
  console.error('\nNo se pudo cargar la demo:', e.message);
  if (/fetch failed|ECONNREFUSED/.test(e.message + (e.cause?.code || ''))) console.error(`¿Está corriendo el servidor en ${BASE}? Usa "npm start" en otra terminal.`);
  if (/Clave/.test(e.message)) console.error('Revisa la clave del admin (segundo argumento).');
  process.exit(1);
});
