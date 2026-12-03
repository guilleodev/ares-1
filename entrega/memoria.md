# Memoria del ejercicio

## Objetivo

Documentar ARES-1, una base marciana ficticia, y preparar una IA de a bordo que responda usando la información de la base, cite sus fuentes y no invente datos ni procedimientos.

## Proceso

1. Organicé la información de la base en documentos de contexto, manuales, protocolos, guía médica y bitácoras fechadas.
2. Escribí el prompt del sistema de ARES para Open WebUI, definiendo sus fuentes, el formato de respuesta y la necesidad de pedir confirmación humana ante emergencias.
3. Configuré el modelo servido desde TextGen con la colección de conocimiento ARES-1 adjunta. El prompt y los documentos que forman la colección están guardados en este repositorio.

## Resultados

La entrega reúne la base de conocimiento y el prompt del sistema. La configuración documentada pide a ARES responder en español, citar los documentos consultados y reconocer cuándo la información disponible no basta. No se incluyen métricas ni resultados de pruebas funcionales.

## Trabajo pendiente

- [ ] Hacer capturas de todo el proceso de conexión entre TextGen, Open WebUI y la colección de conocimiento.
- [ ] Hacer preguntas de prueba y capturar las respuestas para demostrar que el modelo funciona con RAG y cita sus fuentes.
- [ ] Añadir una base de datos y conectarla también al RAG.

## Capturas

La captura de la carga del modelo está en [capturas/](capturas/). El prompt usado se puede consultar en [prompt_ares.md](../openwebui/prompt_ares.md).
