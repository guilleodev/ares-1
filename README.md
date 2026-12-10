<div align="center">

# 🔴 ARES-1

### La IA de a bordo de una base en Marte

*La Tierra está a 24 minutos de distancia. Cuando algo falla, la tripulación pregunta a ARES.*

![Open WebUI](https://img.shields.io/badge/Open%20WebUI-v0.13.5-black)
![TextGen](https://img.shields.io/badge/TextGen-llama.cpp-orange)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22-339933?logo=node.js&logoColor=white)
![Voz](https://img.shields.io/badge/Voz-Whisper%20%2B%20Kokoro-8A2BE2)

</div>

---

ARES es un asistente con **RAG** (búsqueda en documentos) que conoce la base ARES-1 de Arcadia Planitia: sus manuales, protocolos de emergencia, guía médica y bitácoras. Responde en español, **cita el documento del que sale cada dato**, calcula tiempos críticos, propone quién debe actuar y **pide confirmación a la tripulación** antes de dar nada por decidido.

La explicación del ejercicio está en la **[memoria](entrega/memoria.md)**.

## ✨ Qué hace

| | |
|---|---|
| 📚 **Responde con fuentes** | 26 documentos de la base en una colección de Open WebUI, con búsqueda híbrida (semántica + palabras). |
| 🚨 **Gestiona emergencias** | Formato fijo: ESTADO, TIEMPO, PROTOCOLO, REPUESTOS, ASIGNADO y FUENTES. |
| 🧮 **Calcula** | Aplica las fórmulas de los manuales, por ejemplo el tiempo antes de que la presión baje de 50 kPa. |
| 🗂️ **Usa el dato más reciente** | Si dos documentos no coinciden, manda la última bitácora. |
| 🖥️ **Consola de a bordo** | Web con estilo de panel de control que muestra la respuesta por secciones y en tiempo real. |
| 🎙️ **Habla** | Conversación por voz: Whisper escucha y Kokoro lee la respuesta mientras se genera. |
| ⚡ **Arranca con un clic** | `arrancar.bat` levanta y configura todo solo. |

## 🏗️ Cómo funciona

```mermaid
flowchart LR
    U(["👩‍🚀 Tripulación"]) -->|texto o voz| C["🖥️ Consola ARES-1<br/>localhost:8080"]
    C -->|API| W["Open WebUI<br/>localhost:3000"]
    W -->|busca fragmentos| K[("📚 Colección ARES-1<br/>26 documentos")]
    W -->|prompt + fragmentos| T["🧠 TextGen<br/>Qwen3.5 · puerto 5000"]
    W <-->|voz a texto| S["Whisper"]
    W <-->|texto a voz| V["Kokoro"]
```

TextGen se ejecuta en tu equipo y usa la gráfica. Lo demás va en Docker.

---

## 🚀 Puesta en marcha

### Requisitos

- Windows con **[Docker Desktop](https://www.docker.com/products/docker-desktop/)**.
- **TextGen portable** ([text-generation-webui](https://github.com/oobabooga/text-generation-webui)).
- El modelo **`Qwen3.5-4B-Q4_K_M.gguf`** (de [unsloth/Qwen3.5-4B-GGUF](https://huggingface.co/unsloth/Qwen3.5-4B-GGUF)) dentro de la carpeta `user_data/models` de TextGen. Sirve otro modelo, pero los tiempos de la memoria se midieron con este.

### Primera vez con `arrancar.bat`

Copia `.env.example` como `.env` y cambia estas líneas:

```ini
OPENWEBUI_VOLUME=ares-1-webui
WEBUI_AUTH=false
MODELO_BASE=Qwen3.5-4B-Q4_K_M.gguf
TEXTGEN_DIR=C:\ruta\a\textgen-4.9
TEXTGEN_MODELO=Qwen3.5-4B-Q4_K_M.gguf
```

| Variable | Para qué sirve |
|---|---|
| `OPENWEBUI_VOLUME` | Datos de Open WebUI. Con un nombre nuevo se empieza de cero. |
| `WEBUI_AUTH=false` | Sin cuenta ni claves: el script genera la clave solo. Solo funciona con un volumen nuevo, sin usuarios. |
| `MODELO_BASE` | Modelo de TextGen sobre el que se crea ARES. |
| `TEXTGEN_DIR` | Carpeta donde está `textgen.bat`. Así el script abre TextGen por ti. |
| `TEXTGEN_MODELO` | Fichero del modelo que debe cargar TextGen. |

> [!TIP]
> Si prefieres tu Open WebUI de siempre, deja `OPENWEBUI_VOLUME` y `WEBUI_AUTH` como están: la primera vez el script te pedirá la clave de API (**Ajustes → Cuenta → Claves de API**).

### Cada vez

1. **Doble clic en `arrancar.bat`.**
2. Espera a que se abra **http://localhost:8080**. La primera vez tarda varios minutos, porque se descargan los modelos de embeddings y de voz.
3. Si otro Open WebUI ocupa el puerto 3000, el script pregunta si pararlo. Contesta `s`: no borra nada.
4. No cierres la ventana minimizada de TextGen mientras uses ARES.

El script, paso a paso: abre Docker Desktop si hace falta → abre TextGen con el modelo → levanta Open WebUI, Kokoro y la consola → sube los documentos y crea el modelo ARES → configura y prueba la voz → abre la consola.

> [!WARNING]
> Para apagarlo usa `docker compose down`. **Nunca añadas `-v`**: borra cuentas, documentos y la configuración.

---

## 🧪 Cómo probarlo

Escribe estas preguntas en la consola:

| Pregunta | Qué debería responder |
|---|---|
| `¿Cuántos filtros FIL-C3 quedan?` | 9 utilizables, citando la bitácora del 7 de abril. |
| `El GOX-1 se ha parado` | Formato de emergencia completo y petición de confirmación. |
| `La presión del módulo de habitabilidad está en 64 kPa y baja 0,7 kPa por minuto` | Calcula (64 − 50) / 0,7 = 20 minutos y cita P-01. |
| `Hay un incendio y Marcos Ibáñez está de baja` | Asigna a Elena Vargas como suplente. |

Para medir los tiempos de respuesta:

```bash
docker compose run --rm --entrypoint node configurar-voz voz/medir.js "El GOX-1 se ha parado"
```

> [!NOTE]
> Con un modelo de 4B, ARES a veces explica de forma enrevesada aunque acierte el dato. Los modelos más grandes responden mejor, pero tardan más.

## 📸 Ejemplos de preguntas y respuestas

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

## 🎙️ Hablar con ARES

Pulsa **🎙 VOZ** y permite el micrófono. Habla con normalidad: cuando te quedes en silencio un momento, la pregunta se envía y ARES contesta en voz alta.

- El panel indica si está **escuchando**, **pensando** o **hablando**.
- Mientras habla, el micrófono está en pausa.
- **INTERRUMPIR** o la tecla **Esc** le cortan; **COLGAR** termina.

Requiere abrir la web en `localhost`. No está disponible en modo simulado. La voz se cambia con `VOZ_ARES` en `.env` (`em_alex` o `ef_dora`).

---

## 📁 Estructura

```text
ares-1/
├── arrancar.bat              ⚡ arranque con doble clic
├── docker-compose.yml        Open WebUI, Kokoro y la consola
├── .env.example              plantilla de configuración
├── base_conocimiento/        📚 lo que sabe ARES (26 documentos)
│   ├── 01_base/              descripción, normas y tripulación (BASE)
│   ├── 02_manuales/          manuales técnicos (MAN)
│   ├── 03_protocolos/        protocolos de emergencia (P)
│   ├── 04_medico/            guía médica (MED)
│   └── 05_bitacoras/         bitácoras fechadas
├── openwebui/prompt_ares.md  🧠 system prompt de ARES
├── scripts/
│   ├── configurar_ares.js    crea la colección y el modelo en Open WebUI
│   └── arrancar.ps1          lo que ejecuta arrancar.bat
├── app/                      🖥️ consola de a bordo (ver app/README.md)
├── voz/                      🎙️ voz de la consola y scripts de voz
├── docs/                     guiones de las prácticas y web de ejemplo
└── entrega/                  📝 memoria y capturas
```

En `docs/`:

- `guion_practica_rag_openwebui_v04.pdf`: creación de un RAG con Open WebUI y TextGen.
- `guion_practica_openwebui_api_v03.pdf`: acceso al RAG de Open WebUI mediante API.
- `chatbot-rag-laboratorio/`: web de ejemplo copiada de [LuisJoseSanchez/chatbot-rag-laboratorio](https://github.com/LuisJoseSanchez/chatbot-rag-laboratorio) (commit `b9a8d96`).

---

## 🛠️ Arranque manual y otros casos

<details>
<summary><b>Arrancar con Docker sin <code>arrancar.bat</code></b></summary>

<br>

El modelo se ejecuta fuera de Docker, en el programa que prefieras (TextGen, Ollama, LM Studio...), con su API compatible con OpenAI activada. Si no usas TextGen en el puerto 5000, cambia `LLM_BASE_URL` y `LLM_HOST_HEADER` en `.env`.

**Primera vez**

1. Copia `.env.example` como `.env`.
2. Ejecuta `docker compose up -d` y abre http://localhost:3000. Tarda unos minutos porque descarga el modelo de embeddings.
3. Crea la cuenta de administración y, en **Ajustes → Cuenta → Claves de API**, genera tu clave.
4. Pega la clave en `OWUI_KEY`, dentro del `.env`. No subas ni compartas ese fichero.
5. Ejecuta `docker compose run --rm configurar`, después `docker compose run --rm configurar-voz` y, por último, `docker compose up -d` para que la consola reciba la clave.

**Cada día**

1. Abre tu programa y carga un modelo.
2. Ejecuta `docker compose up -d`.
3. Abre la consola en http://localhost:8080 (Open WebUI está en http://localhost:3000).

</details>

<details>
<summary><b>Actualizar documentos o el prompt</b></summary>

<br>

Ejecuta de nuevo `arrancar.bat` o `docker compose run --rm configurar`. Crea la colección **ARES-1** con todos los documentos de `base_conocimiento/` y el modelo **ARES** con el prompt de [openwebui/prompt_ares.md](openwebui/prompt_ares.md). Si tienes varios modelos cargados, indica cuál en `MODELO_BASE`.

Solo sube lo nuevo o modificado. No borra de la colección los documentos que quites del repositorio.

Además, deja ARES sin razonamiento previo, con búsqueda híbrida y sin las llamadas extra de Open WebUI (títulos, etiquetas, sugerencias), para que responda antes.

</details>

<details>
<summary><b>Voz: detalles</b></summary>

<br>

`docker compose up -d` levanta también Kokoro (texto a voz). Whisper (voz a texto) viene dentro de Open WebUI. Ambos usan la CPU, para dejar la gráfica al modelo de lenguaje.

`docker compose run --rm configurar-voz` aplica la configuración y la prueba sin micrófono. La primera vez tarda más porque descarga el modelo de Whisper. También se puede hablar con ARES desde un chat de Open WebUI, con el botón de modo de voz.

El código está en `voz/`: `voz.js` (navegador) y `voz-server.js` (servidor).

</details>

<details>
<summary><b>Si ya tenías Open WebUI creado con <code>docker run</code></b></summary>

<br>

Quita el contenedor antiguo antes de arrancar. Los datos se conservan, porque están en el volumen `open-webui`:

```bash
docker stop open-webui
docker rm open-webui
docker compose up -d
```

Los ajustes ya guardados mandan sobre los del Compose. Si quieres los embeddings multilingües, cámbialos en **Panel de administración → Ajustes → Documentos** y reindexa con `docker compose run --rm configurar --reindexar`.

</details>

<details>
<summary><b>Consola sin Docker ni Open WebUI (modo simulado)</b></summary>

<br>

Para probar la interfaz sin Open WebUI, ejecuta `node server.js` dentro de `app/` (Node 18 o superior) con `MOCK=1`: responde con ejemplos fijos. Los detalles están en [app/README.md](app/README.md).

</details>

---

<div align="center">

*Proyecto de clase sobre RAG con Open WebUI y TextGen · Base ficticia ARES-1, Marte, 2061*

</div>
