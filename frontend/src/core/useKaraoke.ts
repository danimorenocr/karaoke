import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { API_URL, clientId, connectSocket, pub } from '../lib/api';
import { useToast } from '../components/ui';
import { GOOGLE_CSE_ID, GoogleItem } from '../components/GoogleSearch';

/**
 * Motor de karaoke compartido por todas las experiencias: estado de la mesa, busqueda,
 * pedido de canciones, cola y valoracion. Las experiencias solo deciden COMO se ve.
 */

export type Step = 'ask' | 'searching' | 'results' | 'confirm' | 'adding' | 'done' | 'error';
export type Source = 'api' | 'google';

export const WAITING = ['PENDING', 'APPROVED'];
export const HOLDING = [...WAITING, 'PLAYING'];
export const STATUS_LABEL: Record<string, string> = {
  PENDING: 'Esperando al DJ', APPROVED: 'En cola', PLAYING: 'Sonando ahora', COMPLETED: 'Completada',
  REJECTED: 'Rechazada', CANCELLED: 'Cancelada', FAILED: 'No se pudo reproducir',
};
export const LOADING_LINES = ['Agregando tu canción a la cola…', 'Calentando el micrófono…', 'Ya casi, afina la garganta…'];
const DEFAULT_PINK = '#ec4899';
/** El navegador ya califico la app (no se le vuelve a pedir). */
const RATED_KEY = 'tono_app_rated';
/** Con menos de estas estrellas el comentario es obligatorio. */
export const RATING_NEEDS_COMMENT = 3;
export const RATING_MIN_COMMENT = 3; // caracteres

