/** Aviso de vencimiento del panel DJ: se muestra si faltan menos de 7 dias y reaparece cada dia. */
export const EXPIRY_WARN_DAYS = 7;
const DAY = 86_400_000;

/** Dias que faltan (redondeado hacia arriba), o null si no hay vencimiento / ya venció / aún falta mucho. */
export function daysLeftToWarn(paidUntil: string | Date | null | undefined, now = Date.now()): number | null {
  if (!paidUntil) return null;
  const t = new Date(paidUntil).getTime();
  if (!Number.isFinite(t)) return null;
  const ms = t - now;
  if (ms <= 0 || ms >= EXPIRY_WARN_DAYS * DAY) return null;
  return Math.ceil(ms / DAY);
}

const pad = (n: number) => String(n).padStart(2, '0');
/** Clave del dia local del dispositivo: al cambiar el dia, el aviso cerrado vuelve a salir. */
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const DISMISS_KEY = 'tono-aviso-vencimiento';

/** Texto exacto del aviso: sin redondear "6,5 dias" a "7": menos de 24 h lo dice asi, si no da la fecha de vencimiento. */
export function expiryText(paidUntil: string | Date | null | undefined, now = Date.now()): string | null {
  if (daysLeftToWarn(paidUntil, now) === null) return null;
  const t = new Date(paidUntil as string | Date).getTime();
  if (t - now < DAY) return 'Vence en menos de 24 horas';
  return `Vence el ${new Date(t).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })}`;
}
