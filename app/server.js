// Consola de a bordo ARES-1: servidor mínimo (Node 18+, sin dependencias)
// Sirve la interfaz (index.html) y reenvía las preguntas a la API de Open WebUI.

const http = require('http');
const fs = require('fs');
const path = require('path');

// ---------- Configuración (.env) ----------
function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
    }
  }
}
loadEnv(path.join(__dirname, '.env'));

const OPENWEBUI_URL = (process.env.OPENWEBUI_URL || 'http://localhost:3000').replace(/\/+$/, '');
const API_KEY = process.env.API_KEY || '';
const COLLECTION_ID = process.env.COLLECTION_ID || '';
const MODEL = process.env.MODEL || 'ares';
const PORT = Number(process.env.PORT || 8080);
const MOCK = process.env.MOCK === '1' || process.env.MOCK === 'true';

const INDEX_FILE = path.join(__dirname, 'index.html');

// Módulo de voz (carpeta voz/)
const voz = require('../voz/voz-server')({ url: OPENWEBUI_URL, apiKey: API_KEY });

// ---------- Utilidades ----------
function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function readBody(req, limit = 1e6) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > limit) { reject(new Error('Petición demasiado grande')); req.destroy(); }
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

// Qwen y otros modelos de razonamiento pueden devolver <think>...</think>
function stripThinking(text) {
  return String(text || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

// Nombres de los documentos que Open WebUI devuelve en "sources" (si los devuelve)
function extractSources(data) {
  const names = new Set();
  const list = data.sources || data.citations || [];
  for (const s of Array.isArray(list) ? list : []) {
    for (const m of s.metadata || []) {
      if (m && (m.name || m.source)) names.add(m.name || m.source);
    }
    if (!s.metadata && s.source && s.source.name) names.add(s.source.name);
  }
  return [...names];
}

// ---------- Llamada a Open WebUI ----------
async function askOpenWebUI(messages) {
  const payload = {
    model: MODEL,
    messages,
    stream: false,
    function_calling: 'legacy',
  };
  if (COLLECTION_ID) payload.files = [{ type: 'collection', id: COLLECTION_ID }];

  const r = await fetch(`${OPENWEBUI_URL}/api/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${API_KEY}` },
    body: JSON.stringify(payload),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`Open WebUI respondió ${r.status}: ${text.slice(0, 300)}`);

  const data = JSON.parse(text);
  const content = data.choices?.[0]?.message?.content ?? '';
  return { answer: stripThinking(content), sources: extractSources(data) };
}

// ---------- Llamada en streaming ----------
// Responde al navegador con una línea JSON por evento:
// {"delta": "..."} por cada trozo, {"done": true, "answer", "sources"} al final, o {"error": "..."}
async function streamOpenWebUI(messages, res) {
  // Si el navegador corta la petición, se corta también la generación
  const abort = new AbortController();
  res.on('close', () => abort.abort());

  const payload = { model: MODEL, messages, stream: true, params: { function_calling: 'legacy' } };
  if (COLLECTION_ID) payload.files = [{ type: 'collection', id: COLLECTION_ID }];

  const r = await fetch(`${OPENWEBUI_URL}/api/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${API_KEY}` },
    body: JSON.stringify(payload),
    signal: abort.signal,
  });
  if (!r.ok) throw new Error(`Open WebUI respondió ${r.status}: ${(await r.text()).slice(0, 300)}`);

  res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-cache' });
  const send = (data) => res.write(JSON.stringify(data) + '\n');

  const decoder = new TextDecoder();
  const sources = new Set();
  let buffer = '', full = '', sent = '';
  for await (const chunk of r.body) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.startsWith('data:') || line.includes('[DONE]')) continue;
      const event = JSON.parse(line.slice(5));
      if (event.error) throw new Error(event.error.message || JSON.stringify(event.error));
      for (const name of extractSources(event)) sources.add(name);
      full += event.choices?.[0]?.delta?.content || '';
      // No se envía lo que esté dentro de <think>, aunque aún no se haya cerrado
      const visible = full.replace(/<think>[\s\S]*?(<\/think>|$)/gi, '').trimStart();
      if (visible.length > sent.length) {
        send({ delta: visible.slice(sent.length) });
        sent = visible;
      }
    }
  }
  send({ done: true, answer: stripThinking(full), sources: [...sources] });
  res.end();
}

