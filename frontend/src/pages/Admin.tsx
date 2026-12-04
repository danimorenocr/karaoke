import { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { api } from '../lib/api';
import { useAction, useToast } from '../components/ui';
import StatsPanel from '../components/StatsPanel';
import { EXPERIENCES } from '../experiences';
import { tableTheme, Sparkle } from '../components/art';
import { ACCENT, Badge, Btn, Card, Dialog, Empty, Field, Icon, NavItem, Shell, Toggle } from '../components/kit';

const tableUrl = (token: string) => `${location.origin}/m/${token}`;
const expName = (id: string) => EXPERIENCES.find((x) => x.id === id)?.name ?? id;

const STATUS: Record<string, ['slate' | 'green' | 'red' | 'amber' | 'teal', string]> = {
  PENDING: ['amber', 'Pendiente'],
  APPROVED: ['teal', 'En cola'],
  PLAYING: ['green', 'Sonando'],
  COMPLETED: ['slate', 'Completada'],
  REJECTED: ['red', 'Rechazada'],
  CANCELLED: ['slate', 'Cancelada'],
  FAILED: ['red', 'Falló'],
};

type Tab = 'stats' | 'tables' | 'settings' | 'library' | 'staff' | 'history' | 'payments';

const NAV: (NavItem & { feature?: string })[] = [
  { id: 'stats', label: 'Dashboard', icon: 'home', feature: 'stats' },
  { id: 'tables', label: 'Mesas y QR', icon: 'qr' },
  { id: 'settings', label: 'Configuración', icon: 'gear' },
  { id: 'library', label: 'Biblioteca local', icon: 'music', feature: 'localLibrary' },
  { id: 'staff', label: 'Equipo', icon: 'users', feature: 'staff' },
  { id: 'history', label: 'Historial', icon: 'history', feature: 'history' },
  { id: 'payments', label: 'Pagos', icon: 'card' },
];

const HERO: Record<Tab, [string, string]> = {
  stats: ['Dashboard', 'Mide cómo se vive el karaoke en tu negocio.'],
  tables: ['Mesas y QR', 'Gestiona las mesas, personaliza sus experiencias y descarga sus códigos QR.'],
  settings: ['Configuración', 'Identidad del bar y reglas para las solicitudes de canciones.'],
  library: ['Biblioteca local', 'Videos guardados en el PC del bar: se buscan primero, antes que en YouTube.'],
  staff: ['Equipo', 'Crea cuentas para tus DJs y gestiona su acceso.'],
  payments: ['Pagos', 'Los pagos registrados para tu establecimiento.'],
  history: ['Historial', 'Canciones reproducidas, de 10 en 10. Filtra por las que fallaron o mira todas las solicitudes.'],
};

/** Nombre de la mesa con edicion en el lugar (lapiz -> escribir -> Enter o Guardar). */
function TableName({ name, onSave }: { name: string; onSave: (name: string) => Promise<void> | void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const [saving, setSaving] = useState(false);

  async function save() {
    const v = value.trim();
    if (!v || v === name) { setEditing(false); setValue(name); return; }
    setSaving(true);
    try { await onSave(v); setEditing(false); } finally { setSaving(false); }
  }

  if (!editing) {
    return (
      <div className="flex items-center gap-2">
        <span className="truncate text-2xl font-extrabold">{name}</span>
        <button title="Cambiar nombre" aria-label="Cambiar nombre de la mesa" onClick={() => { setValue(name); setEditing(true); }} className="shrink-0 rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-slate-100">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z" /></svg>
        </button>
      </div>
    );
  }
  return (
    <form className="flex min-w-0 items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <input
        autoFocus
        value={value}
        maxLength={40}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && (setEditing(false), setValue(name))}
        className="min-w-0 flex-1 rounded-lg border border-white/20 bg-white/5 px-2.5 py-1 text-base font-bold outline-none focus:border-white/40"
      />
      <Btn kind="accent" className="!px-2.5 !py-1 text-xs" disabled={saving || !value.trim()}>{saving ? '…' : 'Guardar'}</Btn>
      <Btn type="button" className="!px-2.5 !py-1 text-xs" onClick={() => { setEditing(false); setValue(name); }}><Icon name="x" className="h-4 w-4" /></Btn>
    </form>
  );
}

/** Parte el codigo de la mesa en dos renglones para que quepa en el centro del QR. */
const codeLines = (token: string): [string, string] => [token.slice(0, Math.ceil(token.length / 2)), token.slice(Math.ceil(token.length / 2))];

/** QR de la mesa con su codigo escrito en el centro (correccion de errores alta para que siga leyendose). */
async function qrWithCode(token: string, width: number): Promise<string> {
  const canvas = document.createElement('canvas');
  await QRCode.toCanvas(canvas, tableUrl(token), { width, margin: 1, errorCorrectionLevel: 'H' });
  const g = canvas.getContext('2d')!;
  const [l1, l2] = codeLines(token);
  const box = canvas.width * 0.3, h = canvas.width * 0.17;
  const x = (canvas.width - box) / 2, y = (canvas.height - h) / 2;
  g.fillStyle = '#fff';
  g.beginPath();
  g.roundRect(x, y, box, h, canvas.width * 0.02);
  g.fill();
  g.strokeStyle = '#111';
  g.lineWidth = Math.max(1, canvas.width * 0.004);
  g.stroke();
  g.fillStyle = '#111';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `700 ${canvas.width * 0.058}px ui-monospace, Menlo, Consolas, monospace`;
  g.fillText(l1, canvas.width / 2, canvas.height / 2 - h * 0.22);
  g.fillText(l2, canvas.width / 2, canvas.height / 2 + h * 0.22);
  return canvas.toDataURL('image/png');
}

function Qr({ token, size }: { token: string; size: number }) {
  const [src, setSrc] = useState('');
  useEffect(() => { qrWithCode(token, size * 4).then(setSrc); }, [token, size]);
  return src ? <img src={src} style={{ width: size, height: size }} alt={`Código QR de la mesa (${token})`} /> : <div style={{ width: size, height: size }} className="rounded bg-black/10" />;
}

async function downloadQr(name: string, token: string, kind: 'png' | 'svg') {
  let href: string;
  if (kind === 'png') href = await qrWithCode(token, 1024);
  else {
    let svg = await QRCode.toString(tableUrl(token), { type: 'svg', margin: 2, errorCorrectionLevel: 'H' });
    const n = Number(svg.match(/viewBox="0 0 (\d+)/)?.[1] ?? 0);
    if (n) {
      const [l1, l2] = codeLines(token);
      const w = n * 0.3, h = n * 0.17, x = (n - w) / 2, y = (n - h) / 2;
      const txt = (t: string, dy: number) => `<text x="${n / 2}" y="${n / 2 + dy}" text-anchor="middle" dominant-baseline="central" font-family="monospace" font-weight="700" font-size="${n * 0.058}" fill="#111">${t}</text>`;
      svg = svg.replace('</svg>', `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${n * 0.02}" fill="#fff" stroke="#111" stroke-width="${n * 0.004}"/>${txt(l1, -h * 0.22)}${txt(l2, h * 0.22)}</svg>`);
    }
    href = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  const a = document.createElement('a');
  a.href = href;
  a.download = `qr-${name}.${kind}`;
  a.click();
}

/** PDF con todos los QR (9 por hoja A4, cuadrícula 3×3): cada uno apunta al enlace de su mesa y lleva el nombre de la mesa. */
async function downloadAllQrPdf(tables: any[], bizName: string) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210, H = 297, M = 8, G = 4; // márgenes y separación entre tarjetas
  const cw = (W - 2 * M - 2 * G) / 3, ch = (H - 2 * M - 2 * G) / 3;
  const INK: [number, number, number] = [17, 17, 17];
  const MID: [number, number, number] = [90, 90, 90];
  const LINE: [number, number, number] = [17, 17, 17];
  for (let i = 0; i < tables.length; i++) {
    const t = tables[i];
    const slot = i % 9;
    if (i > 0 && slot === 0) doc.addPage();
    const x = M + (slot % 3) * (cw + G), y = M + Math.floor(slot / 3) * (ch + G);
    const cx = x + cw / 2;
    const png = await qrWithCode(t.qrToken, 900);
    // tarjeta: blanca con borde negro
    doc.setFillColor(255, 255, 255).setDrawColor(...LINE).setLineWidth(0.8).roundedRect(x, y, cw, ch, 4, 4, 'FD');
    // cabecera negra con el nombre de la mesa
    doc.setFillColor(...INK).roundedRect(x, y, cw, 16, 4, 4, 'F').rect(x, y + 8, cw, 8, 'F');
    doc.setTextColor(255).setFont('helvetica', 'bold').setFontSize(String(t.name).length > 12 ? 13 : 17);
    doc.text(String(t.name).toUpperCase(), cx, y + 10.5, { align: 'center', maxWidth: cw - 8 });
    // QR enmarcado
    const qs = cw - 14, qx = x + 7, qy = y + 22;
    doc.setDrawColor(...LINE).setLineWidth(0.4).roundedRect(qx - 2, qy - 2, qs + 4, qs + 4, 3, 3, 'S');
    doc.addImage(png, 'PNG', qx, qy, qs, qs);
    // textos inferiores
    const ty = qy + qs + 9;
    doc.setTextColor(...INK).setFont('helvetica', 'bold').setFontSize(11);
    doc.text('ESCANEA Y CANTA', cx, ty, { align: 'center' });
    doc.setTextColor(...MID).setFont('helvetica', 'normal').setFontSize(8);
    doc.text('Pide tu canción desde tu celular', cx, ty + 5, { align: 'center', maxWidth: cw - 8 });
    doc.setTextColor(140).setFontSize(7);
    doc.text(bizName, cx, y + ch - 4, { align: 'center', maxWidth: cw - 8 });
    if (!t.active) doc.setTextColor(...MID).text('(mesa inactiva)', cx, y + ch - 8, { align: 'center' });
  }
  doc.save(`qr-mesas-${bizName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'bar'}.pdf`);
}

/** Tarjeta de mesa: toma el aspecto de la experiencia que tiene asignada. */
function TableCard({ t, onDetails, selecting = false, selected = false }: { t: any; onDetails: () => void; selecting?: boolean; selected?: boolean }) {
  const th = tableTheme(t.experienceId);
  const ink = th.dark ? 'text-white' : 'text-[#1d1a14]';
  const sub = th.dark ? 'text-white/70' : 'text-[#1d1a14]/65';
  return (
    <article onClick={selecting ? onDetails : undefined} className={`relative overflow-hidden rounded-3xl p-5 shadow-xl transition ${selecting ? 'cursor-pointer' : ''} ${t.active ? '' : 'opacity-60 grayscale'} ${ink}`} style={{ background: th.bg, minHeight: 300, outline: selected ? `3px solid ${ACCENT}` : undefined, outlineOffset: -3 }}>
      {selecting && (
        <span className="absolute right-4 top-4 z-20 grid h-8 w-8 place-items-center rounded-full border-2 shadow-lg" style={selected ? { background: ACCENT, borderColor: ACCENT, color: '#0b1030' } : { background: 'rgba(0,0,0,.45)', borderColor: 'rgba(255,255,255,.7)' }} aria-hidden>
          {selected && <Icon name="check" className="h-5 w-5" />}
        </span>
      )}
      {th.art}
      <h3 className="relative z-10 text-3xl font-extrabold tracking-tight">{t.name}</h3>
      <p className={`relative z-10 mt-1 text-sm ${sub}`}>Experiencia: {expName(t.experienceId)}</p>

      <div className="relative z-10 mt-4 inline-block rounded-2xl bg-white p-2 shadow-md">
        <Qr token={t.qrToken} size={104} />
      </div>

      <div className="relative z-10 mt-4 flex items-center justify-between gap-3">
        <span className={`flex items-center gap-2 text-sm ${sub}`}><Sparkle className="h-4 w-4" />Diseño personalizado</span>
        <button onClick={(e) => { if (selecting) return; e.stopPropagation(); onDetails(); }} className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition hover:brightness-110 ${th.dark ? 'bg-white/15 text-white' : 'bg-white/70 text-[#1d1a14]'}`}>
          Ver detalles <Icon name="arrow" className="h-4 w-4" />
        </button>
      </div>
    </article>
  );
}

/** Cuadricula para elegir el diseno (experiencia) que veran los clientes de la mesa. */
function ExperiencePicker({ value, allowed, onPick }: { value: string; allowed: string[]; onPick: (id: string) => void }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {EXPERIENCES.filter((x) => allowed.length === 0 || x.id === 'classic' || allowed.includes(x.id)).map((x) => {
        const on = x.id === value;
        return (
          <button
            key={x.id}
            type="button"
            onClick={() => !on && onPick(x.id)}
            className="flex items-center gap-3 rounded-xl border p-3 text-left transition hover:bg-white/5"
            style={on ? { borderColor: ACCENT, background: ACCENT + '14' } : { borderColor: 'rgba(255,255,255,.1)' }}
            aria-pressed={on}
          >
            <span className="h-10 w-10 shrink-0 rounded-lg border border-white/10" style={{ background: `linear-gradient(135deg, ${x.swatch[0]} 50%, ${x.swatch[1]} 50%)` }} />
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{x.name}</span>
              <span className="block text-[11px] leading-tight text-slate-400">{x.description}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function TableDetails({ t, allowed, onClose, onPatch, onRotate, onDelete }: { t: any; allowed: string[]; onClose: () => void; onPatch: (d: any, ok?: string) => Promise<void>; onRotate: () => void; onDelete: () => void }) {
  return (
    <Dialog title="Detalles de la mesa" onClose={onClose} wide>
      <div className="grid gap-6 md:grid-cols-[auto_1fr]">
        <div className="flex flex-col items-center gap-3">
          <div className="rounded-2xl bg-white p-3"><Qr token={t.qrToken} size={188} /></div>
          <div className="flex gap-2">
            <Btn className="!px-3 !py-1.5 text-xs" onClick={() => downloadQr(t.name, t.qrToken, 'png')}><Icon name="download" className="mr-1 inline h-3.5 w-3.5" />PNG</Btn>
            <Btn className="!px-3 !py-1.5 text-xs" onClick={() => downloadQr(t.name, t.qrToken, 'svg')}><Icon name="download" className="mr-1 inline h-3.5 w-3.5" />SVG</Btn>
          </div>
          <a className="max-w-[12rem] truncate text-xs hover:underline" style={{ color: ACCENT }} href={tableUrl(t.qrToken)} target="_blank" rel="noreferrer"><span className="inline-flex items-center gap-1">Abrir página de la mesa <Icon name="external" className="h-3 w-3" /></span></a>
        </div>

        <div className="min-w-0 space-y-5">
          <div>
            <div className="mb-1 text-xs uppercase tracking-wider text-slate-400">Nombre</div>
            <TableName name={t.name} onSave={(name) => onPatch({ name }, 'Nombre actualizado')} />
          </div>

          <div>
            <div className="mb-2 text-xs uppercase tracking-wider text-slate-400">Experiencia (diseño que ven los clientes)</div>
            <ExperiencePicker value={t.experienceId} allowed={allowed} onPick={(id) => onPatch({ experienceId: id }, 'Diseño actualizado')} />
          </div>

          <div className="flex flex-wrap gap-2 border-t border-white/10 pt-4">
            <Btn onClick={() => onPatch({ active: !t.active })}>{t.active ? 'Desactivar mesa' : 'Activar mesa'}</Btn>
            <Btn kind="danger" onClick={onRotate}>Revocar y regenerar QR</Btn>
            <Btn kind="danger" onClick={onDelete}><span className="inline-flex items-center gap-2"><Icon name="trash" className="h-4 w-4" />Eliminar mesa</span></Btn>
          </div>
        </div>
      </div>
    </Dialog>
  );
}

function TablesView({ tables, allowed, bizName, onCreate, onCreateBulk, onDelete, onPatch, onRotate }: {
  tables: any[];
  allowed: string[];
  bizName: string;
  onCreateBulk: (d: { prefix: string; from: number; count: number; experienceId: string }) => Promise<void>;
  onCreate: (name: string, experienceId: string) => Promise<void>;
  onDelete: (ids: string[]) => Promise<void>;
  onPatch: (id: string, d: any, ok?: string) => Promise<void>;
  onRotate: (t: any) => void;
}) {
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [bulk, setBulk] = useState(false);
  const [sel, setSel] = useState<Set<string> | null>(null); // modo seleccion (null = apagado)
  const [confirmDel, setConfirmDel] = useState<string[] | null>(null);
  const [delBusy, setDelBusy] = useState(false);
  const [bulkF, setBulkF] = useState({ prefix: 'Mesa', from: 1, count: 10 });
  const [exp, setExp] = useState('classic'); // diseno con el que se crean las mesas nuevas
  const choices = EXPERIENCES.filter((x) => allowed.length === 0 || x.id === 'classic' || allowed.includes(x.id));
  const design = (
    <div>
      <div className="mb-2 text-xs uppercase tracking-wider text-slate-400">Diseño de las mesas nuevas</div>
      <ExperiencePicker value={exp} allowed={allowed} onPick={setExp} />
    </div>
  );
  const [openId, setOpenId] = useState<string | null>(null);

  const [pdfBusy, setPdfBusy] = useState(false);
  const shown = useMemo(
    () => tables.filter((t) => t.name.toLowerCase().includes(q.trim().toLowerCase())),
    [tables, q],
  );
  const open = tables.find((t) => t.id === openId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex min-w-60 flex-1 items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-5 py-3.5 text-slate-400 focus-within:border-white/30">
          <Icon name="search" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar mesa..." className="w-full bg-transparent text-slate-100 outline-none placeholder:text-slate-500" />
        </label>
        <button
          onClick={async () => { setPdfBusy(true); try { await downloadAllQrPdf(tables, bizName); } finally { setPdfBusy(false); } }}
          disabled={tables.length === 0 || pdfBusy}
          className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-5 py-3.5 font-semibold text-slate-100 transition hover:bg-white/10 disabled:opacity-40"
        >
          <Icon name="download" />{pdfBusy ? 'Generando…' : 'Descargar QR en PDF'}
        </button>
        <button
          onClick={() => setSel(sel ? null : new Set())}
          disabled={tables.length === 0}
          aria-pressed={!!sel}
          className="flex items-center gap-2 rounded-2xl border border-white/10 px-5 py-3.5 font-semibold text-slate-100 transition hover:bg-white/10 disabled:opacity-40"
          style={sel ? { background: ACCENT + '22', borderColor: ACCENT + '88' } : { background: 'rgba(255,255,255,.04)' }}
        >
          <Icon name={sel ? 'x' : 'check'} />{sel ? 'Cancelar selección' : 'Seleccionar'}
        </button>
        <button onClick={() => setCreating(true)} className="flex items-center gap-2 rounded-2xl px-6 py-3.5 font-bold text-[#0b1030] shadow-lg transition hover:brightness-110 active:scale-[.98]" style={{ background: ACCENT, boxShadow: `0 8px 30px ${ACCENT}44` }}>
          <Icon name="plus" />Nueva Mesa
        </button>
      </div>

      {sel && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-5 py-3 text-sm">
          <b>{sel.size}</b> seleccionada{sel.size === 1 ? '' : 's'}
          <button className="font-semibold hover:underline" style={{ color: ACCENT }} onClick={() => setSel(new Set(shown.map((t) => t.id)))}>Seleccionar todas{q.trim() ? ' las filtradas' : ''}</button>
          {sel.size > 0 && <button className="text-slate-400 hover:text-slate-200" onClick={() => setSel(new Set())}>Quitar selección</button>}
          <Btn kind="danger" className="ml-auto" disabled={sel.size === 0} onClick={() => setConfirmDel([...sel])}><span className="inline-flex items-center gap-2"><Icon name="trash" className="h-4 w-4" />Eliminar ({sel.size})</span></Btn>
        </div>
      )}

      {tables.length === 0 ? (
        <Card><Empty>Aún no hay mesas. Crea la primera para generar su código QR.</Empty></Card>
      ) : shown.length === 0 ? (
        <Card><Empty>No hay mesas que coincidan con la búsqueda.</Empty></Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
          {shown.map((t) => (
            <TableCard
              key={t.id}
              t={t}
              selecting={!!sel}
              selected={!!sel?.has(t.id)}
              onDetails={() => {
                if (!sel) return setOpenId(t.id);
                const n = new Set(sel);
                if (n.has(t.id)) n.delete(t.id); else n.add(t.id);
                setSel(n);
              }}
            />
          ))}
        </div>
      )}

      <div className="flex items-center gap-3 border-t border-white/[0.07] pt-4 text-sm text-slate-400">
        <Icon name="info" className="h-5 w-5" />Escanea el QR en la mesa para empezar a cantar
      </div>

      {creating && (
        <Dialog title={bulk ? 'Crear varias mesas' : 'Nueva mesa'} onClose={() => setCreating(false)}>
          <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl bg-white/[0.05] p-1">
            {([[false, 'Una mesa'], [true, 'Varias a la vez']] as const).map(([v, label]) => (
              <button key={label} type="button" onClick={() => setBulk(v)} aria-pressed={bulk === v} className="rounded-lg py-2 text-sm font-semibold transition" style={bulk === v ? { background: ACCENT, color: '#0b1030' } : { color: '#cbd5e1' }}>{label}</button>
            ))}
          </div>
          {!bulk ? (
            <form className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); await onCreate(name, exp); setName(''); setCreating(false); }}>
              <Field label="Nombre" placeholder="Ej. Mesa 5" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required autoFocus />
              {choices.length > 1 && design}
              <Btn kind="accent" className="py-3">Crear mesa</Btn>
            </form>
          ) : (
            <form className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); await onCreateBulk({ ...bulkF, experienceId: exp }); setCreating(false); }}>
              <Field label="Nombre base" placeholder="Mesa" value={bulkF.prefix} onChange={(e) => setBulkF({ ...bulkF, prefix: e.target.value })} maxLength={30} required autoFocus />
              <div className="grid grid-cols-2 gap-3">
                <Field label="Empezar en" type="number" min={0} max={9999} value={bulkF.from} onChange={(e) => setBulkF({ ...bulkF, from: Math.max(0, Number(e.target.value) || 0) })} required />
                <Field label="Cantidad (máx. 100)" type="number" min={1} max={100} value={bulkF.count} onChange={(e) => setBulkF({ ...bulkF, count: Math.max(1, Math.min(100, Number(e.target.value) || 1)) })} required />
              </div>
              <p className="rounded-xl bg-white/[0.05] px-4 py-3 text-sm text-slate-300">
                Se crearán <b>{bulkF.count}</b> mesas: <b>{bulkF.prefix.trim() || 'Mesa'} {bulkF.from}</b>{bulkF.count > 1 && <> … <b>{bulkF.prefix.trim() || 'Mesa'} {bulkF.from + bulkF.count - 1}</b></>}. Las que ya existan con ese nombre se omiten.
              </p>
              {choices.length > 1 && design}
              <Btn kind="accent" className="py-3">Crear {bulkF.count} mesas</Btn>
            </form>
          )}
        </Dialog>
      )}
      {open && (
        <TableDetails
          t={open}
          allowed={allowed}
          onClose={() => setOpenId(null)}
          onPatch={(d, ok) => onPatch(open.id, d, ok)}
          onRotate={() => onRotate(open)}
          onDelete={() => setConfirmDel([open.id])}
        />
      )}
      {confirmDel && (
        <Dialog title={confirmDel.length === 1 ? 'Eliminar mesa' : `Eliminar ${confirmDel.length} mesas`} onClose={() => !delBusy && setConfirmDel(null)}>
          <p className="text-sm text-slate-300">
            {confirmDel.length === 1 ? <>Se eliminará <b>{tables.find((t) => t.id === confirmDel[0])?.name}</b></> : <>Se eliminarán <b>{confirmDel.length} mesas</b></>} junto con sus canciones pedidas. Sus códigos QR impresos dejarán de funcionar. No se puede deshacer.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <Btn onClick={() => setConfirmDel(null)} disabled={delBusy}>Cancelar</Btn>
            <Btn kind="danger" disabled={delBusy} onClick={async () => { setDelBusy(true); try { await onDelete(confirmDel); setConfirmDel(null); setOpenId(null); setSel(sel ? new Set() : null); } finally { setDelBusy(false); } }}>{delBusy ? 'Eliminando…' : 'Eliminar'}</Btn>
          </div>
        </Dialog>
      )}
    </div>
  );
}

export default function Admin() {
  const [tab, setTab] = useState<Tab>('tables');
  const [biz, setBiz] = useState<any>(null);
  const [tables, setTables] = useState<any[]>([]);
  const [staff, setStaff] = useState<any[]>([]);
  const [dj, setDj] = useState({ name: '', email: '', password: '' });
  const { toast, node } = useToast();
  const run = useAction(toast);

  const load = useCallback(async () => {
    const b = await api('GET', '/admin/business');
    const has = (f: string) => (b.features ?? []).includes(f);
    const [t, s] = await Promise.all([api('GET', '/admin/tables'), has('staff') ? api('GET', '/admin/staff') : []]);
    setBiz(b); setTables(t); setStaff(s);
  }, []);
  useEffect(() => { load().catch((e) => toast(e.message, true)); }, [load]);

  if (!biz) return <div className="grid min-h-screen place-items-center bg-[#05060a] text-slate-500">Cargando...</div>;
  const reload = (fn: () => Promise<unknown>, ok?: string) => run(async () => { await fn(); if (ok) toast(ok); await load(); });
  const feats: string[] = biz.features ?? [];
  const nav = NAV.filter((n) => !n.feature || feats.includes(n.feature));
  const curTab: Tab = nav.some((n) => n.id === tab) ? tab : 'tables';
  const [title, subtitle] = HERO[curTab];

  return (
    <Shell
      nav={nav}
      active={curTab}
      onNav={(id) => setTab(id as Tab)}
      eyebrow="Administración"
      title={title}
      subtitle={subtitle}
      org={biz.name}
      links={[['/dj', 'Panel DJ', 'dj'], ['/tv', 'Pantalla TV', 'tv']]}
    >
      {curTab === 'stats' && <StatsPanel />}

      {curTab === 'tables' && (
        <TablesView
          tables={tables}
          allowed={feats.includes('designs') ? biz.allowedExperiences ?? [] : ['classic']}
          bizName={biz.name}
          onCreate={(name, experienceId) => reload(() => api('POST', '/admin/tables', { name, experienceId }), 'Mesa creada')}
          onDelete={(ids) => reload(async () => { const r = await api('POST', '/admin/tables/delete', { ids }); toast(`${r.deleted} mesa${r.deleted === 1 ? '' : 's'} eliminada${r.deleted === 1 ? '' : 's'}`); }, '')}
          onCreateBulk={(d) => reload(async () => { const r = await api('POST', '/admin/tables/bulk', d); toast(`${r.created} mesa${r.created === 1 ? '' : 's'} creada${r.created === 1 ? '' : 's'}${r.skipped ? ` · ${r.skipped} ya existían` : ''}`); }, '')}
          onPatch={(id, d, ok) => reload(() => api('PATCH', `/admin/tables/${id}`, d), ok)}
          onRotate={(t) => confirm(`El QR impreso de ${t.name} dejará de funcionar. ¿Generar uno nuevo?`) && reload(() => api('POST', `/admin/tables/${t.id}/rotate-qr`), 'QR regenerado')}
        />
      )}

      {curTab === 'settings' && <Settings biz={biz} onSave={(d) => reload(() => api('PATCH', '/admin/business', d), 'Configuración guardada')} />}

      {curTab === 'library' && <LibraryView toast={toast} />}

      {curTab === 'staff' && (
        <div className="grid gap-6 lg:grid-cols-[2fr_3fr]">
          <Card title="Crear cuenta de DJ">
            <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); reload(async () => { await api('POST', '/admin/staff', dj); setDj({ name: '', email: '', password: '' }); }, 'DJ creado'); }}>
              <Field label="Nombre" value={dj.name} onChange={(e) => setDj({ ...dj, name: e.target.value })} required />
              <Field label="Correo" type="email" value={dj.email} onChange={(e) => setDj({ ...dj, email: e.target.value })} required />
              <Field label="Contraseña" type="password" minLength={8} hint="Mínimo 8 caracteres" value={dj.password} onChange={(e) => setDj({ ...dj, password: e.target.value })} required />
              <Btn kind="accent">Crear DJ</Btn>
            </form>
          </Card>
          <Card title="Equipo" right={<Badge>{staff.length}</Badge>}>
            <div className="divide-y divide-white/5">
              {staff.map((u) => (
                <div key={u.id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-medium">{u.name}</span>
                      <Badge tone={u.role === 'ADMIN' ? 'teal' : 'slate'}>{u.role === 'ADMIN' ? 'Admin' : 'DJ'}</Badge>
                      {!u.active && <Badge tone="red">Inactivo</Badge>}
                    </div>
                    <div className="truncate text-xs text-slate-500">{u.email}</div>
                  </div>
                  {u.role === 'DJ' && <Btn onClick={() => reload(() => api('PATCH', `/admin/staff/${u.id}/active`, { active: !u.active }))}>{u.active ? 'Desactivar' : 'Activar'}</Btn>}
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {curTab === 'history' && <HistoryView toast={toast} />}
      {curTab === 'payments' && <PaymentsView />}
      {node}
    </Shell>
  );
}

const HISTORY_FILTERS: [string, string][] = [['played', 'Reproducidas'], ['failed', 'Con fallo'], ['all', 'Todas']];

/** Historial paginado (10 por pagina) con filtro: reproducidas, con fallo o todas. */
const cop = (n: number) => '$' + n.toLocaleString('es-CO');

function PaymentsView() {
  const [data, setData] = useState<{ items: any[]; count: number; total: number; limit: number } | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { api('GET', '/admin/payments').then(setData).catch((e) => setErr(e.message)); }, []);
  if (err) return <Card title="Pagos"><Empty>{err}</Empty></Card>;
  if (!data) return <Card title="Pagos"><Empty>Cargando...</Empty></Card>;
  const rows = data.items;
  return (
    <Card title="Pagos">
      {rows.length === 0 ? <Empty>Aún no hay pagos registrados.</Empty> : (
        <>
          <p className="mb-3 text-sm text-slate-400">{data.count} pago{data.count === 1 ? '' : 's'} · Total {cop(data.total)}{data.count > rows.length ? ` · Mostrando los últimos ${rows.length}` : ''}</p>
          <ul className="grid gap-2">
            {rows.map((r) => (
              <li key={r.id} className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-bold">{r.amount === 0 ? 'Prueba gratis' : cop(r.amount)}</span>
                  <span className="text-xs text-slate-400">{new Date(r.createdAt).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                </div>
                <div className="mt-1 text-slate-300">{r.days ? `${r.days} días` : 'Sin límite'}</div>
                <div className="text-xs text-slate-400">Pagado hasta: {r.paidUntil ? new Date(r.paidUntil).toLocaleDateString('es-CO') : 'Sin vencimiento'}</div>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

function HistoryView({ toast }: { toast: (m: string, err?: boolean) => void }) {
  const [filter, setFilter] = useState('played');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: any[]; total: number; pageSize: number } | null>(null);

  useEffect(() => {
    let dead = false;
    setData(null);
    api('GET', `/admin/history?filter=${filter}&page=${page}`)
      .then((d) => { if (!dead) setData(d); })
      .catch((e) => { if (!dead) toast(e.message, true); });
    return () => { dead = true; };
  }, [filter, page]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <Card title="Historial de canciones">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {HISTORY_FILTERS.map(([id, label]) => (
          <button key={id} type="button" onClick={() => { setFilter(id); setPage(1); }}
            className="rounded-full border px-3 py-1.5 text-sm font-medium"
            style={filter === id ? { background: ACCENT, borderColor: ACCENT, color: '#04202a' } : { borderColor: 'rgba(255,255,255,.15)', color: '#cbd5e1' }}>
            {label}
          </button>
        ))}
        {data && <span className="ml-auto text-xs text-slate-500">{data.total} en total</span>}
      </div>
      {!data ? (
        <p className="p-6 text-center text-sm text-slate-500">Cargando...</p>
      ) : data.items.length === 0 ? (
        <Empty>{filter === 'failed' ? 'No hay canciones con fallo.' : filter === 'played' ? 'Todavía no se ha reproducido ninguna canción.' : 'Todavía no hay solicitudes.'}</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] text-sm">
            <thead className="text-left text-xs uppercase text-slate-500">
              <tr><th className="pb-2 font-medium">Fecha</th><th className="pb-2 font-medium">Canción</th><th className="pb-2 font-medium">Mesa</th><th className="pb-2 text-right font-medium">Estado</th></tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {data.items.map((r) => {
                const [tone, label] = STATUS[r.status] ?? ['slate', r.status];
                return (
                  <tr key={r.id}>
                    <td className="whitespace-nowrap py-2.5 pr-4 text-slate-500">{new Date(r.requestedAt).toLocaleString()}</td>
                    <td className="max-w-0 truncate py-2.5 pr-4">{r.title}</td>
                    <td className="whitespace-nowrap py-2.5 pr-4 text-slate-400">{r.table.name}</td>
                    <td className="py-2.5 text-right"><Badge tone={tone}>{label}</Badge></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {data && data.total > data.pageSize && (
        <div className="mt-4 flex items-center justify-between text-sm">
          <Btn type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Anterior</Btn>
          <span className="text-slate-400">Página {page} de {pages}</span>
          <Btn type="button" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Siguiente</Btn>
        </div>
      )}
    </Card>
  );
}

/** Emparejar el agente local (programa que corre en el PC del bar y sirve los videos de una carpeta). */
function LibraryView({ toast }: { toast: (m: string, err?: boolean) => void }) {
  const [st, setSt] = useState<{ enabled: boolean; paired: boolean; connected: boolean; count: number } | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let dead = false;
    const tick = () => api('GET', '/agent/status').then((s) => { if (!dead) setSt(s); }).catch(() => {});
    tick();
    const t = setInterval(tick, 3000);
    api('GET', '/agent/token').then((r) => { if (!dead) setToken(r.token); }).catch(() => {});
    return () => { dead = true; clearInterval(t); };
  }, []);

  async function generate() {
    if (token && !confirm('El agente que está conectado ahora dejará de funcionar hasta que le pegues el token nuevo. ¿Generar uno nuevo?')) return;
    setBusy(true);
    try { const r = await api('POST', '/agent/token'); setToken(r.token); setShow(true); toast('Token generado'); }
    catch (e: any) { toast(e.message, true); }
    finally { setBusy(false); }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[2fr_3fr]">
      <Card title="Estado del agente">
        <div className="grid gap-3">
          <div className="flex items-center gap-2">
            {st?.connected ? <Badge tone="green">Conectado</Badge> : <Badge tone="red">{st?.paired || token ? 'Desconectado' : 'Sin emparejar'}</Badge>}
            {st?.connected && <Badge tone="teal">{st.count} canciones</Badge>}
          </div>
          <p className="text-sm text-slate-400">
            {st?.connected
              ? 'Cuando alguien busque una canción, se mira primero en la carpeta del bar. Si no hay coincidencias, se busca en YouTube.'
              : 'Mientras el agente no esté conectado, las búsquedas van directo a YouTube.'}
          </p>
        </div>
      </Card>
      <Card title="Emparejar el agente">
        <ol className="grid list-decimal gap-3 pl-5 text-sm text-slate-300">
          <li>En el PC del bar, abre el agente (<code className="rounded bg-white/10 px-1">npm start</code> en la carpeta <code className="rounded bg-white/10 px-1">agent</code>) y entra a <code className="rounded bg-white/10 px-1">http://localhost:4545</code>.</li>
          <li>Elige la carpeta con los videos. El nombre de cada archivo es lo que se busca (por ejemplo <i>Artista - Canción.mp4</i>).</li>
          <li>Pega este token y pulsa «Guardar y conectar».</li>
        </ol>
        <div className="mt-4 grid gap-2">
          {token ? (
            <div className="flex items-center gap-2">
              <input readOnly value={show ? token : '•'.repeat(24)} onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/30 px-3 py-2 font-mono text-xs" />
              <Btn onClick={() => setShow((s) => !s)}>{show ? 'Ocultar' : 'Ver'}</Btn>
              <Btn onClick={() => { navigator.clipboard?.writeText(token).then(() => toast('Token copiado'), () => toast('No se pudo copiar', true)); }}>Copiar</Btn>
            </div>
          ) : (
            <p className="text-sm text-slate-500">Aún no hay token.</p>
          )}
          <div><Btn kind="accent" disabled={busy} onClick={generate}>{token ? 'Generar token nuevo' : 'Generar token'}</Btn></div>
        </div>
      </Card>
    </div>
  );
}

/** Reduce la imagen elegida (max 1920 px, JPEG) para que pese poco al guardarla. */
function resizeBanner(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1920 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      const g = c.getContext('2d')!;
      g.fillStyle = '#000';
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo leer la imagen')); };
    img.src = url;
  });
}

/** Reduce el logo (max 384 px, PNG con transparencia). */
function resizeLogo(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 384 / Math.max(img.width, img.height));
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

function Settings({ biz, onSave }: { biz: any; onSave: (d: any) => void }) {
  const has = (id: string) => (biz.features ?? []).includes(id);
  const [banner, setBanner] = useState<string | null>(biz.tvBanner ?? null);
  const [logo, setLogo] = useState<string | null>(biz.logoUrl ?? null);
  const [logoDirty, setLogoDirty] = useState(false);
  const [bannerDirty, setBannerDirty] = useState(false);
  const [bannerErr, setBannerErr] = useState('');
  const [f, setF] = useState({ name: biz.name, primaryColor: biz.primaryColor, maxPendingPerTable: biz.maxPendingPerTable, autoApprove: biz.autoApprove, showQueue: biz.showQueue !== false, autoDownload: biz.autoDownload !== false, cloudDownload: biz.cloudDownload !== false, voteMode: !!biz.voteMode, voteSec: biz.voteSec ?? 15, voteScope: (biz.voteScope ?? 'SONG') as 'SONG' | 'TABLE', searchMode: biz.searchMode as 'KARAOKE' | 'ANY', tvInterludeSec: biz.tvInterludeSec ?? 8, queueResumeSec: biz.queueResumeSec ?? 15 });
  return (
    <form
      className="grid gap-6 lg:grid-cols-2"
      onSubmit={(e) => { e.preventDefault(); onSave({ name: f.name, showQueue: f.showQueue, cloudDownload: f.cloudDownload, queueResumeSec: Math.max(0, Math.min(600, Math.round(Number(f.queueResumeSec) || 0))), ...(has('localLibrary') ? { autoDownload: f.autoDownload } : {}), maxPendingPerTable: Number(f.maxPendingPerTable), ...(has('autoApprove') ? { autoApprove: f.autoApprove } : {}), ...(has('voting') ? { voteMode: f.voteMode, voteScope: f.voteScope, voteSec: Math.max(5, Math.min(60, Math.round(Number(f.voteSec) || 15))) } : {}), ...(has('searchAny') ? { searchMode: f.searchMode } : {}), ...(has('branding') ? { primaryColor: f.primaryColor, ...(logoDirty ? { logoUrl: logo } : {}) } : {}), ...(has('tvBanner') ? { tvInterludeSec: Math.max(0, Math.min(60, Math.round(Number(f.tvInterludeSec) || 0))), ...(bannerDirty ? { tvBanner: banner } : {}) } : {}) }); }}
    >
      <Card title="Identidad del bar">
        <div className="grid gap-4">
          <Field label="Nombre" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
          {!has('branding') ? <p className="rounded-xl border border-dashed border-white/15 p-3 text-sm text-slate-400">No incluido en tu plan. Escríbenos para mejorarlo.</p> : (<>
          <div className="grid gap-1.5 text-sm">
            <span className="font-medium text-slate-300">Logo del local (opcional)</span>
            <div className="flex flex-wrap items-center gap-3">
              <div className="grid h-20 w-20 place-items-center overflow-hidden rounded-xl border border-white/10 bg-black">
                {logo ? <img src={logo} alt="Logo" className="h-full w-full object-contain" /> : <span className="px-1 text-center text-[10px] text-slate-500">Sin logo</span>}
              </div>
              <label className="cursor-pointer rounded-xl bg-white/10 px-4 py-2 font-semibold hover:bg-white/15">
                {logo ? 'Cambiar logo' : 'Subir logo'}
                <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  try { setLogo(await resizeLogo(file)); setLogoDirty(true); setBannerErr(''); } catch (err: any) { setBannerErr(err.message); }
                }} />
              </label>
              {logo && <Btn type="button" kind="danger" onClick={() => { setLogo(null); setLogoDirty(true); }}>Quitar</Btn>}
            </div>
            <span className="text-xs text-slate-500">Se muestra en las esquinas de la TV, en el aviso entre canciones y en el centro del vinilo de los clientes.{logoDirty ? ' Pulsa «Guardar cambios» para aplicarlo.' : ''}</span>
          </div>
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium text-slate-300">Color principal</span>
            <div className="flex items-center gap-3">
              <input type="color" className="h-11 w-16 cursor-pointer rounded-lg border border-white/10 bg-transparent" value={f.primaryColor} onChange={(e) => setF({ ...f, primaryColor: e.target.value })} />
              <span className="text-xs text-slate-500">{f.primaryColor} · se usa en la pantalla de los clientes</span>
            </div>
          </label>
          </>)}
        </div>
      </Card>
      <Card title="Reglas de solicitudes">
        <div className="grid gap-4">
          <Field label="Canciones en espera por mesa" type="number" min={1} max={20} hint="Cuántas puede tener una mesa a la vez" value={f.maxPendingPerTable} onChange={(e) => setF({ ...f, maxPendingPerTable: Number(e.target.value) })} />
          <Field label="Cuenta regresiva al vaciarse la cola (segundos)" type="number" min={0} max={600} hint="Por defecto 15. Si la cola se vacía y pasa este tiempo sin canciones, las nuevas ya no suenan solas: esperan a que el DJ pulse «Reanudar cola» en su panel. Pon 0 para que esperen de inmediato." value={f.queueResumeSec} onChange={(e) => setF({ ...f, queueResumeSec: Number(e.target.value) })} />
          <div className="grid gap-1.5 text-sm">
            <span className="font-medium text-slate-300">¿Qué pueden buscar los clientes?</span>
            <div className="grid grid-cols-2 gap-2">
              {([['KARAOKE', 'Solo karaoke', 'Busca versiones karaoke'], ['ANY', 'Cualquier música', 'Cualquier video de música']] as const).map(([k, title, hint]) => (
                <button
                  key={k}
                  type="button"
                  disabled={k === 'ANY' && !has('searchAny')}
                  onClick={() => setF({ ...f, searchMode: k })}
                  className="rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-40"
                  style={(has('searchAny') ? f.searchMode : 'KARAOKE') === k ? { borderColor: ACCENT, background: ACCENT + '1a' } : { borderColor: 'rgba(255,255,255,.1)' }}
                >
                  <span className="block font-semibold">{title}</span>
                  <span className="block text-xs text-slate-500">{k === 'ANY' && !has('searchAny') ? 'No incluido en tu plan' : hint}</span>
                </button>
              ))}
            </div>
          </div>
          <Toggle
            disabled={!has('autoApprove')}
            checked={!(f.autoApprove && has('autoApprove'))}
            onChange={(v) => setF({ ...f, autoApprove: !v })}
            label="El DJ debe aprobar cada solicitud"
            hint="Si lo desactivas, las canciones pasan directo a la cola y suenan sin revisión."
          />
          <Toggle
            checked={f.showQueue}
            onChange={(v) => setF({ ...f, showQueue: v })}
            label="Mostrar la cola en el celular de los clientes"
            hint="Si lo desactivas, el celular solo muestra la canción que está sonando y la que sigue."
          />
          {has('localLibrary') && (
            <Toggle
              checked={f.autoDownload}
              onChange={(v) => setF({ ...f, autoDownload: v })}
              label="Descargar automáticamente las canciones que YouTube bloquea"
              hint="Usa el agente del bar (en su PC). Si no está conectado, se usa la descarga en la nube si está activa."
            />
          )}
          <Toggle
            checked={f.cloudDownload}
            onChange={(v) => setF({ ...f, cloudDownload: v })}
            label="Descargar en la nube las canciones que YouTube bloquea"
            hint="No necesita instalar nada: el video se descarga en la nube y suena desde allí, y se borra a las 24 horas. Es el método cuando tu plan no incluye la biblioteca local. Si lo desactivas, esas canciones se saltan como antes."
          />
        </div>
      </Card>
      <Card title="Modo competencia" className="lg:col-span-2">
        {has('voting') ? (
          <div className="grid gap-4 md:grid-cols-2 md:items-start">
            <Toggle
              checked={f.voteMode}
              onChange={(v) => setF({ ...f, voteMode: v })}
              label="Competencia de karaoke: el público califica cada actuación"
              hint="Al terminar cada actuación, la TV abre una pantalla de votación y cada persona la califica de 1 a 5 estrellas desde su celular (no puede votar a su propia mesa). El puntaje sube en vivo y la votación se cierra sola cuando pasa a la siguiente mesa."
            />
            <div className="grid gap-1.5 text-sm md:col-span-2">
              <span className="font-medium text-slate-300">¿Cómo se puntúa?</span>
              <div className="grid gap-2 sm:grid-cols-2">
                {([['SONG', 'Por canción', 'Cada actuación tiene su propio puntaje; la TV muestra el de la canción que acaba de sonar.'], ['TABLE', 'Acumulado por mesa', 'Los puntos de cada mesa se suman durante la sesión y la TV muestra el ranking de todas las mesas.']] as const).map(([id, name, desc]) => (
                  <button key={id} type="button" disabled={!f.voteMode} onClick={() => setF({ ...f, voteScope: id })} className={`rounded-xl border p-3 text-left transition disabled:opacity-40 ${f.voteScope === id ? 'border-amber-300/70 bg-amber-300/10' : 'border-white/10 bg-white/5 hover:border-white/25'}`}>
                    <div className="font-semibold">{name}</div>
                    <div className="mt-0.5 text-xs text-slate-400">{desc}</div>
                  </button>
                ))}
              </div>
            </div>
            <label className="grid gap-1.5 text-sm">
              <span className="font-medium text-slate-300">Segundos de votación por actuación</span>
              <input type="number" min={5} max={60} disabled={!f.voteMode} value={f.voteSec} onChange={(e) => setF({ ...f, voteSec: e.target.value as any })} className="h-11 max-w-xs rounded-xl border border-white/10 bg-white/5 px-3 outline-none focus:border-white/30 disabled:opacity-40" />
              <span className="text-xs text-slate-500">Lo que dura la pantalla de votación en la TV (de 5 a 60). Por defecto 15. Después se anuncia la siguiente mesa unos 5 segundos más.</span>
            </label>
          </div>
        ) : <p className="rounded-xl border border-dashed border-white/15 p-3 text-sm text-slate-400">No incluido en tu plan. Escríbenos para mejorarlo.</p>}
      </Card>
      {has('tvBanner') ? <Card title="Banner de la TV" className="lg:col-span-2">
        <div className="grid gap-5 md:grid-cols-[minmax(0,22rem)_1fr] md:items-center">
          <div className="grid aspect-video place-items-center overflow-hidden rounded-xl border border-white/10 bg-black">
            {banner ? <img src={banner} alt="Banner de la TV" className="h-full w-full object-contain" /> : <span className="px-4 text-center text-xs text-slate-500">Sin imagen: la TV muestra el nombre del bar</span>}
          </div>
          <div className="grid gap-3 text-sm">
            <p className="text-slate-300">Esta imagen aparece en la TV entre una canción y otra, para que dé tiempo de pasar los micrófonos de mesa en mesa. Usa una imagen horizontal (16:9, por ejemplo 1920 x 1080); PNG, JPG o WebP. Si no subes ninguna, la TV muestra la pantalla de inicio con el nombre de la siguiente mesa.</p>
            <label className="grid max-w-xs gap-1.5">
              <span className="font-medium text-slate-300">Segundos entre canciones</span>
              <input type="number" min={0} max={60} value={f.tvInterludeSec} onChange={(e) => setF({ ...f, tvInterludeSec: e.target.value as any })} className="h-11 rounded-xl border border-white/10 bg-white/5 px-3 outline-none focus:border-white/30" />
              <span className="text-xs text-slate-500">Por defecto 8. Pon 0 para pasar directo a la siguiente canción.</span>
            </label>
            <div className="flex flex-wrap gap-2">
              <label className="cursor-pointer rounded-xl bg-white/10 px-4 py-2 font-semibold hover:bg-white/15">
                {banner ? 'Cambiar imagen' : 'Subir imagen'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    try { setBanner(await resizeBanner(file)); setBannerDirty(true); setBannerErr(''); } catch (err: any) { setBannerErr(err.message); }
                  }}
                />
              </label>
              {banner && <Btn type="button" kind="danger" onClick={() => { setBanner(null); setBannerDirty(true); }}>Quitar</Btn>}
            </div>
            {bannerErr && <span className="text-red-300">{bannerErr}</span>}
            {bannerDirty && <span className="text-xs text-amber-300">Pulsa «Guardar cambios» para aplicarla.</span>}
          </div>
        </div>
      </Card> : <Card title="Banner de la TV" className="lg:col-span-2"><p className="rounded-xl border border-dashed border-white/15 p-3 text-sm text-slate-400">No incluido en tu plan. Escríbenos para mejorarlo.</p></Card>}
      <div className="lg:col-span-2"><Btn kind="accent" className="px-8 py-3">Guardar cambios</Btn></div>
    </form>
  );
}
