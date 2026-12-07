import { ReactNode, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { ACCENT, Card, Empty } from './kit';

/** Visitas a la landing y embudo de la prueba gratis (super admin). */

type Range = 'today' | '7d' | '30d';
type Data = {
  totals: { visits: number; visitors: number; trialClicks: number; trialClickers: number; demoClickers: number; trialSignups: number; paidSignups: number };
  daily: { day: string; visitors: number; trialClickers: number; trialSignups: number }[];
  byPage: { page: string; visitors: number; trialClickers: number }[];
  sources: { source: string; visitors: number; trialClickers: number }[];
};

const RANGES: [Range, string][] = [['today', 'Hoy'], ['7d', 'Últimos 7 días'], ['30d', 'Últimos 30 días']];
const PAGE_LABEL: Record<string, string> = { karaoke: 'Landing karaokes', bares: 'Landing bares', inicio: 'Inicio' };
const n = (x: number) => x.toLocaleString('es-CO');
const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '–');
const dayLabel = (iso: string) => {
  const t = new Date(`${iso}T12:00:00`).toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' });
  return t.charAt(0).toUpperCase() + t.slice(1);
};

function Pill({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={on} className="rounded-full border px-4 py-1.5 text-sm font-semibold"
      style={on ? { background: ACCENT, borderColor: ACCENT, color: '#04202a' } : { borderColor: 'rgba(255,255,255,.15)', color: '#cbd5e1' }}>
      {children}
    </button>
  );
}

function Step({ label, value, sub, rate, rateLabel }: { label: string; value: number; sub?: string; rate?: string; rateLabel?: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-white/[0.06] to-white/[0.02] p-5">
      <div className="text-3xl font-extrabold">{n(value)}</div>
      <div className="mt-1 text-xs uppercase tracking-wider text-slate-400">{label}</div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
      {rate && <div className="mt-3 inline-block rounded-full bg-white/[0.07] px-2.5 py-0.5 text-xs font-semibold" style={{ color: ACCENT }}>{rate} <span className="font-normal text-slate-400">{rateLabel}</span></div>}
    </div>
  );
}

/** Lista con barra: personas que vieron la página y cuántas de ellas tocaron "prueba gratis". */
function Breakdown({ rows }: { rows: { key: string; label: string; visitors: number; trialClickers: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.visitors));
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate font-medium">{r.label}</span>
            <span className="shrink-0 tabular-nums text-slate-300">{n(r.visitors)} <span className="text-slate-500">· {n(r.trialClickers)} a la prueba ({pct(r.trialClickers, r.visitors)})</span></span>
          </div>
          <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-white/[0.06]" aria-hidden>
            <span className="block h-full rounded-full" style={{ width: `${Math.max(2, Math.round((r.visitors / max) * 100))}%`, background: ACCENT }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function SiteStats() {
  const [range, setRange] = useState<Range>('7d');
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    let live = true;
    const load = () => api<Data>('GET', `/super/site?range=${range}&tz=${new Date().getTimezoneOffset()}`)
      .then((d) => { if (live) { setData(d); setErr(''); } })
      .catch((e) => { if (live) setErr(e.message); });
    load();
    const t = setInterval(load, 60_000);
    return () => { live = false; clearInterval(t); };
  }, [range]);

  const t = data?.totals;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {RANGES.map(([id, label]) => <Pill key={id} on={range === id} onClick={() => setRange(id)}>{label}</Pill>)}
      </div>

      {err && <Card><Empty>{err}</Empty></Card>}
      {!data || !t ? (
        !err && <Card><Empty>Cargando...</Empty></Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Step label="Personas que entraron" value={t.visitors} sub={`${n(t.visits)} ${t.visits === 1 ? 'visita' : 'visitas'} en total`} />
            <Step label="Le dieron a prueba gratis" value={t.trialClickers} sub={`${n(t.trialClicks)} ${t.trialClicks === 1 ? 'clic' : 'clics'}`} rate={pct(t.trialClickers, t.visitors)} rateLabel="de los que entraron" />
            <Step label="Crearon su prueba" value={t.trialSignups} sub={t.paidSignups ? `+ ${n(t.paidSignups)} registros sin prueba` : undefined} rate={pct(t.trialSignups, t.trialClickers)} rateLabel="de los que le dieron" />
            <Step label="Pidieron demo por WhatsApp" value={t.demoClickers} rate={pct(t.demoClickers, t.visitors)} rateLabel="de los que entraron" />
          </div>

          <Card title="Día a día">
            {data.daily.every((d) => !d.visitors && !d.trialClickers && !d.trialSignups) ? (
              <Empty>Aún no hay visitas en este periodo.</Empty>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[420px] text-left text-sm">
                  <thead className="text-[11px] uppercase tracking-wider text-slate-400">
                    <tr><th className="py-2 pr-4 font-semibold">Día</th><th className="py-2 pr-4 text-right font-semibold">Entraron</th><th className="py-2 pr-4 text-right font-semibold">Prueba gratis</th><th className="py-2 text-right font-semibold">Crearon cuenta</th></tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.07]">
                    {data.daily.map((d) => (
                      <tr key={d.day} className={d.visitors || d.trialClickers || d.trialSignups ? '' : 'text-slate-500'}>
                        <td className="py-2.5 pr-4">{dayLabel(d.day)}</td>
                        <td className="py-2.5 pr-4 text-right tabular-nums">{n(d.visitors)}</td>
                        <td className="py-2.5 pr-4 text-right tabular-nums">{n(d.trialClickers)}</td>
                        <td className="py-2.5 text-right tabular-nums">{n(d.trialSignups)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="Por página">
              {data.byPage.length === 0 ? <Empty>Sin datos todavía.</Empty> : (
                <Breakdown rows={data.byPage.map((r) => ({ key: r.page, label: PAGE_LABEL[r.page] ?? r.page, visitors: r.visitors, trialClickers: r.trialClickers }))} />
              )}
            </Card>
            <Card title="De dónde llegan">
              {data.sources.length === 0 ? <Empty>Sin datos todavía.</Empty> : (
                <Breakdown rows={data.sources.map((r) => ({ key: r.source, label: r.source === 'directo' ? 'Directo (link o escrito a mano)' : r.source, visitors: r.visitors, trialClickers: r.trialClickers }))} />
              )}
            </Card>
          </div>
          <p className="text-xs text-slate-500">
            Cuenta personas (un mismo navegador cuenta una vez), sin robots ni vistas previas de links. No cuenta al personal con sesión abierta.
            Para saber qué campaña funciona, agrega <code className="text-slate-400">?utm_source=instagram</code> (o el nombre que quieras) al link que compartas.
          </p>
        </>
      )}
    </div>
  );
}
