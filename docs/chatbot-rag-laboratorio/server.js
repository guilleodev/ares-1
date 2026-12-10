const http = require('node:http');
const fs = require('node:fs');
const MODELO = 'Qwen3-4B-Ollama.gguf';
const BASE = 'bb58ba33-885a-424e-9dad-79d7181152fd';
if (!process.env.OWUI_KEY) throw Error('Falta OWUI_KEY');

http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/') {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.end(fs.readFileSync('index.html'));
  }
  if (req.method !== 'POST' || req.url !== '/preguntar') {
    res.writeHead(404); return res.end('No encontrado');
  }
  try {
    let cuerpo = '';
    for await (const parte of req) cuerpo += parte;
    const pregunta = JSON.parse(cuerpo).pregunta;
    const r = await fetch('http://127.0.0.1:3000/api/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OWUI_KEY}` },
      body: JSON.stringify({
        model: MODELO, stream: false,
        messages: [{ role: 'user', content: pregunta }],
        files: [{ type: 'collection', id: BASE }],
        params: { function_calling: 'legacy' }
      })
    });
    const datos = await r.json();
    if (!r.ok) throw Error(`Open WebUI: HTTP ${r.status}`);
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ respuesta: datos.choices?.[0]?.message?.content || 'Sin respuesta' }));
  } catch (e) {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: e.message }));
  }
}).listen(3001, '127.0.0.1', () => console.log('Abre http://localhost:3001'));