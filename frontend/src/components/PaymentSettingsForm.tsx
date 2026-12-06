import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { Btn, Card, Icon } from './kit';

interface PayMethod { name: string; value: string }
interface Form { whatsapp: string; holder: string; methods: PayMethod[]; qrImage: string | null }

/** Reduce el QR elegido (max 640 px, PNG). */
function resizeQr(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 640 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * k));
      c.height = Math.max(1, Math.round(img.height * k));
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/png'));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo leer la imagen')); };
    img.src = url;
  });
}

const input = 'h-10 w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 text-sm outline-none focus:border-[color:var(--neon)]';

/** Super admin: medios de pago, titular, imagen del QR y WhatsApp al que se envían los comprobantes. */
export default function PaymentSettingsForm({ toast }: { toast: (m: string, err?: boolean) => void }) {
  const [f, setF] = useState<Form | null>(null);
  const [snap, setSnap] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api('GET', '/super/payment-settings').then((d: Form) => { setF(d); setSnap(JSON.stringify(d)); }).catch((e) => toast(e.message, true));
  }, []);
  if (!f) return <Card title="Datos de pago"><p className="p-4 text-center text-sm text-slate-500">Cargando…</p></Card>;
  const dirty = JSON.stringify(f) !== snap;
  const setMethod = (i: number, k: keyof PayMethod, v: string) => setF({ ...f, methods: f.methods.map((m, j) => (j === i ? { ...m, [k]: v } : m)) });

  async function save() {
    if (!f) return;
    setBusy(true);
    try {
      const d: Form = await api('PUT', '/super/payment-settings', f);
      setF(d); setSnap(JSON.stringify(d)); toast('Datos de pago guardados');
    } catch (e: any) { toast(e.message, true); } finally { setBusy(false); }
  }

  return (
    <Card title="Datos de pago" right={
      <button type="button" disabled={!dirty || busy} onClick={save}
        className={`rounded-full border px-5 py-1.5 text-xs font-bold normal-case tracking-normal transition ${dirty ? 'border-transparent bg-[color:var(--neon)] text-[color:var(--neon-foreground)] hover:brightness-110' : 'cursor-default border-white/15 text-slate-500'}`}>
        {busy ? 'Guardando…' : 'Guardar cambios'}
      </button>
    }>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="grid content-start gap-4">
          <label className="grid gap-1.5 text-sm">
            <span className="font-semibold">WhatsApp del comprobante</span>
            <input className={input} inputMode="numeric" placeholder="573001234567" value={f.whatsapp} onChange={(e) => setF({ ...f, whatsapp: e.target.value.replace(/[^\d+\s]/g, '') })} />
            <span className="text-xs text-slate-400">Con el indicativo del país y sin signos (Colombia: 57…). A este número llegan los comprobantes.</span>
          </label>
          <label className="grid gap-1.5 text-sm">
            <span className="font-semibold">A nombre de</span>
            <input className={input} maxLength={120} placeholder="Titular de las cuentas" value={f.holder} onChange={(e) => setF({ ...f, holder: e.target.value })} />
          </label>
          <div className="grid gap-2 text-sm">
            <span className="font-semibold">Medios de pago</span>
            {f.methods.map((m, i) => (
              <div key={i} className="flex items-center gap-2">
                <input className={`${input} max-w-[9rem]`} maxLength={30} placeholder="Nequi" value={m.name} onChange={(e) => setMethod(i, 'name', e.target.value)} />
                <input className={input} maxLength={80} placeholder="Número, llave o cuenta" value={m.value} onChange={(e) => setMethod(i, 'value', e.target.value)} />
                <button type="button" aria-label="Quitar medio de pago" onClick={() => setF({ ...f, methods: f.methods.filter((_, j) => j !== i) })} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-slate-400 hover:bg-white/10 hover:text-red-300"><Icon name="trash" className="h-4 w-4" /></button>
              </div>
            ))}
            {f.methods.length < 8 && <div><Btn type="button" onClick={() => setF({ ...f, methods: [...f.methods, { name: '', value: '' }] })}>+ Agregar medio</Btn></div>}
          </div>
        </div>

        <div className="grid content-start gap-3 text-sm">
          <span className="font-semibold">Imagen del QR de pago</span>
          <div className="grid aspect-square w-48 place-items-center overflow-hidden rounded-2xl border border-white/10 bg-white">
            {f.qrImage ? <img src={f.qrImage} alt="QR de pago" className="h-full w-full object-contain" /> : <span className="px-4 text-center text-xs text-slate-500">Sin QR</span>}
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="cursor-pointer rounded-full border border-white/10 bg-[color:var(--secondary)] px-4 py-2 text-sm font-bold transition hover:border-[color:var(--neon)]/50">
              {f.qrImage ? 'Cambiar imagen' : 'Subir imagen'}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                try { setF({ ...f, qrImage: await resizeQr(file) }); } catch (err: any) { toast(err.message, true); }
              }} />
            </label>
            {f.qrImage && <Btn type="button" kind="danger" onClick={() => setF({ ...f, qrImage: null })}>Quitar</Btn>}
          </div>
          <span className="text-xs text-slate-400">Se muestra a los clientes al pagar: en el registro, en «Renovar» y en la pestaña Pagos de su panel.</span>
        </div>
      </div>
    </Card>
  );
}