// ---------- Modo simulado ----------
// Mismas respuestas de ejemplo que el modo SIMULADO de index.html
const MOCK_ANSWERS = [
  {
    match: /incendio|fuego|humo/i,
    answer: `Si Marcos Ibáñez está de baja, el incendio lo asume su apoyo, Elena Vargas [BASE-03]. Como además es la comandante, ella misma designa un nuevo apoyo; por especialidad, lo razonable sería Aiko Tanaka o Nils Eriksen [BASE-03].
Recuerdo el límite: si el fuego no está controlado en 3 minutos, se aísla el módulo [P-05]. Quedan 8 extintores EXT-N2 [Bitácora 2061-04-07].

FUENTES: [BASE-03], [P-05], [Bitácora 2061-04-07]`,
    sources: ['tripulacion_roles.md', 'incendio.md', '2061-04-07_recuento_repuestos.md'],
  },
  {
    match: /brecha|presi[oó]n|fuga|silbido/i,
    answer: q => {
      const nums = (q.match(/\d+(?:[.,]\d+)?/g) || []).map(n => parseFloat(n.replace(',', '.')));
      const n = x => String(+x.toFixed(1)).replace('.', ',');
      const known = nums.length >= 2 && nums[1] > 0;
      const t = known ? (nums[0] - 50) / nums[1] : null;
      const tiempo = known
        ? `Hasta 50 kPa: (${n(nums[0])} - 50) / ${n(nums[1])} = ${n(t)} minutos [P-01].${t < 10 ? ' Menos de 10 minutos: cierre de compuertas inmediato.' : ''}`
        : `Necesito la presión actual y la caída por minuto. Fórmula: (presión actual - 50) / caída en kPa por minuto [P-01].`;
      const pasos = known && t < 10
        ? ['Dar la alarma y colocarse máscaras de emergencia.', 'Cerrar compuertas del módulo de habitabilidad ya.', 'Aplicar el protocolo de evacuación P-06.', 'Con el módulo aislado, localizar la fuga y clasificarla según MAN-02.']
        : ['Dar la alarma y colocarse máscaras de emergencia.', 'Salir del módulo quien no vaya a reparar.', 'Localizar la fuga con el detector ultrasónico y clasificarla (A, B o C) según MAN-02.', 'Recoger repuestos en M-07 y reparar en parejas; 6 minutos de curado.', 'Comprobar que la presión se mantiene 15 minutos y represurizar.'];
      return `ESTADO: Brecha de presión en el módulo de habitabilidad. Gravedad rojo [P-01].
TIEMPO: ${tiempo}
PROTOCOLO:
${pasos.map((p, i) => `${i + 1}. ${p}`).join('\n')}
REPUESTOS: Tipo A: 1 SEL-B2. Tipo B: 1 PAR-C1 y 1 SEL-B2. Existencias: SEL-B2: 4, PAR-C1: 3 [Bitácora 2061-04-07].
ASIGNADO: Nils Eriksen (responsable) con apoyo de Marcos Ibáñez [BASE-03].
FUENTES: [P-01], [MAN-02], [BASE-03], [Bitácora 2061-04-07]

${known ? '¿Confirma la tripulación el inicio del protocolo?' : '¿Confirma la tripulación el inicio del protocolo y me da la lectura de presión?'}`;
    },
    sources: ['brecha_de_presion.md', 'tripulacion_roles.md', '2061-04-07_recuento_repuestos.md'],
  },
  {
    match: /ox[ií]geno|gox|bomba/i,
    answer: `ESTADO: Parada del generador de oxígeno GOX-1. Gravedad ámbar: la base pasa a tanques de reserva [P-02].
TIEMPO: Autonomía con tanques de 14 días. La reparación debe terminar antes de consumir la mitad: 14 / 2 = 7 días [P-02].
PROTOCOLO:
1. Abrir los tanques de reserva.
2. Reducir la actividad física no esencial.
3. Diagnosticar si falla la celda (CEL-E7) o la bomba (BOM-P5).
4. Si falta BOM-P5, retirar la bomba de la línea de riego B del invernadero e instalarla en el GOX-1 (5 horas).
5. Probar 1 hora: caudal de 2,2 L/h y vibración menor de 2,5 mm/s.
REPUESTOS: CEL-E7: 2 unidades. BOM-P5: 0 unidades, por debajo del mínimo [Bitácora 2061-04-07].
ASIGNADO: Marcos Ibáñez (responsable) con apoyo de Samir Haddad [BASE-03]. Lucía Ferrer pasa la línea B a riego manual [P-02].
FUENTES: [P-02], [BASE-03], [Bitácora 2061-04-07]

¿Confirma la tripulación el inicio del protocolo?`,
    sources: ['fallo_generador_oxigeno.md', 'tripulacion_roles.md', '2061-04-07_recuento_repuestos.md'],
  },
  {
    match: /repuesto|inventario|existencias|filtro/i,
    answer: `Según el último recuento, quedan 9 filtros FIL-C3 utilizables de 10: uno del lote L-2207 tiene el sello roto y está apartado. Conviene revisar el resto del lote antes de instalarlo. Y sí, la bomba BOM-P5 sigue a cero; no es que me guste repetirlo [Bitácora 2061-04-07].

FUENTES: [Bitácora 2061-04-07]`,
    sources: ['2061-04-07_recuento_repuestos.md'],
  },
];

