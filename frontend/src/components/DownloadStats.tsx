import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { ACCENT, Card, Empty } from './kit';

type Range = 'today' | '7d' | '30d';
const RANGES: [Range, string][] = [['today', 'Hoy'], ['7d', '7 días'], ['30d', '30 días']];

// Colores validados para fondo oscuro (dataviz); siempre acompañados de etiqueta y numero
const OUTCOMES = [
  { key: 'cloud', label: 'Guardadas en la nube', short: 'Nube', color: '#338ced' },
  { key: 'local', label: 'Guardadas en local', short: 'Local', color: '#00a888' },
  { key: 'lost', label: 'Sin recuperar', short: 'Sin recuperar', color: '#eb6263' },
] as const;

const METRICS = [
  { key: 'requests', label: 'Solicitudes' },
  { key: 'played', label: 'Reproducidas' },
  { key: 'sessions', label: 'Noches de karaoke' },
  { key: 'scans', label: 'Escaneos del QR' },
  { key: 'blocked', label: 'Fallidas' },
] as const;
type Metric = (typeof METRICS)[number]['key'];

type Counts = { blocked: number; cloud: number; local: number; lost: number };
type Biz = Counts & { id: string; name: string; requests: number; played: number; scans: number; sessions: number };
type Data = { totals: Counts; businesses: Biz[] };

const share = (n: number, total: number) => (total ? `${Math.round((n / total) * 100)}%` : '—');

/** Aviso fijo del super admin mientras YouTube rechace las descargas del servidor. */
export function CookieAlert() {
  const [a, setA] = useState<{ active: boolean; failures: number; since: string | null; last: string | null } | null>(null);
  useEffect(() => {
    const load = () => { if (!document.hidden) api('GET', '/super/downloads/alert').then(setA).catch(() => {}); };
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, []);
  if (!a?.active) return null;
  const when = (d: string | null) => (d ? new Date(d).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
  return (
    <div role="alert" className="mb-6 rounded-2xl border border-red-400/40 bg-red-500/10 p-4 sm:p-5">
      <p className="font-bold text-red-200">⚠ Las cookies de YouTube dejaron de funcionar (o faltan)</p>
      <p className="mt-1 text-sm text-red-100/90">
        YouTube está rechazando las descargas en la nube: {a.failures} {a.failures === 1 ? 'fallo' : 'fallos'} desde el {when(a.since)} (último: {when(a.last)}).
      </p>
      <p className="mt-2 text-sm text-slate-300">
        Exporta cookies nuevas y actualiza <code className="break-all rounded bg-black/30 px-1">YT_COOKIES_B64</code> en el servicio downloader de Railway. El aviso se quita solo con la siguiente descarga correcta.
      </p>
    </div>
  );
}

function Tile({ label, value, sub, color }: { label: string; value: number; sub: string; color?: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:p-5">
      <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-slate-400">
        {color && <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: color }} />}
        {label}
      </div>
      <div className="mt-2 text-2xl font-extrabold sm:text-3xl">{value}</div>
      <div className="mt-1 text-xs text-slate-500">{sub}</div>
    </div>
  );
}

