/**
 * Música de fondo del interlude entre canciones de la TV: la pista lofi del proyecto en loop,
 * con fade out calculado sobre el tiempo real que le queda al interlude (no un valor fijo).
 *
 * Vive aparte de los motores de reproducción (YouTube / <video> local) y del AudioContext de los
 * chimes: es un <audio> propio, con su propio volumen, así no interfiere con la canción ni con el micrófono.
 */

export const INTERLUDE_TRACK = '/interlude-lofi.mp3';
export const INTERLUDE_VOLUME = 0.45; // fondo: por debajo de la canción y de la voz de la mesa
const FADE_MIN_MS = 1200; // el fade nunca dura menos que esto (interludes cortos)
const FADE_MAX_MS = 4000; // ni más que esto (interludes largos)
const CUT_MS = 250; // apagado rápido cuando el interlude se corta antes de tiempo

/** Cuánto dura el fade out: una cuarta parte del interlude, entre 1.2 s y 4 s, y nunca más que el interlude entero. */
export function interludeFadeMs(totalMs: number): number {
  if (!(totalMs > 0)) return 0;
  return Math.min(totalMs, Math.min(FADE_MAX_MS, Math.max(FADE_MIN_MS, totalMs * 0.25)));
}

export type InterludeAudio = {
  /** Arranca la pista en loop y programa el fade out con lo que de verdad le queda al interlude. */
  start: (msLeft: number) => void;
  /** Apaga la pista: con micro-fade por defecto, en seco si se pide. */
  stop: (clean?: boolean) => void;
};

export function createInterludeAudio(getEl: () => HTMLAudioElement | null): InterludeAudio {
  let fade: number | null = null; // intervalo del fade en curso
  let fadeAt: ReturnType<typeof setTimeout> | null = null; // cuándo empieza el fade out

  function clearTimers() {
    if (fadeAt) clearTimeout(fadeAt);
    if (fade) clearInterval(fade);
    fadeAt = null;
    fade = null;
  }

  function stop(clean = true) {
    const a = getEl();
    clearTimers();
    if (!a) return;
    if (a.paused) { a.currentTime = 0; a.volume = INTERLUDE_VOLUME; return; }
    if (!clean) { a.pause(); a.currentTime = 0; a.volume = INTERLUDE_VOLUME; return; }
    const from = a.volume;
    const t0 = Date.now();
    fade = window.setInterval(() => {
      const el = getEl();
      if (!el) return;
      const k = Math.min(1, (Date.now() - t0) / CUT_MS);
      el.volume = from * (1 - k);
      if (k >= 1) { clearTimers(); el.pause(); el.currentTime = 0; el.volume = INTERLUDE_VOLUME; }
    }, 40);
  }

  function start(msLeft: number) {
    const a = getEl();
    if (!a) return;
    clearTimers();
    const total = Math.max(0, msLeft);
    const dur = interludeFadeMs(total);
    a.volume = INTERLUDE_VOLUME;
    if (a.paused) {
      a.currentTime = 0;
      a.play().catch(() => { /* el navegador no dejó sonar: el interlude funciona igual */ });
    }
    if (dur <= 0) return;
    fadeAt = setTimeout(() => {
      const t0 = Date.now();
      fade = window.setInterval(() => {
        const el = getEl();
        if (!el) return;
        const k = Math.min(1, (Date.now() - t0) / dur);
        el.volume = INTERLUDE_VOLUME * (1 - k);
        if (k >= 1) { clearTimers(); el.pause(); el.currentTime = 0; el.volume = INTERLUDE_VOLUME; }
      }, 80);
    }, Math.max(0, total - dur));
  }

  return { start, stop };
}
