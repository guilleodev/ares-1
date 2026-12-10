// Crea o actualiza en Open WebUI la colección ARES-1 y el modelo ARES a partir del repositorio.
// Se puede ejecutar las veces que haga falta: solo sube los documentos nuevos o modificados.
//
//   docker compose run --rm configurar
//   docker compose run --rm configurar --reindexar   (tras cambiar el modelo de embeddings)

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const URL_BASE = (process.env.OWUI_URL || 'http://localhost:3000').replace(/\/+$/, '');
const CLAVE = process.env.OWUI_KEY;
const COLECCION = 'ARES-1';
const MODELO_ID = 'ares';
const RAIZ = path.join(__dirname, '..');

async function api(ruta, { metodo = 'GET', json, form, opcional = false } = {}) {
  const headers = { Authorization: `Bearer ${CLAVE}` };
  if (json) headers['Content-Type'] = 'application/json';
  const r = await fetch(URL_BASE + ruta, {
    method: metodo,
    headers,
    body: form || (json && JSON.stringify(json)),
  });
  const texto = await r.text();
  if (!r.ok) {
    if (opcional) return null;
    throw new Error(`${metodo} ${ruta} -> ${r.status}: ${texto.slice(0, 300)}`);
  }
  return texto ? JSON.parse(texto) : null;
}

function documentos(carpeta) {
  return fs.readdirSync(carpeta, { withFileTypes: true }).flatMap((e) => {
    const ruta = path.join(carpeta, e.name);
    if (e.isDirectory()) return documentos(ruta);
    return e.name.endsWith('.md') ? [ruta] : [];
  }).sort();
}

// El prompt es el bloque ```text de openwebui/prompt_ares.md
function leerPrompt() {
  const md = fs.readFileSync(path.join(RAIZ, 'openwebui', 'prompt_ares.md'), 'utf8');
  const bloque = md.match(/```text\r?\n([\s\S]*?)\r?\n```/);
  if (!bloque) throw new Error('No encuentro el bloque ```text en openwebui/prompt_ares.md');
  return bloque[1].replace(/\r\n/g, '\n');
}

async function buscarColeccion() {
  for (let pagina = 1; ; pagina++) {
    const { items, total } = await api(`/api/v1/knowledge/?page=${pagina}`);
    const hallada = items.find((k) => k.name === COLECCION);
    if (hallada) return hallada;
    if (!items.length || pagina * items.length >= total) return null;
  }
}

async function ficherosDe(id) {
  const todos = [];
  for (let pagina = 1; ; pagina++) {
    const { items, total } = await api(`/api/v1/knowledge/${id}/files?page=${pagina}`);
    todos.push(...items);
    if (!items.length || todos.length >= total) return todos;
  }
}

async function sincronizarDocumentos(coleccion) {
  const existentes = new Map((await ficherosDe(coleccion.id)).map((f) => [f.meta?.name || f.filename, f]));
  const locales = documentos(path.join(RAIZ, 'base_conocimiento'));
  const cuenta = { nuevos: 0, actualizados: 0, iguales: 0 };

  for (const ruta of locales) {
    const nombre = path.basename(ruta);
    const contenido = fs.readFileSync(ruta, 'utf8').replace(/\r\n/g, '\n');
    const huella = crypto.createHash('sha256').update(contenido).digest('hex');
    const anterior = existentes.get(nombre);
    existentes.delete(nombre);

    if (anterior && anterior.meta?.data?.huella === huella) { cuenta.iguales++; continue; }

    const form = new FormData();
    form.append('file', new Blob([contenido], { type: 'text/markdown' }), nombre);
    form.append('metadata', JSON.stringify({ huella }));
    const subido = await api('/api/v1/files/?process=true&process_in_background=false', { metodo: 'POST', form });
    if (anterior) {
      await api(`/api/v1/knowledge/${coleccion.id}/file/remove`, { metodo: 'POST', json: { file_id: anterior.id } });
    }
    await api(`/api/v1/knowledge/${coleccion.id}/file/add`, { metodo: 'POST', json: { file_id: subido.id } });
    cuenta[anterior ? 'actualizados' : 'nuevos']++;
    console.log(`  ${anterior ? 'actualizado' : 'subido'}: ${nombre}`);
  }

  console.log(`Documentos: ${locales.length} en el repositorio (${cuenta.nuevos} nuevos, ${cuenta.actualizados} actualizados, ${cuenta.iguales} sin cambios)`);
  if (existentes.size) {
    console.log(`Aviso: en la colección hay ficheros que no están en el repositorio y no se tocan: ${[...existentes.keys()].join(', ')}`);
  }
}

