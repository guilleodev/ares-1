# Memoria del ejercicio

## Objetivo

Documentar ARES-1, una base marciana ficticia, y preparar una IA de a bordo que responda usando la información de la base, cite sus fuentes y no invente datos ni procedimientos.

## Proceso

1. Organizamos la información de la base en documentos de contexto, manuales, protocolos, guía médica y bitácoras fechadas (`base_conocimiento/`).
2. Escribimos el prompt del sistema de ARES para Open WebUI, definiendo sus fuentes, el formato de respuesta y la necesidad de pedir confirmación humana ante emergencias ([prompt_ares.md](../openwebui/prompt_ares.md)).
3. Configuramos el modelo servido desde TextGen con la colección de conocimiento ARES-1 adjunta. El prompt y los documentos que forman la colección están guardados en este repositorio.
4. Automatizamos la instalación: Docker Compose levanta Open WebUI y el script `scripts/configurar_ares.js` crea la colección, sube los documentos y crea el modelo ARES con el prompt. También ajusta el troceado (fragmentos de 2000 caracteres) y la búsqueda híbrida, y desactiva las llamadas extra de Open WebUI que retrasaban las respuestas.
5. Creamos la consola de a bordo (`app/`), una web que pregunta a ARES a través de la API de Open WebUI, muestra la respuesta por secciones y lista los documentos recuperados.
6. Añadimos conversación por voz (`voz/`): Whisper pasa la voz a texto y Kokoro lee la respuesta en voz alta mientras llega.
7. Reunimos el arranque en `arrancar.bat`: abre TextGen, levanta Docker, configura ARES y la voz y abre la consola.

## Resultados

- ARES responde en español citando los documentos consultados y aplica la regla de que manda la bitácora más reciente. Por ejemplo, para una brecha de tipo B indica las piezas necesarias según el manual y las existencias del recuento del 7 de abril (captura `api_consulta_script.png`).
- Ante una emergencia sigue el formato ESTADO, TIEMPO, PROTOCOLO, REPUESTOS, ASIGNADO y FUENTES, y termina pidiendo confirmación a la tripulación.
- Con `Qwen3.5-4B-Q4_K_M.gguf` en TextGen y una GPU de portátil de 8 GB, la pregunta «El GOX-1 se ha parado» empezó a responderse en unos 4 s; la primera frase sonó a los 5 s y la respuesta completa tardó 22 s (medido con `voz/medir.js`).
- La prueba de voz sin micrófono (`configurar-voz`) genera una frase con Kokoro y Whisper la transcribe correctamente.

Limitaciones: con modelos pequeños, ARES a veces da explicaciones confusas aunque llegue al dato correcto, y puede citar fragmentos poco relacionados con la pregunta. El modelo de 9B de las primeras capturas responde mejor, pero es más lento para conversar por voz.

## Trabajo pendiente

- [x] Hacer capturas de todo el proceso de conexión entre TextGen, Open WebUI y la colección de conocimiento.
- [x] Hacer preguntas de prueba y capturar las respuestas para demostrar que el modelo funciona con RAG y cita sus fuentes.
- [ ] Añadir una base de datos y conectarla también al RAG.

## Capturas

Están en [capturas/](capturas/):

| Captura | Contenido |
|---|---|
| `1.png` | TextGen con el modelo `Qwen3.5-9B-UD-Q4_K_XL.gguf` cargado con llama.cpp. |
| `2.png` | Página del modelo Qwen3.5-9B-GGUF en Hugging Face, de donde se descargó. |
| `3.png` | TextGen arrancado con la API compatible con OpenAI en `http://127.0.0.1:5000/v1`. |
| `textgen_api.png` | Respuesta de `http://127.0.0.1:5000/v1/models`: la API de TextGen que usa Open WebUI. |
| `openwebui_knowledge.png` | Colección de conocimiento ARES-1 en Open WebUI. |
| `openwebui_modelo_ares.png` | Configuración del modelo ARES: modelo base, prompt y colección. |
| `openwebui_chat_modelo.png` | Primera prueba de chat con el modelo desde Open WebUI. |
| `api_consulta_script.png` | Consulta a ARES por la API de Open WebUI con las fuentes recuperadas. |
| `app_brecha.png` | Consola de a bordo: brecha de presión en el invernadero, con el cálculo del tiempo y la asignación. |
| `app_bomba.png` | Consola de a bordo: fallo de la bomba del GOX-1 sin repuesto. |
| `app_aiko.png` | Consola de a bordo: consulta médica teniendo en cuenta el asma de Aiko. |
| `app_nils.png` | Consola de a bordo: prohibición de salir al exterior con mareos. |
| `app_contrasena.png` | Consola de a bordo: ARES reconoce que un dato no está en la base. |