/** Parte-del-todo en una sola barra: separacion de 2px y la leyenda con numeros esta debajo. */
function OutcomeBar({ t }: { t: Counts }) {
  return (
    <>
      <div className="flex h-6 gap-0.5 overflow-hidden rounded-md">
        {OUTCOMES.filter((o) => t[o.key] > 0).map((o) => (
          <div key={o.key} style={{ flexGrow: t[o.key], flexBasis: 0, minWidth: 4, background: o.color }} title={`${o.label}: ${t[o.key]} (${share(t[o.key], t.blocked)})`} />
        ))}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        {OUTCOMES.map((o) => (
          <li key={o.key} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: o.color }} />
            <span className="text-slate-300">{o.short}</span>
            <span className="font-semibold">{t[o.key]}</span>
            <span className="text-slate-500">{share(t[o.key], t.blocked)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

function Pill({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) {
  return (
    <button onClick={onClick} aria-pressed={on} className="rounded-full border px-4 py-1.5 text-sm font-semibold"
      style={on ? { background: ACCENT, borderColor: ACCENT, color: '#04202a' } : { borderColor: 'rgba(255,255,255,.15)', color: '#cbd5e1' }}>
      {children}
    </button>
  );
}

/** Barras horizontales de una sola serie: el nombre va encima de la barra, asi cabe en un celular. */
function Compare({ list }: { list: Biz[] }) {
  const [metric, setMetric] = useState<Metric>('requests');
  const rows = [...list].sort((a, b) => b[metric] - a[metric] || a.name.localeCompare(b.name));
  const max = Math.max(1, ...rows.map((r) => r[metric]));
  const total = rows.reduce((n, r) => n + r[metric], 0);
  const label = METRICS.find((m) => m.key === metric)!.label;
  return (
    <Card title="Comparativa de uso entre establecimientos">
      <div className="mb-4 flex flex-wrap gap-2">
        {METRICS.map((m) => <Pill key={m.key} on={metric === m.key} onClick={() => setMetric(m.key)}>{m.label}</Pill>)}
      </div>
      {!rows.length ? (
        <Empty>Aún no hay establecimientos.</Empty>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id} title={`${r.name}: ${r[metric]} ${label.toLowerCase()} (${share(r[metric], total)} del total)`}>
              <div className="mb-1 flex justify-between gap-3 text-sm">
                <span className="min-w-0 truncate">{r.name}</span>
                <span className="shrink-0 tabular-nums"><b>{r[metric]}</b> <span className="text-slate-500">{share(r[metric], total)}</span></span>
              </div>
              <div className="h-2.5">
                <div className="h-2.5 rounded-r" style={{ width: r[metric] ? `${Math.max(1, (r[metric] / max) * 100)}%` : 0, background: ACCENT }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

const COLUMNS: [keyof Biz, string][] = [['requests', 'Solicitudes'], ['played', 'Reproducidas'], ['sessions', 'Noches'], ['scans', 'Escaneos'], ['blocked', 'Fallidas'], ['cloud', 'En la nube'], ['local', 'En local'], ['lost', 'Sin recuperar']];

export default function DownloadStats() {
  const [range, setRange] = useState<Range>('7d');
  const [d, setD] = useState<Data | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let dead = false;
    const load = () =>
      api('GET', `/super/downloads?range=${range}&tz=${new Date().getTimezoneOffset()}`)
        .then((r) => !dead && (setD(r), setError('')))
        .catch((e) => !dead && setError(e.message));
    setD(null);
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, 60_000);
    return () => { dead = true; clearInterval(t); };
  }, [range]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {RANGES.map(([k, label]) => <Pill key={k} on={range === k} onClick={() => setRange(k)}>{label}</Pill>)}
      </div>
      {error && <p className="text-sm text-red-400">{error}</p>}
      {!d ? (
        <Empty>Cargando estadísticas…</Empty>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <Tile label="Canciones fallidas" value={d.totals.blocked} sub="YouTube no dejó reproducirlas" />
            {OUTCOMES.map((o) => <Tile key={o.key} label={o.label} value={d.totals[o.key]} color={o.color} sub={d.totals.blocked ? `${share(d.totals[o.key], d.totals.blocked)} de las fallidas` : 'Sin fallos en el periodo'} />)}
          </div>
          <Card title="Qué pasó con las canciones fallidas">
            {d.totals.blocked ? <OutcomeBar t={d.totals} /> : <Empty>No hay canciones fallidas en este periodo.</Empty>}
            <p className="mt-3 text-xs text-slate-500">Se cuenta desde que se activó esta medición. «Sin recuperar» incluye las que aún se están descargando.</p>
          </Card>
          <Compare list={d.businesses} />
          <Card title="Detalle por establecimiento">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="text-[11px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="sticky left-0 bg-[#0d1017] py-2 pr-4 font-semibold">Establecimiento</th>
                    {COLUMNS.map(([k, h]) => <th key={k} className="px-3 py-2 text-right font-semibold">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {[...d.businesses].sort((a, b) => b.requests - a.requests).map((b) => (
                    <tr key={b.id} className="border-t border-white/[0.07]">
                      <th scope="row" className="sticky left-0 max-w-40 truncate bg-[#0d1017] py-2 pr-4 font-semibold">{b.name}</th>
                      {COLUMNS.map(([k]) => <td key={k} className="px-3 py-2 text-right tabular-nums text-slate-300">{b[k]}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
