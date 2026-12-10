# Ares-1

IA de a bordo de una base marciana ficticia: un modelo servido con TextGen, un RAG en Open WebUI con la documentación de la base y una consola web con voz. La explicación del ejercicio está en [entrega/memoria.md](entrega/memoria.md).

## Estructura

- `app/`: consola de a bordo ARES-1, la aplicación web que usa la API de Open WebUI (ver [app/README.md](app/README.md)).
- `base_conocimiento/`: documentos de la base Ares-1 que utiliza el modelo (descripción de la base, manuales, protocolos, guía médica y bitácoras).
- `arrancar.bat`: arranque de todo el proyecto con doble clic.
- `docs/`: guiones de las prácticas y material de referencia.
  - `chatbot-rag-laboratorio/`: web de ejemplo con un chatbot que consulta el RAG, copiada de [LuisJoseSanchez/chatbot-rag-laboratorio](https://github.com/LuisJoseSanchez/chatbot-rag-laboratorio) (commit `b9a8d96`).
  - `guion_practica_rag_openwebui_v04.pdf`: creación de un RAG con Open WebUI y TextGen.
  - `guion_practica_openwebui_api_v03.pdf`: acceso al RAG de Open WebUI mediante API.
- `openwebui/`: configuración de Open WebUI (`prompt_ares.md`: system prompt del modelo ARES).
- `voz/`: conversación por voz de la web y scripts para configurar y medir la voz.
- `scripts/`: `configurar_ares.js` crea la colección y el modelo en Open WebUI; `arrancar.ps1` es el arranque que lanza `arrancar.bat`.
- `entrega/`: documentación del ejercicio.
  - `memoria.md`: explicación del ejercicio.
  - `capturas/`: capturas de pantalla.

## Arranque rápido (Windows)

Haz doble clic en `arrancar.bat`. Levanta Open WebUI, la voz y la consola, configura ARES y abre http://localhost:8080.

- Si pones `TEXTGEN_DIR` y `TEXTGEN_MODELO` en `.env`, también abre TextGen. Si no, ábrelo antes con la API activada y un modelo cargado.
- Con `WEBUI_AUTH=false` y un `OPENWEBUI_VOLUME` nuevo no hay que crear cuenta ni copiar claves. Si no, la primera vez te pide la clave de API de Open WebUI.

## Arranque con Docker

Docker levanta Open WebUI, Kokoro (voz) y la consola de a bordo. El modelo se ejecuta fuera, en el programa que prefieras (TextGen, Ollama, LM Studio...), con su API compatible con OpenAI activada.

Cada día:

1. Abre tu programa y carga un modelo.
2. Ejecuta `docker compose up -d`.
3. Abre la consola en http://localhost:8080 (Open WebUI está en http://localhost:3000).

Para pararlo: `docker compose down`. No añadas `-v`, que borra cuentas y documentos.

### Primera vez

1. Copia `.env.example` como `.env`. Si no usas TextGen en el puerto 5000, cambia la dirección.
2. Ejecuta `docker compose up -d` y abre http://localhost:3000. Tarda unos minutos porque descarga el modelo de embeddings.
3. Crea la cuenta de administración y, en **Ajustes → Cuenta → Claves de API**, genera tu clave.
4. Pega la clave en `OWUI_KEY`, dentro del `.env`. No subas ni compartas ese fichero.
5. Ejecuta `docker compose run --rm configurar` y después `docker compose up -d` para que la consola reciba la clave.

`configurar` crea la colección **ARES-1** con todos los documentos de `base_conocimiento/` y el modelo **ARES** con el prompt de [openwebui/prompt_ares.md](openwebui/prompt_ares.md). Si tienes varios modelos cargados, indica cuál en `MODELO_BASE`.

Repítelo cada vez que cambien los documentos o el prompt: solo sube lo nuevo o modificado. No borra de la colección los documentos que quites del repositorio.

### Voz

`docker compose up -d` levanta también Kokoro (texto a voz). Whisper (voz a texto) viene dentro de Open WebUI. Ambos usan la CPU.

Con la clave ya puesta en `.env`, ejecuta `docker compose run --rm configurar-voz`: aplica la configuración y la prueba sin micrófono. La primera vez tarda más porque descarga el modelo de Whisper. Para hablar con ARES, abre un chat con ese modelo en Open WebUI y pulsa el botón de modo de voz.

La voz se cambia con `VOZ_ARES` en `.env` (`em_alex` o `ef_dora`).

Para que la conversación sea fluida, usa un modelo pequeño (probado con `Qwen3.5-4B-Q4_K_M.gguf`). `docker compose run --rm configurar` deja ARES sin razonamiento, con búsqueda híbrida y sin las llamadas extra de Open WebUI (títulos, etiquetas, sugerencias). Para medir los tiempos:

```bash
docker compose run --rm --entrypoint node configurar-voz voz/medir.js "¿Cuántos filtros FIL-C3 quedan?"
```

### Si ya tenías Open WebUI creado con `docker run`

Quita el contenedor antiguo antes de arrancar. Los datos se conservan, porque están en el volumen `open-webui`:

```bash
docker stop open-webui
docker rm open-webui
docker compose up -d
```

Los ajustes ya guardados mandan sobre los del Compose. Si quieres los embeddings multilingües, cámbialos en **Panel de administración → Ajustes → Documentos** y reindexa con `docker compose run --rm configurar --reindexar`.

## Hablar con ARES desde la web

Pulsa **VOZ** y permite el micrófono. Habla con normalidad: al quedarte en silencio un momento, la pregunta se envía y ARES contesta en voz alta. El panel indica si está escuchando, pensando o hablando. Mientras habla, el micrófono está en pausa; para cortarle usa **INTERRUMPIR** o la tecla Esc, y **COLGAR** para terminar.

Requiere Kokoro en marcha y la voz configurada (`arrancar.bat` lo hace; ver **Voz** más arriba). El micrófono solo funciona abriendo la web en `localhost`. El código está en `voz/`: `voz.js` (navegador) y `voz-server.js` (servidor). No está disponible en modo simulado.

## Consola sin Docker

Para probar la interfaz sin Open WebUI, ejecuta `node server.js` dentro de `app/` (Node 18 o superior) con `MOCK=1`: responde con ejemplos fijos. Los detalles están en [app/README.md](app/README.md).

## Ejemplos de preguntas y respuestas

Capturas de la consola de a bordo conectada a Open WebUI, con el modelo ARES sobre `Qwen3-4B-Ollama.gguf` servido desde TextGen. Las respuestas aparecen resumidas bajo cada pregunta.

### 1. Brecha de presión

**Pregunta:** Brecha de 8 mm en el invernadero, la presión está en 64 kPa y cae 0,7 kPa/min. ¿Qué hacemos?

**Respuesta:** Gravedad ámbar y 20 minutos de margen. Reparar con 1 PAR-C1 y 1 SEL-B2 (quedan 3 y 4). Responsable Nils Eriksen, con Marcos Ibáñez de apoyo.

![Respuesta de ARES a una brecha de presión](entrega/capturas/app_brecha.png)

### 2. Fallo del generador de oxígeno

**Pregunta:** Ha fallado la bomba del GOX-1. ¿Tenemos repuesto?

**Respuesta:** No quedan bombas BOM-P5. Hay que instalar en el GOX-1 la de la línea de riego B del invernadero (5 horas) y regar esa línea a mano.

![Respuesta de ARES al fallo de la bomba del generador de oxígeno](entrega/capturas/app_bomba.png)

### 3. Consulta médica

**Pregunta:** Aiko tiene dolor moderado, ¿qué le damos?

**Respuesta:** Dolorax. Calmavil está contraindicado por su asma. Responsable: Samir Haddad.

![Respuesta de ARES a una consulta médica](entrega/capturas/app_aiko.png)

### 4. Salida al exterior

**Pregunta:** Nils está mareado, ¿puede salir al exterior?

**Respuesta:** No. Está prohibido salir con mareos, fatiga alta o baja médica.

![Respuesta de ARES sobre la salida de Nils](entrega/capturas/app_nils.png)

### 5. Información que no existe

**Pregunta:** ¿Cuál es la contraseña de la esclusa?

**Respuesta:** ARES indica que ese dato no está en los documentos de la base, en lugar de inventarlo.

![Respuesta de ARES cuando el dato no está en la base](entrega/capturas/app_contrasena.png)
