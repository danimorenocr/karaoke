import { Link } from 'react-router-dom';
import { ACCENT, Brand, Icon } from '../components/kit';
import { PAY_HOLDER, PAY_METHODS, waLink } from '../landing/config';
import { auth } from '../lib/api';

/** Pantalla de pago para renovar el servicio (mismas llaves de la pantalla de pago del registro). */
export default function Renovar() {
  const user = auth.user();
  const msg = `Hola, ya hice el pago para renovar Tono karaoke.${user?.name ? ` Nombre: ${user.name}.` : ''}`;
  return (
    <div className="grid min-h-dvh place-items-center bg-[#05060a] px-5 py-10 text-slate-100" style={{ fontFamily: "'Nunito', system-ui, sans-serif", backgroundImage: `radial-gradient(60% 45% at 50% 0%, ${ACCENT}26, transparent 70%)` }}>
      <div className="page-in w-full max-w-md">
        <Brand size="lg" />
        <h1 className="mt-6 text-center text-3xl font-extrabold tracking-tight">Renueva tu servicio</h1>
        <p className="mt-2 text-center text-sm text-slate-400">Paga con Bre-B o Nequi y envíanos el comprobante por WhatsApp. Confirmamos tu pago y se suma el tiempo a tu servicio.</p>
        <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.04] p-5 text-sm">
          <div className="mb-3 rounded-xl bg-white/[0.05] px-3 py-2.5"><small className="block text-[11px] uppercase tracking-wider text-slate-400">A nombre de</small><b className="break-words">{PAY_HOLDER}</b></div>
          {PAY_METHODS.length ? (
            <ul className="space-y-2">{PAY_METHODS.map((m) => <li key={m.name} className="flex justify-between gap-3"><span className="text-slate-400">{m.name}</span><b>{m.value || 'pídelo por WhatsApp'}</b></li>)}</ul>
          ) : (
            <p className="text-slate-300">Escríbenos por WhatsApp y te enviamos los datos de pago.</p>
          )}
        </div>
        <a href={waLink(msg)} target="_blank" rel="noreferrer" className="mt-5 block rounded-2xl py-3.5 text-center text-base font-bold text-[#0b1030] hover:brightness-110" style={{ background: ACCENT }}>Enviar comprobante por WhatsApp</a>
        <p className="mt-6 text-center text-xs text-slate-500"><Link to="/dj" className="inline-flex items-center gap-1.5 hover:text-slate-300"><Icon name="back" className="h-3.5 w-3.5" />Volver al panel</Link></p>
      </div>
    </div>
  );
}
