// Conversación por voz con ARES. Usa ask(), definida en app/index.html.
// Ciclo: escuchar -> detectar que has callado -> transcribir -> preguntar -> leer frase a frase -> escuchar.
// El micrófono no graba mientras ARES piensa o habla, para que no se oiga a sí mismo.
(() => {
  const SILENCIO_FIN = 1200;   // ms callado para dar la frase por terminada
  const VOZ_MINIMA = 300;      // ms de voz para no tomar un golpe por una pregunta
  const FRASE_MAXIMA = 30000;  // ms
  const PASO = 50;             // ms entre lecturas del micrófono

  const TEXTOS = {
    preparando: 'PREPARANDO MICRÓFONO…',
    escuchando: 'ESCUCHANDO · habla cuando quieras',
    oyendo: 'TE ESTOY OYENDO',
    transcribiendo: 'TRANSCRIBIENDO…',
    pensando: 'ARES ESTÁ PENSANDO…',
    hablando: 'ARES ESTÁ HABLANDO · el micrófono está en pausa',
    ocupado: 'MICRÓFONO EN PAUSA',
  };

  // ---------- Interfaz ----------
  const estilo = document.createElement('style');
  estilo.textContent = `
    .voz-btn { font-family: var(--hud); font-weight: 700; letter-spacing: 2px; cursor: pointer; padding: 0 18px;
      background: transparent; color: var(--cyan); border: 1px solid var(--line-hi); align-self: stretch; }
    .voz-btn[aria-pressed="true"] { background: var(--red); border-color: var(--red); color: #fff; }
    .voz-estado { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; padding: 8px 14px;
      border: 1px solid currentColor; font-family: var(--hud); letter-spacing: 1.5px; font-size: 13px; color: var(--green); }
    .voz-estado[hidden], .voz-cortar[hidden] { display: none; }
    .voz-punto { width: 14px; height: 14px; border-radius: 50%; background: currentColor; flex: none; }
    .voz-estado[data-estado="escuchando"] .voz-punto, .voz-estado[data-estado="oyendo"] .voz-punto { animation: voz-latido 1.2s infinite; }
    .voz-estado[data-estado="oyendo"] { color: var(--cyan); background: rgba(95, 227, 240, .08); }
    .voz-estado[data-estado="preparando"], .voz-estado[data-estado="transcribiendo"],
    .voz-estado[data-estado="pensando"], .voz-estado[data-estado="ocupado"] { color: var(--amber); }
    .voz-estado[data-estado="hablando"] { color: var(--accent); }
    .voz-nivel { flex: 1; height: 6px; background: rgba(255, 255, 255, .08); overflow: hidden; }
    .voz-nivel i { display: block; height: 100%; width: 0; background: currentColor; transition: width .08s; }
    .voz-cortar { cursor: pointer; font: inherit; color: var(--text); background: transparent; border: 1px solid currentColor; padding: 4px 12px; }
    @keyframes voz-latido { 0% { box-shadow: 0 0 0 0 currentColor; } 100% { box-shadow: 0 0 0 10px transparent; } }`;
  document.head.appendChild(estilo);

  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = 'voz-btn';
  boton.setAttribute('aria-pressed', 'false');
  boton.textContent = '🎙 VOZ';
  boton.title = 'Iniciar una conversación por voz';
  sendBtn.before(boton);

  const panel = document.createElement('div');
  panel.className = 'voz-estado';
  panel.hidden = true;
  panel.setAttribute('role', 'status');
  panel.innerHTML = '<span class="voz-punto"></span><span class="voz-texto"></span><span class="voz-nivel"><i></i></span>' +
    '<button type="button" class="voz-cortar" hidden>INTERRUMPIR (Esc)</button>';
  form.prepend(panel);
  const texto = panel.querySelector('.voz-texto');
  const nivel = panel.querySelector('.voz-nivel i');
  const cortar = panel.querySelector('.voz-cortar');

  // ---------- Estado ----------
  let estado = 'apagado';
  let micro, contexto, analizador, muestras, reloj, grabadora;
  let ruido = 0.005, calibrado = 0, vozAcumulada = 0, ultimaVoz = 0, inicio = 0;
  let turno = 0;          // cambia al interrumpir: lo que llegue de un turno anterior se descarta
  let cancelar = null;    // AbortController del turno en curso
  let audio = null, finAudio = null, cola = Promise.resolve(), sintesis = Promise.resolve(), leido = 0;

  function poner(nuevo) {
    estado = nuevo;
    panel.hidden = nuevo === 'apagado';
    panel.dataset.estado = nuevo;
    texto.textContent = TEXTOS[nuevo] || '';
    cortar.hidden = nuevo !== 'pensando' && nuevo !== 'hablando';
  }

  // ---------- Micrófono ----------
  async function encender() {
    boton.disabled = true;
    try {
      micro = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      contexto = new AudioContext();
      await contexto.resume();
      analizador = contexto.createAnalyser();
      analizador.fftSize = 1024;
      muestras = new Float32Array(analizador.fftSize);
      contexto.createMediaStreamSource(micro).connect(analizador);
    } catch (err) {
      apagar();
      addMessage('error', 'MICRÓFONO', `<div class="body">${esc('No puedo usar el micrófono: ' + err.message)}</div>`);
      return;
    } finally {
      boton.disabled = false;
    }
    boton.setAttribute('aria-pressed', 'true');
    boton.textContent = '■ COLGAR';
    boton.title = 'Terminar la conversación por voz';
    ruido = 0; calibrado = 0;
    poner('preparando');
    reloj = setInterval(vigilar, PASO);
  }

  function apagar() {
    interrumpir(false);
    clearInterval(reloj);
    descartarGrabacion();
    micro?.getTracks().forEach((t) => t.stop());
    contexto?.close();
    micro = contexto = null;
    boton.setAttribute('aria-pressed', 'false');
    boton.textContent = '🎙 VOZ';
    boton.title = 'Iniciar una conversación por voz';
    poner('apagado');
  }

  function escuchar() {
    descartarGrabacion();
    const trozos = [];
    grabadora = new MediaRecorder(micro);
    grabadora.ondataavailable = (e) => trozos.push(e.data);
    grabadora.trozos = trozos;
    grabadora.start(250);
    vozAcumulada = 0;
    inicio = ultimaVoz = Date.now();
    poner('escuchando');
  }

  function descartarGrabacion() {
    if (grabadora?.state === 'recording') { grabadora.onstop = null; grabadora.stop(); }
    grabadora = null;
  }

  function volumen() {
    analizador.getFloatTimeDomainData(muestras);
    let suma = 0;
    for (const m of muestras) suma += m * m;
    return Math.sqrt(suma / muestras.length);
  }

  function vigilar() {
    const v = volumen();
    nivel.style.width = `${Math.min(100, v * 500)}%`;

    // Primer medio segundo: medir el ruido de fondo
    if (estado === 'preparando') {
      ruido += v;
      if (++calibrado === 10) { ruido /= calibrado; escuchar(); }
      return;
    }
    // Si hay una pregunta escrita en curso, no escuchar
    if ((estado === 'escuchando' || estado === 'oyendo') && sendBtn.disabled) {
      descartarGrabacion();
      poner('ocupado');
      return;
    }
    if (estado === 'ocupado' && !sendBtn.disabled) return escuchar();
    if (estado !== 'escuchando' && estado !== 'oyendo') return;

    const ahora = Date.now();
    const umbral = Math.min(Math.max(0.015, ruido * 2.5), 0.15);
    if (v > umbral) {
      vozAcumulada += PASO;
      ultimaVoz = ahora;
      if (estado === 'escuchando' && vozAcumulada >= 150) poner('oyendo');
    } else if (estado === 'escuchando') {
      ruido = ruido * 0.95 + v * 0.05;
      vozAcumulada = Math.max(0, vozAcumulada - PASO / 2);
      if (ahora - inicio > 8000) escuchar(); // no acumular silencio
    }
    if (estado === 'oyendo' && (ahora - ultimaVoz > SILENCIO_FIN || ahora - inicio > FRASE_MAXIMA)) terminarFrase();
  }

  function terminarFrase() {
    if (vozAcumulada < VOZ_MINIMA) return escuchar();
    poner('transcribiendo');
    const g = grabadora;
    g.onstop = () => responder(new Blob(g.trozos, { type: g.mimeType }));
    g.stop();
  }

  // ---------- Turno de conversación ----------
  async function responder(grabacion) {
    const mio = ++turno;
    cancelar = new AbortController();
    const { signal } = cancelar;
    try {
      const r = await fetch('/api/transcribe', {
        method: 'POST', headers: { 'Content-Type': grabacion.type || 'audio/webm' }, body: grabacion, signal,
      });
      const datos = await r.json();
      if (!r.ok) throw new Error(datos.error);
      if (mio !== turno) return;
      if (!datos.text) return escuchar();

      poner('pensando');
      cola = sintesis = Promise.resolve();
      leido = 0;
      const respuesta = await ask(datos.text, { signal, onText: (t) => leer(t, false, mio, signal) });
      if (respuesta) leer(respuesta, true, mio, signal);
      await cola;
    } catch (err) {
      if (!signal.aborted) {
        addMessage('error', 'VOZ', `<div class="body">${esc(err.message)}</div>`);
      }
    }
    if (mio === turno && estado !== 'apagado') escuchar();
  }

  // Quita lo que no debe leerse en voz alta: citas, marcas de formato y la línea de fuentes
  function paraVoz(t) {
    return t
      .replace(/\[[^\]\n]*\]/g, '')
      .replace(/\[[^\]\n]*$/, '')
      .replace(/^\s*\**fuentes?( citadas)?\**\s*:.*$/gim, '')
      .replace(/,?\s*id="?\d+"?/g, '')
      .replace(/[*_#`>|]/g, '')
      .replace(/,?\s*(documento|fuente)\s*(?=\))/gi, '')
      .replace(/\(\s*[,;]?\s*\)/g, '')
      .replace(/^\s*-\s+/gm, '')
      .replace(/[ \t]+([.,;:])/g, '$1')
      .replace(/[ \t]{2,}/g, ' ');
  }

  // Manda a leer las frases completas que aún no se hayan leído
  function leer(completo, final, mio, signal) {
    if (mio !== turno) return;
    const limpio = paraVoz(completo);
    const corte = /[.!?…:,](?=\s)|\n/g;
    corte.lastIndex = leido;
    let m;
    while ((m = corte.exec(limpio))) {
      const frase = limpio.slice(leido, m.index + 1).trim();
      // En una coma solo se corta el primer fragmento, para empezar a hablar antes
      if (m[0] === ',' && (leido > 0 || frase.length < 30)) continue;
      // No cortar en el número de una lista ("1." al principio de línea) ni en "Dr."
      const antes = limpio.slice(0, m.index + 1);
      if (frase.length < 20 || /(^|\n)\s*\d+\.$/.test(antes) || /\bDra?\.$/.test(antes)) continue;
      decir(frase, mio, signal);
      leido = m.index + 1;
    }
    if (final) {
      const resto = limpio.slice(leido).trim();
      if (/[\p{L}\p{N}]/u.test(resto)) decir(resto, mio, signal);
      leido = limpio.length;
    }
  }

  function decir(frase, mio, signal) {
    // El audio se genera mientras suena la frase anterior, pero de uno en uno:
    // si se piden varios a la vez, Kokoro (en CPU) los entrega todos juntos y tarde
    const pedido = sintesis.then(() => fetch('/api/speak', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: frase }), signal,
    })).then((r) => (r.ok ? r.blob() : null)).catch(() => null);
    sintesis = pedido;
    cola = cola.then(async () => {
      const sonido = await pedido;
      if (!sonido || mio !== turno) return;
      poner('hablando');
      await reproducir(sonido);
    });
  }

  function reproducir(sonido) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(sonido);
      audio = new Audio(url);
      finAudio = () => { URL.revokeObjectURL(url); audio = finAudio = null; resolve(); };
      audio.onended = audio.onerror = () => finAudio?.();
      audio.play().catch(() => finAudio?.());
    });
  }

  function interrumpir(volverAEscuchar = true) {
    turno++;
    cancelar?.abort();
    audio?.pause();
    finAudio?.();
    if (volverAEscuchar && micro) escuchar();
  }

  boton.addEventListener('click', () => (estado === 'apagado' ? encender() : apagar()));
  cortar.addEventListener('click', () => interrumpir());
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && (estado === 'pensando' || estado === 'hablando')) interrumpir();
  });
  document.getElementById('reset').addEventListener('click', () => { if (estado !== 'apagado') interrumpir(); });

  // Sin Open WebUI (modo simulado) no hay voz
  apiFetch('/api/config').then((r) => r.json()).then((c) => { if (c.mock) boton.remove(); }).catch(() => {});
})();