async function elegirModeloBase(actual) {
  const { data } = await api('/api/models');
  const disponibles = data
    .filter((m) => m.id !== MODELO_ID && m.id !== 'arena-model' && !m.info?.base_model_id)
    .map((m) => m.id);
  const pedido = process.env.MODELO_BASE;
  if (pedido) {
    if (disponibles.includes(pedido)) return pedido;
    throw new Error(`MODELO_BASE="${pedido}" no está disponible. Modelos: ${disponibles.join(', ') || 'ninguno'}`);
  }
  if (actual && disponibles.includes(actual)) return actual;
  if (disponibles.length === 1) return disponibles[0];
  if (!disponibles.length) throw new Error('Open WebUI no ve ningún modelo. Abre tu programa y carga uno.');
  throw new Error(`Hay varios modelos. Indica uno en MODELO_BASE (fichero .env): ${disponibles.join(', ')}`);
}

async function configurarModelo(coleccion) {
  const actual = await api(`/api/v1/models/model?id=${MODELO_ID}`, { opcional: true });
  const base = await elegirModeloBase(actual?.base_model_id);
  const ficha = {
    id: MODELO_ID,
    name: 'ARES',
    base_model_id: base,
    meta: {
      ...actual?.meta,
      description: 'IA de a bordo de la base ARES-1',
      knowledge: [{ id: coleccion.id, name: COLECCION, description: coleccion.description, type: 'collection' }],
    },
    // "legacy": Open WebUI busca siempre en la colección antes de llamar al modelo
    // enable_thinking false: sin razonamiento previo, imprescindible para conversar por voz
    params: {
      ...actual?.params,
      system: leerPrompt(),
      function_calling: 'legacy',
      custom_params: { ...actual?.params?.custom_params, enable_thinking: false },
    },
    is_active: true,
  };
  await api(actual ? '/api/v1/models/model/update' : '/api/v1/models/create', { metodo: 'POST', json: ficha });
  console.log(`Modelo ARES ${actual ? 'actualizado' : 'creado'} sobre ${base}`);
}

// Open WebUI hace llamadas extra al modelo (títulos, sugerencias...) que retrasan las respuestas
async function quitarTareasExtra() {
  const actual = await api('/api/v1/tasks/config');
  await api('/api/v1/tasks/config/update', {
    metodo: 'POST',
    json: {
      ...actual,
      ENABLE_TITLE_GENERATION: false,
      ENABLE_TAGS_GENERATION: false,
      ENABLE_FOLLOW_UP_GENERATION: false,
      ENABLE_AUTOCOMPLETE_GENERATION: false,
      ENABLE_RETRIEVAL_QUERY_GENERATION: false,
    },
  });
  console.log('Tareas extra desactivadas (títulos, etiquetas, sugerencias, consulta de búsqueda)');
}

// Troceado y búsqueda del RAG. Mismos valores que docker-compose.yml, para que lleguen también
// a instalaciones ya existentes. Al cambiar el troceado hay que reindexar (--reindexar).
async function ajustarRag() {
  await api('/api/v1/retrieval/config/update', {
    metodo: 'POST',
    json: {
      ENABLE_MARKDOWN_HEADER_TEXT_SPLITTER: false,
      CHUNK_SIZE: 2000,
      CHUNK_OVERLAP: 200,
      ENABLE_RAG_HYBRID_SEARCH: true,
      HYBRID_BM25_WEIGHT: 0.5,
      TOP_K: 10,
      TOP_K_RERANKER: 10,
    },
  });
  console.log('Troceado y búsqueda híbrida ajustados');
}

async function main() {
  if (!CLAVE) {
    throw new Error('Falta OWUI_KEY. Genera una clave en Open WebUI (Ajustes -> Cuenta) y ponla en el fichero .env');
  }

  await ajustarRag(); // antes de subir documentos

  let coleccion = await buscarColeccion();
  if (!coleccion) {
    coleccion = await api('/api/v1/knowledge/create', {
      metodo: 'POST',
      json: { name: COLECCION, description: 'Documentación de la base marciana ARES-1' },
    });
    console.log(`Colección ${COLECCION} creada`);
  }

  await sincronizarDocumentos(coleccion);
  await configurarModelo(coleccion);
  await quitarTareasExtra();

  if (process.argv.includes('--reindexar')) {
    console.log('Reindexando todas las colecciones...');
    await api('/api/v1/knowledge/reindex', { metodo: 'POST' });
    console.log('Reindexado terminado');
  }

  console.log(`\nListo.\n  Id de la colección: ${coleccion.id}\n  Id del modelo:      ${MODELO_ID}`);
}

main().catch((e) => {
  console.error(`Error: ${e.message}`);
  process.exitCode = 1;
});
