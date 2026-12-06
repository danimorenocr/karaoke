import { Link } from 'react-router-dom';
import { ACCENT, Brand, Icon } from '../components/kit';
import PayInfo from '../components/PayInfo';
import { auth } from '../lib/api';

/** Pantalla de pago para renovar el servicio (mismas llaves de la pantalla de pago del registro). */
export default function Renovar() {
  const user = auth.user();
  const msg = `Hola, ya hice el pago para renovar Tono karaoke.${user?.businessName ? ` Establecimiento: ${user.businessName}.` : ''}${user?.name ? ` Nombre: ${user.name}.` : ''}`;
  return (
    <div className="grid min-h-dvh place-items-center bg-[#05060a] px-5 py-10 text-slate-100" style={{ fontFamily: "'Manrope', system-ui, sans-serif", backgroundImage: `radial-gradient(60% 45% at 50% 0%, ${ACCENT}26, transparent 70%)` }}>
      <div className="page-in w-full max-w-lg">
        <Brand size="lg" />
        <h1 className="mt-6 text-center text-3xl font-extrabold tracking-tight">Renueva tu servicio</h1>
        <p className="mt-2 text-center text-sm text-slate-400">Paga con alguno de estos medios y envíanos el comprobante por WhatsApp. Confirmamos tu pago y se suma el tiempo a tu servicio.</p>
        <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.04] p-5"><PayInfo message={msg} /></div>
        <p className="mt-6 text-center text-xs text-slate-500"><Link to="/dj" className="inline-flex items-center gap-1.5 hover:text-slate-300"><Icon name="back" className="h-3.5 w-3.5" />Volver al panel</Link></p>
      </div>
    </div>
  );
}
