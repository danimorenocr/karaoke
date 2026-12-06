import { passwordRules } from '../lib/password';

/** Requisitos de la contraseña: verde lo que cumple, rojo lo que falta, con barra de progreso. */
export default function PasswordChecklist({ value }: { value: string }) {
  const rules = passwordRules(value);
  const done = rules.filter((r) => r.ok).length;
  const pct = (done / rules.length) * 100;
  const started = value.length > 0;
  const color = !started ? '#6b7280' : done === rules.length ? '#34d399' : done >= 4 ? '#fbbf24' : '#f87171';
  return (
    <div aria-live="polite" style={{ marginTop: 6 }}>
      <div style={{ height: 4, borderRadius: 4, background: 'rgba(255,255,255,.12)', overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: color, transition: 'width .2s, background .2s' }} />
      </div>
      <ul style={{ margin: '8px 0 0', padding: 0, listStyle: 'none', fontSize: 12, display: 'grid', gap: 3 }}>
        {rules.map((r) => (
          <li key={r.label} style={{ color: r.ok ? '#34d399' : started ? '#f87171' : '#9ca3af' }}>
            {r.ok ? '✓' : started ? '✗' : '○'} {r.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
