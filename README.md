# Ares-1

## Estructura

- `app/`: consola de a bordo ARES-1, la aplicación web que usa la API de Open WebUI (ver [app/README.md](app/README.md)).
- `base_conocimiento/`: documentos de la base Ares-1 que utiliza el modelo (descripción de la base, manuales, protocolos, guía médica y bitácoras).
- `docs/`: guiones de las prácticas y material de referencia.
  - `chatbot-rag-laboratorio/`: web de ejemplo con un chatbot que consulta el RAG, copiada de [LuisJoseSanchez/chatbot-rag-laboratorio](https://github.com/LuisJoseSanchez/chatbot-rag-laboratorio) (commit `b9a8d96`).
  - `guion_practica_rag_openwebui_v04.pdf`: creación de un RAG con Open WebUI y TextGen.
  - `guion_practica_openwebui_api_v03.pdf`: acceso al RAG de Open WebUI mediante API.
- `openwebui/`: configuración de Open WebUI (`prompt_ares.md`: system prompt del modelo ARES).
- `scripts/`: `configurar_ares.js` crea la colección y el modelo en Open WebUI.
- `entrega/`: documentación del ejercicio.
  - `memoria.md`: explicación del ejercicio.
  - `capturas/`: capturas de pantalla.

## Arranque con Docker

Docker levanta Open WebUI. El modelo se ejecuta fuera, en el programa que prefieras (TextGen, Ollama, LM Studio...), con su API compatible con OpenAI activada.

1. Abre tu programa y carga un modelo.
2. Si no usas TextGen en el puerto 5000, copia `.env.example` como `.env` y cambia la dirección.
3. Ejecuta `docker compose up -d` y abre http://localhost:3000. El primer arranque tarda unos minutos porque descarga el modelo de embeddings.

Para pararlo: `docker compose down`. No añadas `-v`, que borra cuentas y documentos.

### Primera vez

1. Crea la cuenta de administración.
2. En **Ajustes → Cuenta → Claves de API**, genera tu clave.
3. Copia `.env.example` como `.env` y pega la clave en `OWUI_KEY`. No subas ni compartas ese fichero.
4. Ejecuta `docker compose run --rm configurar`.

El paso 4 crea la colección **ARES-1** con todos los documentos de `base_conocimiento/` y el modelo **ARES** con el prompt de [openwebui/prompt_ares.md](openwebui/prompt_ares.md). Si tienes varios modelos cargados, indica cuál en `MODELO_BASE`.

Repítelo cada vez que cambien los documentos o el prompt: solo sube lo nuevo o modificado. No borra de la colección los documentos que quites del repositorio.

### Si ya tenías Open WebUI creado con `docker run`

Quita el contenedor antiguo antes de arrancar. Los datos se conservan, porque están en el volumen `open-webui`:

```bash
docker stop open-webui
docker rm open-webui
docker compose up -d
```

Los ajustes ya guardados mandan sobre los del Compose. Si quieres los embeddings multilingües, cámbialos en **Panel de administración → Ajustes → Documentos** y reindexa con `docker compose run --rm configurar --reindexar`.

## Consola de a bordo (aplicación web)

Con Open WebUI configurado, la consola se arranca desde `app/`:

1. Copia `app/.env.example` como `app/.env` y rellena `API_KEY`, `COLLECTION_ID` y `MODEL` (el modelo `ares`).
2. Ejecuta `node server.js` dentro de `app/` (Node 18 o superior) y abre http://localhost:8080.

Para probar la interfaz sin Open WebUI, arráncala con `MOCK=1 node server.js`: responde con ejemplos fijos. Los detalles están en [app/README.md](app/README.md).
