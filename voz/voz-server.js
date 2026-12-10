// Parte de servidor del módulo de voz. Añade a la web de ARES:
//   GET  /voz.js          código de voz del navegador
//   POST /api/transcribe  audio -> texto (Whisper, a través de Open WebUI)
//   POST /api/speak       texto -> audio (Kokoro, a través de Open WebUI)
// La clave de API se queda en el servidor.

const fs = require('node:fs');
const path = require('node:path');

const MAX_AUDIO = 10 * 1024 * 1024;

async function leerCuerpo(req) {
  const partes = [];
  let total = 0;
  for await (const parte of req) {
    total += parte.length;
    if (total > MAX_AUDIO) throw new Error('Audio demasiado grande');
    partes.push(parte);
  }
  return Buffer.concat(partes);
}

function json(res, estado, datos) {
  res.writeHead(estado, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(datos));
}

async function openWebUI(url, apiKey, ruta, opciones) {
  const r = await fetch(url + ruta, {
    ...opciones,
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, ...opciones.headers },
  });
  if (!r.ok) throw new Error(`Open WebUI respondió ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r;
}

// Devuelve una función que atiende la petición si es de voz (true) o la deja pasar (false)
module.exports = function crearVoz({ url, apiKey }) {
  return async function voz(req, res) {
    if (req.method === 'GET' && req.url === '/voz.js') {
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
      fs.createReadStream(path.join(__dirname, 'voz.js')).pipe(res);
      return true;
    }
    if (req.method !== 'POST' || (req.url !== '/api/transcribe' && req.url !== '/api/speak')) return false;

    try {
      const cuerpo = await leerCuerpo(req);
      if (req.url === '/api/transcribe') {
        const tipo = (req.headers['content-type'] || 'audio/webm').split(';')[0];
        const form = new FormData();
        form.append('file', new Blob([cuerpo], { type: tipo }), `voz.${tipo.split('/')[1] || 'webm'}`);
        form.append('language', 'es');
        const r = await openWebUI(url, apiKey, '/api/v1/audio/transcriptions', { body: form });
        json(res, 200, { text: ((await r.json()).text || '').trim() });
      } else {
        const { text } = JSON.parse(cuerpo.toString('utf8') || '{}');
        if (!text) return json(res, 400, { error: 'Falta "text"' }), true;
        const r = await openWebUI(url, apiKey, '/api/v1/audio/speech', {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ input: String(text).slice(0, 2000) }),
        });
        const audio = Buffer.from(await r.arrayBuffer());
        res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Content-Length': audio.length });
        res.end(audio);
      }
    } catch (err) {
      console.error(err);
      json(res, 502, { error: err.message });
    }
    return true;
  };
};
