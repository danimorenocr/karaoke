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
    <div role="alert" className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-[#1b1626] px-4 py-3 shadow-lg">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 border-amber-400 text-amber-400">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
      </span>
      <p className="min-w-0 flex-1 basis-60 text-sm"><span className="font-semibold text-white">Tu servicio está a punto de vencer.</span> <span className="text-slate-400">{text}. Completa tu pago para que no se acabe.</span></p>
      <Link to="/renovar" data-btn="accent" className="rounded-full px-5 py-2 text-sm font-bold text-[#0a0710] hover:brightness-110" style={{ background: ACCENT }}>Ir a pagar</Link>
      <button type="button" aria-label="Cerrar aviso" className="rounded-full px-2.5 py-1 text-lg leading-none text-slate-400 hover:bg-white/10 hover:text-white" onClick={() => { try { localStorage.setItem(DISMISS_KEY, dayKey()); } catch { /* sin almacenamiento: solo se cierra ahora */ } setClosed(true); }}>×</button>
    </div>
  );
}
