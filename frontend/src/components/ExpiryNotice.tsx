import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ACCENT } from './kit';
import { DISMISS_KEY, dayKey, expiryText } from '../lib/expiry';

/** Aviso cerrable cuando al servicio le quedan menos de 7 dias; si se cierra, vuelve a salir al dia siguiente. */
export default function ExpiryNotice({ paidUntil, now }: { paidUntil?: string | null; now?: number }) {
  const text = expiryText(paidUntil, now);
  const [closed, setClosed] = useState(() => { try { return localStorage.getItem(DISMISS_KEY) === dayKey(); } catch { return false; } });
  if (text === null || closed) return null;
  return (
    <div role="alert" className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm text-amber-100">
      <div className="min-w-0 flex-1">
        <b className="block text-amber-200">Tu servicio está a punto de vencer</b>
        {text}. Completa tu pago para que no se acabe.
      </div>
      <Link to="/renovar" data-btn="accent" className="rounded-xl px-4 py-2 font-bold text-[#0b1030] hover:brightness-110" style={{ background: ACCENT }}>Ir a pagar</Link>
      <button type="button" aria-label="Cerrar aviso" className="rounded-lg px-2 py-1 text-lg leading-none text-amber-200 hover:bg-white/10" onClick={() => { try { localStorage.setItem(DISMISS_KEY, dayKey()); } catch { /* sin almacenamiento: solo se cierra ahora */ } setClosed(true); }}>×</button>
    </div>
  );
}
