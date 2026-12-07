import { ReactNode, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { ACCENT, Badge, Btn, Card, Empty } from './kit';

/** Calificaciones de la app (1 a 5 estrellas + comentario) que dejan los clientes al pedir canciones desde el QR. Solo super admin. */

type Stars = '' | 'low' | '1' | '2' | '3' | '4' | '5';
type Data = {
  summary: { total: number; avg: number | null; distribution: number[]; withComment: number; low: number; last30: { total: number; avg: number | null } };
  byBusiness: { id: string; name: string; n: number; avg: number; low: number; last: string }[];
  items: { id: string; rating: number; comment: string | null; at: string; business: string; table: string | null }[];
  total: number;
  page: number;
  pageSize: number;
};

const one = (n: number | null) => (n === null ? '–' : n.toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
const when = (iso: string) => new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const tone = (avg: number | null) => (avg === null ? 'text-slate-300' : avg >= 4 ? 'text-emerald-300' : avg >= 3 ? 'text-amber-300' : 'text-red-300');
const plural = (n: number, single: string, many: string) => `${n.toLocaleString('es-CO')} ${n === 1 ? single : many}`;

function StarRow({ n, className = 'text-base' }: { n: number; className?: string }) {
  return (
    <span className={`leading-none ${className}`} role="img" aria-label={`${n} de 5 estrellas`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} aria-hidden className={i <= n ? (n < 3 ? 'text-red-400' : 'text-amber-300') : 'text-slate-600'}>★</span>
      ))}
    </span>
  );
}

function Pill({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={on} className="rounded-full border px-4 py-1.5 text-sm font-semibold"
      style={on ? { background: ACCENT, borderColor: ACCENT, color: '#04202a' } : { borderColor: 'rgba(255,255,255,.15)', color: '#cbd5e1' }}>
      {children}
    </button>
  );
}

