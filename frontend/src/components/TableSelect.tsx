import { useEffect, useState } from 'react';

/** Selector de mesa con lista propia (el <select> nativo no deja estilizar las opciones). */
export default function TableSelect({ tables, value, onChange, placeholder = 'Sin mesas', prefix = 'A nombre de: ', title = 'Mesa a nombre de la cual se registra', className = '', size = 'md' }: { tables: { id: string; name: string }[]; value: string; onChange: (id: string) => void; placeholder?: string; prefix?: string; title?: string; className?: string; size?: 'md' | 'lg' }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  const cur = tables.find((t) => t.id === value);
  return (
    <div className={`relative normal-case tracking-normal ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={title}
        className={`flex items-center justify-between gap-2 rounded-full ${size === 'lg' ? 'h-9 min-w-[11rem]' : ''} border border-white/10 bg-[color:var(--secondary)] py-1.5 pl-3.5 pr-2.5 text-xs font-semibold text-[color:var(--foreground)] transition hover:border-[color:var(--neon)]/50`}
      >
        <span className="max-w-[10rem] truncate">{cur ? `${prefix}${cur.name}` : placeholder}</span>
        <svg viewBox="0 0 24 24" className={`h-3.5 w-3.5 shrink-0 transition ${open ? 'rotate-180' : ''}`} fill="none" stroke="var(--neon)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <ul role="listbox" className="absolute right-0 top-full z-50 mt-2 max-h-64 min-w-full w-max max-w-[18rem] overflow-y-auto rounded-2xl border border-white/10 bg-[color:var(--card)] p-1.5 shadow-2xl">
            {tables.length === 0 && <li className="px-3 py-2 text-xs text-slate-500">Sin mesas</li>}
            {tables.map((t) => (
              <li key={t.id} role="option" aria-selected={t.id === value}>
                <button
                  type="button"
                  onClick={() => { onChange(t.id); setOpen(false); }}
                  className={`flex w-full items-center justify-between gap-4 rounded-xl px-3 py-2 text-left text-sm font-medium transition hover:bg-white/10 ${t.id === value ? 'text-[color:var(--neon)]' : 'text-slate-200'}`}
                >
                  {t.name}
                  {t.id === value && <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
