// Mide cuánto tarda ARES en empezar a hablar: respuesta en streaming y voz de la primera frase.
//
//   docker compose run --rm --entrypoint node configurar-voz voz/medir.js "tu pregunta"

const URL_BASE = (process.env.OWUI_URL || 'http://localhost:3000').replace(/\/+$/, '');
const headers = { Authorization: `Bearer ${process.env.OWUI_KEY}`, 'Content-Type': 'application/json' };
const pregunta = process.argv[2] || '¿Cuántos filtros FIL-C3 quedan?';

async function pedir(ruta, cuerpo) {
  const r = await fetch(URL_BASE + ruta, { method: 'POST', headers, body: JSON.stringify(cuerpo) });
  if (!r.ok) throw new Error(`${ruta} -> ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return r;
}

async function main() {
  const inicio = Date.now();
  const s = () => ((Date.now() - inicio) / 1000).toFixed(1);
  const r = await pedir('/api/chat/completions', {
    model: 'ares', stream: true, messages: [{ role: 'user', content: pregunta }],
  });

  const fuentes = [];
  let resto = '', texto = '', razonamiento = 0, primerTexto, primeraFrase, vozPrimeraFrase;
  const decodificador = new TextDecoder();
  for await (const parte of r.body) {
    resto += decodificador.decode(parte, { stream: true });
    const lineas = resto.split('\n');
    resto = lineas.pop();
    for (const linea of lineas) {
      if (!linea.startsWith('data: ') || linea.includes('[DONE]')) continue;
      const evento = JSON.parse(linea.slice(6));
      for (const f of evento.sources || []) for (const m of f.metadata || []) fuentes.push(m.name);
      const delta = evento.choices?.[0]?.delta || {};
      razonamiento += (delta.reasoning_content || '').length;
      if (!delta.content) continue;
      primerTexto ??= s();
      texto += delta.content;
      const frase = !primeraFrase && texto.match(/^[\s\S]{15,}?[.!?:](?=\s)/);
      if (frase) {
        primeraFrase = s();
        vozPrimeraFrase = pedir('/api/v1/audio/speech', { input: frase[0] })
          .then((a) => a.arrayBuffer()).then(s);
      }
    }
  }

  console.log(`Pregunta: ${pregunta}\nRespuesta: ${texto.trim()}\n`);
  console.log(`Fragmentos recuperados (${fuentes.length}): ${fuentes.join(', ')}`);
  console.log(`Primer texto:             ${primerTexto} s`);
  console.log(`Primera frase completa:   ${primeraFrase ?? '-'} s`);
  console.log(`Primera frase en audio:   ${vozPrimeraFrase ? await vozPrimeraFrase : '-'} s`);
  console.log(`Respuesta completa:       ${s()} s`);
  console.log(`Razonamiento:             ${razonamiento} caracteres`);
}

main().catch((e) => {
  console.error(`Error: ${e.message}`);
  process.exitCode = 1;
});
