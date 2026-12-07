import { API_URL, auth } from './api';

/**
 * Medicion anonima de la landing (visitas y clics en "prueba gratis") para el super admin.
 * Id aleatorio en el navegador, sin cookies ni IP. No mide al personal con sesion abierta.
 */
const VID_KEY = 'tono_vid';
const SRC_KEY = 'tono_src';

export function visitorId(): string | undefined {
  try {
    let id = localStorage.getItem(VID_KEY);
    if (!id) {
      id = 'v-' + (crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/[^\w-]/g, '').slice(0, 36);
      localStorage.setItem(VID_KEY, id);
    }
    return id;
  } catch {
    return undefined;
  }
}

/** De donde llego en esta visita: ?utm_source=..., o el dominio que lo mando (google, instagram...). Vacio = entro directo. */
function source(): string | undefined {
  try {
    const saved = sessionStorage.getItem(SRC_KEY);
    if (saved !== null) return saved || undefined;
    const utm = new URLSearchParams(location.search).get('utm_source')?.trim().toLowerCase() ?? '';
    let ref = '';
    if (document.referrer) {
      const host = new URL(document.referrer).hostname.replace(/^www\./, '');
      if (host !== location.hostname.replace(/^www\./, '')) ref = host;
    }
    const s = (utm || ref).replace(/[^a-z0-9._-]/g, '').slice(0, 60);
    sessionStorage.setItem(SRC_KEY, s);
    return s || undefined;
  } catch {
    return undefined;
  }
}

export type SiteEvent = 'LANDING_VIEW' | 'TRIAL_CLICK' | 'DEMO_CLICK';

/** Una sola visita por carga de la pagina (React en desarrollo monta dos veces; las dos llegarian juntas al servidor). */
const viewed = new Set<string>();

export function track(type: SiteEvent, page?: string) {
  if (auth.token()) return;
  if (type === 'LANDING_VIEW') {
    if (viewed.has(page ?? '')) return;
    viewed.add(page ?? '');
  }
  try {
    fetch(`${API_URL}/site/event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, visitorId: visitorId(), page, source: source() }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* medir nunca debe romper la pagina */
  }
}
