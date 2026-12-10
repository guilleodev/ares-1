// Configura en Open WebUI la voz de ARES (Whisper y Kokoro) y la prueba sin micrófono:
// Kokoro dice una frase y Whisper la transcribe.
//
//   docker compose run --rm configurar-voz

const URL_BASE = (process.env.OWUI_URL || 'http://localhost:3000').replace(/\/+$/, '');
const CLAVE = process.env.OWUI_KEY;
const VOZ = process.env.VOZ_ARES || 'em_alex';
const FRASE = 'Atención, tripulación. La presión del módulo es estable.';

async function api(ruta, { metodo = 'GET', json, form } = {}) {
  const headers = { Authorization: `Bearer ${CLAVE}` };
  if (json) headers['Content-Type'] = 'application/json';
  const r = await fetch(URL_BASE + ruta, { method: metodo, headers, body: form || (json && JSON.stringify(json)) });
  if (!r.ok) throw new Error(`${metodo} ${ruta} -> ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return r;
}

async function configurar() {
  const actual = await (await api('/api/v1/audio/config')).json();
  await api('/api/v1/audio/config/update', {
    metodo: 'POST',
    json: {
      tts: {
        ...actual.tts,
        ENGINE: 'openai',
        OPENAI_API_BASE_URL: 'http://kokoro:8880/v1',
        OPENAI_API_KEY: 'not-needed',
        MODEL: 'kokoro',
        VOICE: VOZ,
      },
      stt: { ...actual.stt, ENGINE: '', WHISPER_MODEL: 'small' },
    },
  });
  console.log(`Configurado: Whisper "small" y Kokoro con la voz ${VOZ}`);
}

async function probar() {
  let inicio = Date.now();
  const audio = await (await api('/api/v1/audio/speech', {
    metodo: 'POST',
    json: { input: FRASE, voice: VOZ, model: 'kokoro' },
  })).arrayBuffer();
  console.log(`Texto a voz: ${Math.round(audio.byteLength / 1024)} KB en ${((Date.now() - inicio) / 1000).toFixed(1)} s`);

  const form = new FormData();
  form.append('file', new Blob([audio], { type: 'audio/mpeg' }), 'prueba.mp3');
  form.append('language', 'es');
  inicio = Date.now();
  const { text } = await (await api('/api/v1/audio/transcriptions', { metodo: 'POST', form })).json();
  console.log(`Voz a texto: ${((Date.now() - inicio) / 1000).toFixed(1)} s`);
  console.log(`  dicho:    ${FRASE}\n  oído:     ${text.trim()}`);
}

async function main() {
  if (!CLAVE) throw new Error('Falta OWUI_KEY en el fichero .env');
  await configurar();
  await probar();
}

main().catch((e) => {
  console.error(`Error: ${e.message}`);
  process.exitCode = 1;
});
