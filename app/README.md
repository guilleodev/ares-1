# Consola de a bordo ARES-1

Aplicación web que usa la **API de Open WebUI** para hablar con el modelo ARES y su colección de conocimiento ARES-1. Muestra la respuesta separada en las secciones del prompt (ESTADO, TIEMPO, PROTOCOLO, REPUESTOS, ASIGNADO, FUENTES) y las fuentes citadas.

- `server.js`: servidor Node sin dependencias. Sirve la interfaz y llama a `POST {OPENWEBUI_URL}/api/chat/completions`.
- `index.html`: interfaz tipo consola.
- `.env.example`: plantilla de configuración.

## Requisitos

Lo normal es no arrancarla a mano: `arrancar.bat` o `docker compose up -d` (en la raíz del repositorio) la levantan en http://localhost:8080 con la clave del `.env` de la raíz. Lo que sigue sirve para arrancarla fuera de Docker.


- Node.js 18 o superior (usa `fetch` nativo).
- Open WebUI arrancado, con el modelo ARES creado (modelo base de TextGen + system prompt de `openwebui/prompt_ares.md`) y la colección ARES-1 cargada.

## Configuración

```bash
cd app
cp .env.example .env
```

Rellena en `.env`:

| Variable | De dónde sale |
|---|---|
| `OPENWEBUI_URL` | URL de Open WebUI, por ejemplo `http://localhost:3000` |
| `API_KEY` | Open WebUI → Ajustes → Cuenta → Claves de API |
| `COLLECTION_ID` | Espacio de trabajo → Conocimiento → ARES-1 (el id aparece en la URL) |
| `MODEL` | Id del modelo **ARES** de Open WebUI (Espacio de trabajo → Modelos), no el de TextGen, para que se aplique el system prompt |

El `.env` está en `.gitignore`: **no subas nunca la clave al repositorio**.

## Arranque

```bash
node server.js
```

Abre http://localhost:8080.

### Modo simulado (sin Open WebUI)

Para trabajar en la interfaz sin tener Open WebUI encendido:

```bash
MOCK=1 node server.js          # Linux / macOS
set MOCK=1 && node server.js   # Windows (cmd)
$env:MOCK=1; node server.js    # Windows (PowerShell)
```

O pon `MOCK=1` en el `.env`. Devuelve respuestas de ejemplo (prueba "El GOX-1 se ha parado" o "¿Cuántos filtros FIL-C3 quedan?").

## Cómo funciona la llamada

```json
POST /api/chat/completions
Authorization: Bearer <API_KEY>

{
  "model": "<MODEL>",
  "messages": [{ "role": "user", "content": "..." }],
  "stream": false,
  "files": [{ "type": "collection", "id": "<COLLECTION_ID>" }],
  "function_calling": "legacy"
}
```

La aplicación envía las últimas 10 intervenciones de la conversación, quita los bloques `<think>` si el modelo los devuelve y muestra los documentos recuperados si Open WebUI los incluye en `sources`.