export function useKaraoke(token: string | undefined) {
  const { toast, node: toastNode } = useToast();

  const [state, setState] = useState<any>(null);
  const [invalid, setInvalid] = useState(false);

  const [step, setStep] = useState<Step>('ask');
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  const [kind, setKind] = useState<'KARAOKE' | 'ANY'>('KARAOKE'); // karaoke o normal
  const [results, setResults] = useState<any[]>([]);
  const [picked, setPicked] = useState<{ song: any; source: Source } | null>(null);
  const [doneId, setDoneId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [lineIdx, setLineIdx] = useState(0);

  // Respaldo de Google
  const [googleQuery, setGoogleQuery] = useState('');
  const [googleEver, setGoogleEver] = useState(false);
  const [googleItems, setGoogleItems] = useState<GoogleItem[]>([]);
  const [googleLoading, setGoogleLoading] = useState(false);

  // Calificacion de la app: se pide al pedir cada cancion hasta que la persona califique; despues, nunca mas
  const [rated, setRated] = useState(() => { try { return localStorage.getItem(RATED_KEY) === '1'; } catch { return false; } });
  const [rateNote, setRateNote] = useState<string | null>(null); // abierta = mensaje del pedido que se acaba de hacer

  const load = useCallback(async () => {
    try {
      const st = await pub('GET', `/public/${token}/state?img=url`);
      // El logo llega como direccion versionada: el navegador lo descarga una vez y lo reutiliza
      const lg = st?.business?.logoUrl;
      if (typeof lg === 'string' && lg.startsWith('/')) st.business.logoUrl = API_URL + lg;
      setState(st);
    } catch (e: any) {
      if (e.status === 404) setInvalid(true);
    }
  }, [token]);

  // Cuenta un escaneo por visita (no por cada refresco de datos)
  useEffect(() => {
    try {
      if (sessionStorage.getItem(`karaoke_scan_${token}`)) return;
      sessionStorage.setItem(`karaoke_scan_${token}`, '1');
    } catch { /* sin storage: se cuenta igual */ }
    pub('POST', `/public/${token}/scan`, { clientId: clientId() }).catch(() => {});
  }, [token]);

  useEffect(() => {
    load();
    const off = connectSocket({ tableToken: token }, (name) => {
      if ((name === 'queue.updated' || name === 'connect') && !document.hidden) load(); // oculta: se actualiza al volver
    });
    const poll = setInterval(() => { if (!document.hidden) load(); }, 20000); // respaldo si el socket se cae (no consulta con la pestana oculta)
    const onVisible = () => { if (!document.hidden) load(); }; // al volver a la pestana se actualiza al momento
    document.addEventListener('visibilitychange', onVisible);
    return () => { off(); clearInterval(poll); document.removeEventListener('visibilitychange', onVisible); };
  }, [token, load]);

  useEffect(() => {
    if (step !== 'adding') return;
    setLineIdx(0);
    const t = setInterval(() => setLineIdx((i) => i + 1), 2200);
    return () => clearInterval(t);
  }, [step]);

  // ---------- derivados ----------
  // Modo del local: KARAOKE = la mesa no elige tipo de busqueda; ANY = elige entre karaoke y normal
  const searchMode: 'KARAOKE' | 'ANY' = state?.business?.searchMode === 'ANY' ? 'ANY' : 'KARAOKE';
  const canChooseKind = searchMode === 'ANY';
  // En "solo karaoke" la mesa siempre busca karaoke; en "cualquier musica" arranca en karaoke y la mesa puede cambiar a normal
  useEffect(() => { if (searchMode === 'KARAOKE') setKind('KARAOKE'); }, [searchMode]);
  const brand: string | undefined = state?.business.primaryColor;
  const accent = !brand || brand.toLowerCase() === DEFAULT_PINK ? '#111827' : brand;
  const mine: any[] = state?.mine ?? [];
  const holding = mine.filter((r) => HOLDING.includes(r.status)).length;
  const full = !!state && holding >= state.maxPending;
  const blocked = !state ? '' : !state.session ? 'El karaoke aún no ha comenzado.' : !state.session.open ? 'Las solicitudes están pausadas por ahora.' : '';
  const heldIds = new Set(mine.filter((r) => HOLDING.includes(r.status)).map((r) => r.videoId));
  // Lo que esta en la biblioteca del bar (source LOCAL) va primero
  const sorted = [...results].sort((a, b) => Number(b.source === 'LOCAL' || b.source === 'CLOUD') - Number(a.source === 'LOCAL' || a.source === 'CLOUD') || Number(!!a.risky) - Number(!!b.risky) || (b.viewCount ?? -1) - (a.viewCount ?? -1));
  const showSkeleton = step === 'searching' || (step === 'results' && !!googleQuery && googleLoading && googleItems.length === 0);
  const done = doneId ? mine.find((r) => r.id === doneId) : null;
  const pos = done && state ? state.queue.findIndex((r: any) => r.id === done.id) + 1 : 0;
  const doneText = !done ? 'Tu canción quedó pedida.'
    : done.status === 'PLAYING' ? '¡Está sonando ahora! 🎤'
    : done.status === 'PENDING' ? 'El DJ la revisará en un momento.'
    : pos > 0 ? `Vas en la posición #${pos} de la cola.` : 'Quedó en la cola.';

  // ---------- acciones ----------
  const searchSeq = useRef(0);
  async function runSearch(e?: FormEvent) {
    e?.preventDefault();
    const t = q.trim();
    if (t.length < 3) return;
    setTerm(t);
    setResults([]);
    setGoogleItems([]);
    setGoogleQuery('');
    setErrorMsg('');
    setPicked(null);
    setStep('searching');
    const seq = ++searchSeq.current;
    try {
      const found = await pub('GET', `/public/${token}/search?q=${encodeURIComponent(t)}&mode=${kind}`);
      if (seq !== searchSeq.current) return; // llego una respuesta vieja: ya hay una busqueda mas reciente
      setResults(found);
      setStep('results');
    } catch (err: any) {
      if (seq !== searchSeq.current) return;
      // Cuota agotada o busqueda no configurada: respaldo con Google si esta configurado
      if (GOOGLE_CSE_ID && (err.status === 429 || err.status === 503)) {
        setGoogleEver(true);
        setGoogleQuery(t);
        setStep('results');
      } else {
        setErrorMsg(err.message);
        setStep('error');
      }
    }
  }

  function pick(song: any, source: Source) {
    if (blocked) return toast(blocked, true);
    if (full) return toast(`Tu mesa ya tiene ${holding} canciones sin terminar (máximo ${state.maxPending}).`, true);
    if (heldIds.has(song.videoId)) return toast('Ya pediste esta canción', true);
    setPicked({ song, source });
    setStep('confirm');
  }

  async function confirm() {
    if (!picked) return;
    setStep('adding');
    try {
      let song = picked.song;
      if (picked.source === 'google') {
        // Un video de Google: se valida que se pueda reproducir en la TV antes de pedirlo
        try {
          [song] = await pub('GET', `/youtube/search?q=${encodeURIComponent('https://www.youtube.com/watch?v=' + song.videoId)}`);
        } catch {
          throw new Error('Ese video no se puede reproducir en la TV. Elige otro.');
        }
      }
      const r = await pub('POST', `/public/${token}/requests`, {
        videoId: song.videoId,
        title: song.title,
        channel: song.channelTitle,
        thumbnail: song.thumbnail,
        durationSec: song.durationSec,
        source: song.source === 'LOCAL' ? 'LOCAL' : undefined,
        clientId: clientId(),
      });
      await load();
      // Sin pantalla de "pedir otra": avisa y vuelve directo al buscador
      const msg = r.status === 'PENDING' ? '¡Canción pedida! El DJ la revisará en un momento.' : '¡Canción pedida! Ya está en la cola.';
      // Si aun no califico la app, se le pide ahora (el aviso del pedido va dentro de esa ventana)
      if (rated) toast(msg);
      else setRateNote(msg);
      again();
    } catch (err: any) {
      setErrorMsg(err.message);
      setStep('error');
    }
  }

  /** Vuelve al inicio de la conversacion (nueva busqueda). */
  function again() {
    setStep('ask');
    setQ('');
    setTerm('');
    setResults([]);
    setGoogleItems([]);
    setGoogleQuery('');
    setPicked(null);
    setDoneId(null);
    setErrorMsg('');
  }

  const cancel = async (id: string) => {
    try { await pub('POST', `/public/${token}/requests/${id}/cancel`); await load(); } catch (e: any) { toast(e.message, true); }
  };

  /** Envia la calificacion; si el servidor la rechaza lanza el error (la ventana lo muestra y sigue abierta). */
  const sendRating = async (rating: number, comment: string) => {
    await pub('POST', `/public/${token}/feedback`, { rating, comment: comment.trim() || undefined, clientId: clientId() });
    setRated(true);
    setRateNote(null);
    try { localStorage.setItem(RATED_KEY, '1'); } catch { /* sin storage: no se vuelve a pedir en esta visita */ }
    toast('¡Gracias por calificar la app!');
  };
  // "Ahora no": se cierra y vuelve a salir con la siguiente cancion que pida
  const skipRating = () => setRateNote(null);

  return {
    token, state, invalid, toast, toastNode, accent,
    mine, holding, full, blocked, sorted, showSkeleton, done, doneText,
    step, setStep, q, setQ, kind, setKind, searchMode, canChooseKind, term, picked, errorMsg, setErrorMsg, lineIdx,
    google: { query: googleQuery, ever: googleEver, items: googleItems, setItems: setGoogleItems, setLoading: setGoogleLoading },
    runSearch, pick, confirm, again, cancel,
    rating: { open: !rated && rateNote !== null, note: rateNote, send: sendRating, skip: skipRating },
  };
}

export type Karaoke = ReturnType<typeof useKaraoke>;
export type ExperienceProps = { k: Karaoke };