function mockAnswer(question) {
  const hit = MOCK_ANSWERS.find(a => a.match.test(question));
  if (hit) return { answer: typeof hit.answer === 'function' ? hit.answer(question) : hit.answer, sources: hit.sources };
  return {
    answer: `Modo simulado: no hay conexión con Open WebUI, así que no puedo consultar la base de conocimiento.
Prueba con "El GOX-1 se ha parado", "¿Cuántos filtros FIL-C3 quedan?", una brecha de presión o un incendio.

FUENTES: ninguna`,
    sources: [],
  };
}

// ---------- Servidor ----------
const server = http.createServer(async (req, res) => {
  try {
    if (await voz(req, res)) return;

    if (req.method === 'POST' && req.url === '/api/ask') {
      const { messages, stream } = JSON.parse((await readBody(req)) || '{}');
      if (!Array.isArray(messages) || !messages.length) {
        return sendJson(res, 400, { error: 'Falta "messages"' });
      }
      const clean = messages
        .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
        .slice(-10);
      if (MOCK) {
        await new Promise((r) => setTimeout(r, 600));
        return sendJson(res, 200, { ...mockAnswer(clean[clean.length - 1].content), mock: true });
      }
      if (stream) return await streamOpenWebUI(clean, res);
      return sendJson(res, 200, await askOpenWebUI(clean));
    }

    if (req.method === 'GET' && req.url === '/api/config') {
      return sendJson(res, 200, { model: MODEL, mock: MOCK, collection: Boolean(COLLECTION_ID) });
    }

    if (req.method === 'GET' && (req.url === '/' || req.url.startsWith('/?') || req.url === '/index.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return fs.createReadStream(INDEX_FILE).pipe(res);
    }

    res.writeHead(404); res.end('No encontrado');
  } catch (err) {
    if (err.name === 'AbortError') return; // el navegador cortó la respuesta
    console.error(err);
    if (res.headersSent) return res.end(JSON.stringify({ error: err.message }) + '\n');
    sendJson(res, 502, { error: err.message });
  }
});

server.listen(PORT, () => {
  console.log(`Consola ARES-1 en http://localhost:${PORT}`);
  if (MOCK) console.log('Modo simulado (MOCK=1): no se llama a Open WebUI.');
  else {
    console.log(`Open WebUI: ${OPENWEBUI_URL} | modelo: ${MODEL} | colección: ${COLLECTION_ID || '(sin colección)'}`);
    if (!API_KEY) console.warn('Aviso: falta API_KEY en .env');
  }
});
