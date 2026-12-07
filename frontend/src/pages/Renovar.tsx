import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ACCENT, Brand, Icon } from '../components/kit';
import PayInfo from '../components/PayInfo';
import { api, auth } from '../lib/api';
import { homeFor } from './Login';

/** Cada cuanto se pregunta si ya se confirmo el pago (solo con la cuenta suspendida). */
const POLL_MS = 15_000;

/**
 * Pantalla de pago para renovar el servicio (mismas llaves de la pantalla de pago del registro).
 * Con la cuenta suspendida es la unica pantalla disponible: se revisa el estado cada rato y,
 * cuando el super admin confirma el pago, lleva al panel.
 */
export default function Renovar() {
  const user = auth.user();
  const nav = useNavigate();
  const [suspended, setSuspended] = useState(!!user?.suspended);
  const msg = `Hola, ya hice el pago para renovar Tono karaoke.${user?.businessName ? ` Establecimiento: ${user.businessName}.` : ''}${user?.name ? ` Nombre: ${user.name}.` : ''}`;

  useEffect(() => {
    let alive = true;
    const check = () =>
      api<{ suspended: boolean }>('GET', '/auth/status')
        .then((r) => {
          if (!alive) return;
          auth.setSuspended(r.suspended);
          setSuspended(r.suspended);
          if (!r.suspended && user?.suspended) nav(homeFor(user.role), { replace: true });
        })
        .catch(() => {});
    check();
    const t = setInterval(check, POLL_MS);
    const onFocus = () => check();
    window.addEventListener('focus', onFocus);
    return () => { alive = false; clearInterval(t); window.removeEventListener('focus', onFocus); };
  }, []);

  return (
    <div className="grid min-h-dvh place-items-center bg-[#05060a] px-5 py-10 text-slate-100" style={{ fontFamily: "'Manrope', system-ui, sans-serif", backgroundImage: `radial-gradient(60% 45% at 50% 0%, ${ACCENT}26, transparent 70%)` }}>
      <div className="page-in w-full max-w-lg">
        <Brand size="lg" />
        <h1 className="mt-6 text-center text-3xl font-extrabold tracking-tight">{suspended ? 'Tu servicio está suspendido' : 'Renueva tu servicio'}</h1>
        <p className="mt-2 text-center text-sm text-slate-400">
          {suspended
            ? 'Para volver a usar Tono, paga con alguno de estos medios y envíanos el comprobante por WhatsApp. Apenas confirmemos tu pago, esta pantalla te llevará a tu panel.'
            : 'Paga con alguno de estos medios y envíanos el comprobante por WhatsApp. Confirmamos tu pago y se suma el tiempo a tu servicio.'}
        </p>
        <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.04] p-5"><PayInfo message={msg} /></div>
        {suspended ? (
          <>
            <p className="mt-5 flex items-center justify-center gap-2 text-xs text-slate-400"><span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />Esperando la confirmación del pago…</p>
            <p className="mt-4 text-center text-xs text-slate-500"><button type="button" className="hover:text-slate-300" onClick={() => { auth.clear(); location.href = '/login'; }}>Cerrar sesión</button></p>
          </>
        ) : (
          <p className="mt-6 text-center text-xs text-slate-500"><Link to="/dj" className="inline-flex items-center gap-1.5 hover:text-slate-300"><Icon name="back" className="h-3.5 w-3.5" />Volver al panel</Link></p>
        )}
      </div>
    </div>
  );
}