function Stat({ label, value, sub, className = '' }: { label: string; value: ReactNode; sub?: ReactNode; className?: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-white/[0.06] to-white/[0.02] p-5">
      <div className={`text-3xl font-extrabold ${className}`}>{value}</div>
      <div className="mt-1 text-xs uppercase tracking-wider text-slate-400">{label}</div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

export default function AppRatings({ businesses }: { businesses: { id: string; name: string }[] | null }) {
  const [biz, setBiz] = useState('all');
  const [stars, setStars] = useState<Stars>('');
  const [onlyComments, setOnlyComments] = useState(false);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let live = true;
    setLoading(true);
    const qs = new URLSearchParams({ business: biz, stars, comments: onlyComments ? '1' : '', page: String(page) });
    api<Data>('GET', `/super/ratings?${qs}`)
      .then((d) => { if (live) { setData(d); setErr(''); } })
      .catch((e) => { if (live) setErr(e.message); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [biz, stars, onlyComments, page]);

  /** Cualquier cambio de filtro vuelve a la primera pagina. */
  const filter = (f: () => void) => { f(); setPage(1); };
  const pickBusiness = (id: string) => filter(() => { setBiz(id); setStars(''); setOnlyComments(false); });

  const s = data?.summary;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const maxBar = Math.max(1, ...(s?.distribution ?? []));
  const bizName = biz === 'all' ? null : businesses?.find((b) => b.id === biz)?.name ?? data?.byBusiness.find((b) => b.id === biz)?.name ?? 'este establecimiento';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <label className="inline-flex items-center gap-3 text-sm text-slate-300">
          Establecimiento
          <select value={biz} onChange={(e) => pickBusiness(e.target.value)} className="rounded-xl border border-white/10 bg-[#0d1017] px-4 py-2.5 text-slate-100 outline-none focus:border-white/30">
            <option value="all">Todos</option>
            {(businesses ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </label>
        {loading && data && <span className="text-xs text-slate-500" role="status">Actualizando…</span>}
      </div>

      {err && <Card><Empty>{err}</Empty></Card>}

      {!data ? (
        !err && <Card><Empty>Cargando...</Empty></Card>
      ) : !s || s.total === 0 ? (
        <Card>
          <Empty>
            {bizName ? `${bizName} aún no tiene calificaciones.` : 'Aún no hay calificaciones.'} Aparecen cuando un cliente pide una canción desde el QR y califica la app.
          </Empty>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
            <Stat label="Promedio" value={<>{one(s.avg)} <span className="text-amber-300">★</span></>} className={tone(s.avg)} sub={`de ${plural(s.total, 'calificación', 'calificaciones')}`} />
            <Stat label="Últimos 30 días" value={<>{one(s.last30.avg)} <span className="text-amber-300">★</span></>} className={tone(s.last30.avg)} sub={plural(s.last30.total, 'calificación', 'calificaciones')} />
            <Stat label="Calificaciones" value={s.total.toLocaleString('es-CO')} />
            <Stat label="Con comentario" value={s.withComment.toLocaleString('es-CO')} />
            <Stat label="Menos de 3 ★" value={s.low.toLocaleString('es-CO')} className={s.low ? 'text-red-300' : ''} sub={s.total ? `${Math.round((s.low / s.total) * 100)}% del total` : undefined} />
          </div>

          <Card title="Distribución" right={<span className="normal-case tracking-normal text-slate-500">Toca una fila para filtrar</span>}>
            <ul className="space-y-1">
              {[5, 4, 3, 2, 1].map((n) => {
                const c = s.distribution[n - 1];
                const on = stars === String(n);
                return (
                  <li key={n}>
                    <button
                      onClick={() => filter(() => setStars(on ? '' : (String(n) as Stars)))}
                      aria-pressed={on}
                      className={`flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left text-sm transition hover:bg-white/[0.05] ${on ? 'bg-white/[0.08]' : ''}`}
                    >
                      <span className="w-10 shrink-0 font-semibold">{n} <span className={n < 3 ? 'text-red-400' : 'text-amber-300'}>★</span></span>
                      <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]" aria-hidden>
                        <span className="block h-full rounded-full" style={{ width: c ? `${Math.max(2, Math.round((c / maxBar) * 100))}%` : 0, background: n < 3 ? '#f87171' : ACCENT }} />
                      </span>
                      <span className="w-24 shrink-0 text-right tabular-nums text-slate-300">{c.toLocaleString('es-CO')} <span className="text-slate-500">({Math.round((c / s.total) * 100)}%)</span></span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>
        </>
      )}

      {data && s && s.total > 0 && (
        <Card title="Calificaciones y comentarios" right={<span className="normal-case tracking-normal text-slate-500">{plural(data.total, 'resultado', 'resultados')}</span>}>
          <div className="mb-4 flex flex-wrap gap-2">
            <Pill on={stars === ''} onClick={() => filter(() => setStars(''))}>Todas</Pill>
            <Pill on={stars === 'low'} onClick={() => filter(() => setStars(stars === 'low' ? '' : 'low'))}>Menos de 3 ★</Pill>
            {/^[1-5]$/.test(stars) && <Pill on onClick={() => filter(() => setStars(''))}>Solo {stars} ★ ✕</Pill>}
            <Pill on={onlyComments} onClick={() => filter(() => setOnlyComments(!onlyComments))}>Solo con comentario</Pill>
          </div>
          {data.items.length === 0 ? (
            <Empty>No hay calificaciones con estos filtros.</Empty>
          ) : (
            <ul className="divide-y divide-white/[0.07]">
              {data.items.map((r) => (
                <li key={r.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <StarRow n={r.rating} className="text-lg" />
                    <span className="text-xs text-slate-500">{when(r.at)}</span>
                  </div>
                  {r.comment
                    ? <p className="mt-1.5 whitespace-pre-wrap break-words text-sm text-slate-100">{r.comment}</p>
                    : <p className="mt-1.5 text-sm italic text-slate-500">Sin comentario</p>}
                  <div className="mt-1 text-xs text-slate-400">{r.business}{r.table ? ` · ${r.table}` : ''}</div>
                </li>
              ))}
            </ul>
          )}
          {pages > 1 && (
            <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/10 pt-4">
              <Btn disabled={page <= 1 || loading} onClick={() => setPage(page - 1)}>← Anterior</Btn>
              <span className="text-sm text-slate-400">Página {data.page} de {pages}</span>
              <Btn disabled={page >= pages || loading} onClick={() => setPage(page + 1)}>Siguiente →</Btn>
            </div>
          )}
        </Card>
      )}

      {data && biz === 'all' && data.byBusiness.length > 0 && (
        <Card title="Por establecimiento" right={<span className="normal-case tracking-normal text-slate-500">Toca uno para ver sus comentarios</span>}>
          <ul className="divide-y divide-white/[0.07]">
            {data.byBusiness.map((b) => (
              <li key={b.id}>
                <button onClick={() => { pickBusiness(b.id); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="flex w-full items-center gap-4 py-3 text-left transition hover:bg-white/[0.03]">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{b.name}</span>
                    <span className="block text-xs text-slate-500">Última: {when(b.last)}</span>
                  </span>
                  {b.low > 0 && <Badge tone="red">{plural(b.low, 'baja', 'bajas')}</Badge>}
                  <span className="w-20 shrink-0 text-right text-sm text-slate-400">{plural(b.n, 'voto', 'votos')}</span>
                  <span className={`w-16 shrink-0 text-right text-lg font-bold ${tone(b.avg)}`}>{one(b.avg)} <span className="text-amber-300">★</span></span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
