/**
 * Música de fondo del interlude entre canciones de la TV: la pista lofi del proyecto en loop,
 * con fade out calculado sobre el tiempo real que le queda al interlude (no un valor fijo).
 *
 * Vive aparte de los motores de reproducción (YouTube / <video> local) y del AudioContext de los
 * chimes: es un <audio> propio, con su propio volumen, así no interfiere con la canción ni con el micrófono.
 *
 * La pista se baja a memoria al montar la pantalla (preload), para que al terminar la canción arranque
 * al instante: el arranque no puede depender de la red del local.
 */

export const INTERLUDE_TRACK = '/interlude-lofi.mp3';
export const INTERLUDE_VOLUME = 0.45; // fondo: por debajo de la canción y de la voz de la mesa
const FADE_MIN_MS = 1200; // el fade out nunca dura menos que esto (interludes cortos)
const FADE_MAX_MS = 4000; // ni más que esto (interludes largos)
const FADE_IN_MS = 200; // entrada suave: sin chasquido al empezar
const CUT_MS = 250; // apagado rápido cuando el interlude se corta antes de tiempo

/** Cuánto dura el fade out: una cuarta parte del interlude, entre 1.2 s y 4 s, y nunca más que el interlude entero. */
export function interludeFadeMs(totalMs: number): number {
  if (!(totalMs > 0)) return 0;
  return Math.min(totalMs, Math.min(FADE_MAX_MS, Math.max(FADE_MIN_MS, totalMs * 0.25)));
}

export type InterludeAudio = {
  /** Baja la pista y la deja lista para sonar. Se llama al montar la pantalla, una sola vez. */
  preload: () => void;
  /** Arranca la pista en loop y programa el fade out con lo que de verdad le queda al interlude. */
  start: (msLeft: number) => void;
  /** Apaga la pista: con micro-fade por defecto, en seco si se pide. */
  stop: (clean?: boolean) => void;
};

export function createInterludeAudio(getEl: () => HTMLAudioElement | null): InterludeAudio {
  let inIv: number | null = null; // rampa de entrada
  let outIv: number | null = null; // rampa del fade out
  let outAt: ReturnType<typeof setTimeout> | null = null; // cuándo empieza el fade out
  let cutIv: number | null = null; // rampa del apagado rápido
  let requested = false; // ya pedimos la pista
  let blobUrl: string | null = null;

  function clearIn() { if (inIv) clearInterval(inIv); inIv = null; }
  function clearOut() {
    if (outAt) clearTimeout(outAt);
    if (outIv) clearInterval(outIv);
    outAt = null;
    outIv = null;
  }
  function clearCut() { if (cutIv) clearInterval(cutIv); cutIv = null; }
  function clearTimers() { clearIn(); clearOut(); clearCut(); }

  function preload() {
    if (requested) return;
    requested = true;
    if (typeof fetch !== 'function') return; // el <audio> ya trae la URL como respaldo
    fetch(INTERLUDE_TRACK)
      .then((r) => (r.ok ? r.blob() : null))
      .then((b) => {
        const el = getEl();
        if (!b || !el || !el.paused) return; // nunca cambiamos la fuente si ya está sonando
        blobUrl = URL.createObjectURL(b);
        el.src = blobUrl;
        el.load();
      })
      .catch(() => { /* sin red a tiempo: el <audio> usa su src normal */ });
  }

  function stop(clean = true) {
    const a = getEl();
    clearTimers();
    if (!a) return;
    if (a.paused) { a.currentTime = 0; a.volume = INTERLUDE_VOLUME; return; }
    if (!clean) { a.pause(); a.currentTime = 0; a.volume = INTERLUDE_VOLUME; return; }
    const from = a.volume;
    const t0 = Date.now();
    cutIv = window.setInterval(() => {
      const el = getEl();
      if (!el) return;
      const k = Math.min(1, (Date.now() - t0) / CUT_MS);
      el.volume = from * (1 - k);
      if (k >= 1) { clearCut(); el.pause(); el.currentTime = 0; el.volume = INTERLUDE_VOLUME; }
    }, 40);
  }

  function start(msLeft: number) {
    const a = getEl();
    if (!a) return;
    clearTimers();
    preload(); // por si la pantalla se montó sin red y ahora sí hay
    const total = Math.max(0, msLeft);
    const dur = interludeFadeMs(total);
    if (a.paused) {
      a.currentTime = 0;
      a.volume = 0; // entrada suave
      a.play().then(() => {
        const t0 = Date.now();
        inIv = window.setInterval(() => {
          const el = getEl();
          if (!el) return;
          const k = Math.min(1, (Date.now() - t0) / FADE_IN_MS);
          el.volume = INTERLUDE_VOLUME * k;
          if (k >= 1) clearIn();
        }, 40);
      }).catch(() => { a.volume = INTERLUDE_VOLUME; /* el navegador no dejó sonar: el interlude funciona igual */ });
    } else {
      a.volume = INTERLUDE_VOLUME;
    }
    if (dur <= 0) return;
    outAt = setTimeout(() => {
      const t0 = Date.now();
      outIv = window.setInterval(() => {
        const el = getEl();
        if (!el) return;
        const k = Math.min(1, (Date.now() - t0) / dur);
        el.volume = INTERLUDE_VOLUME * (1 - k);
        if (k >= 1) { clearOut(); el.pause(); el.currentTime = 0; el.volume = INTERLUDE_VOLUME; }
      }, 80);
    }, Math.max(0, total - dur));
  }

  return { preload, start, stop };
}
