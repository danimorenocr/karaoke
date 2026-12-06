import { useEffect, useState } from 'react';
import { Icon } from './kit';
import { api } from '../lib/api';
import { cop, usePaymentInfo } from '../landing/config';

/** Datos para pagar el servicio (titular, medios, QR) y boton para enviar el comprobante por WhatsApp. */
export default function PayInfo({ message }: { message: string }) {
  const pi = usePaymentInfo();
  const [plan, setPlan] = useState<{ name: string; price: number } | null>(null);
  useEffect(() => { api('GET', '/auth/my-plan').then((p) => setPlan(p ?? null)).catch(() => {}); }, []);
  return (
    <div className="grid gap-5 md:grid-cols-[auto_minmax(0,1fr)] md:items-start">
      {pi.qrImage && (
        <div className="mx-auto w-fit rounded-2xl bg-white p-3 md:mx-0">
          <img src={pi.qrImage} alt="QR de pago" className="h-48 w-48 object-contain" />
        </div>
      )}
      <div className="grid min-w-0 gap-4 text-sm [overflow-wrap:anywhere]">
        {plan && (
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-xl border border-[color:var(--neon)]/40 bg-[color:var(--neon)]/10 px-4 py-3">
            <span className="min-w-0 break-words text-slate-300">Valor a pagar · Plan {plan.name}</span>
            <span className="shrink-0 font-display text-2xl font-black text-[color:var(--neon)]">{cop(plan.price)}<small className="font-sans text-xs font-normal text-slate-400"> COP/mes</small></span>
          </div>
        )}
        {pi.holder && (
          <div className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3">
            <small className="block text-[11px] uppercase tracking-wider text-slate-400">A nombre de</small>
            <b className="break-words">{pi.holder}</b>
          </div>
        )}
        {pi.methods.length ? (
          <ul className="grid gap-2">
            {pi.methods.map((m) => (
              <li key={m.name} className="grid gap-x-4 gap-y-0.5 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                <span className="min-w-0 break-words text-slate-400">{m.name}</span>
                <b className="min-w-0 break-all sm:text-right">{m.value || 'pídelo por WhatsApp'}</b>
              </li>
            ))}
          </ul>
        ) : !pi.qrImage && <p className="text-slate-300">Escríbenos por WhatsApp y te enviamos los datos de pago.</p>}
        <a href={pi.link(plan ? `${message} Plan ${plan.name} (${cop(plan.price)}).` : message)} target="_blank" rel="noreferrer" className="inline-flex w-fit items-center gap-2 rounded-full px-6 py-2.5 text-sm font-bold text-[#0a0710] shadow-[0_0_28px_-10px_#c0f447] transition hover:brightness-110" style={{ background: '#c0f447' }}>
          <Icon name="external" className="h-4 w-4" />Enviar comprobante por WhatsApp
        </a>
      </div>
    </div>
  );
}
