import { useEffect, useState } from 'react';
import { Karaoke, RATING_MIN_COMMENT, RATING_NEEDS_COMMENT } from './useKaraoke';

const LABELS = ['Muy mala', 'Mala', 'Regular', 'Buena', '¡Excelente!'];
const MAX_COMMENT = 500;
/** Texto legible sobre el color del local (claro u oscuro segun su luminancia). */
const textOn = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55 ? '#0b0b14' : '#ffffff';
};

/**
 * Calificacion de la app (1 a 5 estrellas + comentario), comun a todos los disenos de mesa.
 * Sale despues de pedir una cancion mientras el navegador no haya calificado; con menos de
 * 3 estrellas el comentario es obligatorio. "Ahora no" la cierra hasta la siguiente cancion.
 */
export default function RateAppSheet({ k }: { k: Karaoke }) {
  const { open, note, send, skip } = k.rating;
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  // Cada vez que se abre arranca limpia
  useEffect(() => { if (open) { setStars(0); setComment(''); setError(''); setSending(false); } }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !sending) skip(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, sending, skip]);

  if (!open) return null;
  const brand = /^#[0-9a-f]{6}$/i.test(k.state?.business?.primaryColor ?? '') ? k.state!.business.primaryColor : '#fbbf24';
  const needsComment = stars > 0 && stars < RATING_NEEDS_COMMENT;
  const missing = needsComment && comment.trim().length < RATING_MIN_COMMENT;
  const canSend = stars > 0 && !missing && !sending;

  const submit = async () => {
    if (!canSend) return;
    setSending(true);
    setError('');
    try { await send(stars, comment); }
    catch (e: any) { setError(e?.message || 'No se pudo enviar. Intenta de nuevo.'); setSending(false); }
  };

  return (
    <div className="ra-back" role="dialog" aria-modal="true" aria-labelledby="ra-title" onClick={() => !sending && skip()}>
      <style>{`
        @keyframes ra-fade{from{opacity:0}to{opacity:1}}
        @keyframes ra-up{from{transform:translateY(40px);opacity:0}to{transform:none;opacity:1}}
        @keyframes ra-pop{0%{transform:scale(.7)}60%{transform:scale(1.2)}100%{transform:scale(1)}}
        .ra-back{position:fixed;inset:0;z-index:55;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.6);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);animation:ra-fade .2s both}
        .ra-sheet{width:100%;max-width:28rem;max-height:92dvh;overflow-y:auto;background:#12121c;color:#f9fafb;color-scheme:dark;border-top:1px solid #ffffff1f;border-radius:24px 24px 0 0;padding:10px 20px calc(20px + env(safe-area-inset-bottom));box-shadow:0 -20px 60px rgba(0,0,0,.5);animation:ra-up .32s cubic-bezier(.2,.8,.2,1) both;font-family:inherit}
        .ra-star{background:none;border:0;padding:2px 4px;font-size:2.9rem;line-height:1;cursor:pointer;transition:transform .15s,color .15s}
        .ra-star:active{transform:scale(.9)}
        .ra-star:focus-visible{outline:2px solid currentColor;outline-offset:2px;border-radius:8px}
        .ra-pop{animation:ra-pop .3s ease-out}
        .ra-text{width:100%;box-sizing:border-box;min-height:84px;resize:vertical;border-radius:14px;border:1px solid #ffffff26;background:#0b0b14;color:#f9fafb;padding:12px 14px;font:inherit;font-size:15px;line-height:1.4}
        .ra-text:focus{outline:2px solid var(--ra-ac);outline-offset:1px}
        .ra-btn{width:100%;padding:15px 18px;border:0;border-radius:999px;font:inherit;font-size:1rem;font-weight:800;cursor:pointer;transition:transform .15s,filter .15s,opacity .15s}
        .ra-btn:active{transform:scale(.97)}
        .ra-btn:disabled{opacity:.45;cursor:not-allowed}
        @media(min-width:600px){.ra-back{align-items:center}.ra-sheet{border-radius:24px;padding-bottom:20px}}
        @media(prefers-reduced-motion:reduce){.ra-back,.ra-sheet,.ra-pop{animation:none}}
      `}</style>
      <div className="ra-sheet" onClick={(e) => e.stopPropagation()} style={{ ['--ra-ac' as any]: brand }}>
        <div aria-hidden style={{ width: 44, height: 4, borderRadius: 4, background: '#ffffff26', margin: '0 auto 14px' }} />
        {note && <div style={{ textAlign: 'center', fontSize: 13, fontWeight: 700, color: '#86efac', marginBottom: 10 }}>✅ {note}</div>}
        <h2 id="ra-title" style={{ margin: 0, textAlign: 'center', fontSize: 22, fontWeight: 900, lineHeight: 1.2 }}>¿Cómo calificas la app?</h2>
        <p style={{ margin: '6px 0 0', textAlign: 'center', fontSize: 14, color: '#a1a1b5' }}>Tu opinión nos ayuda a mejorar. Toma 5 segundos.</p>

        <div role="radiogroup" aria-label="Calificación de 1 a 5 estrellas" style={{ display: 'flex', justifyContent: 'center', marginTop: 14 }}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={stars === n}
              aria-label={`${n} estrella${n > 1 ? 's' : ''}: ${LABELS[n - 1]}`}
              className={`ra-star ${stars === n ? 'ra-pop' : ''}`}
              style={{ color: n <= stars ? '#fbbf24' : '#3f3f55', textShadow: n <= stars ? '0 0 16px #fbbf2466' : 'none' }}
              onClick={() => { setStars(n); setError(''); try { navigator.vibrate?.(15); } catch { /* */ } }}
            >★</button>
          ))}
        </div>
        <div style={{ minHeight: 22, textAlign: 'center', fontSize: 15, fontWeight: 800, color: stars ? '#f9fafb' : '#6b6b80' }}>
          {stars ? LABELS[stars - 1] : 'Toca una estrella'}
        </div>

        {stars > 0 && (
          <div style={{ marginTop: 12 }}>
            <label htmlFor="ra-comment" style={{ display: 'block', fontSize: 13, fontWeight: 700, marginBottom: 6, color: needsComment ? '#fca5a5' : '#a1a1b5' }}>
              {needsComment ? 'Cuéntanos qué falló (obligatorio)' : 'Comentario (opcional)'}
            </label>
            <textarea
              id="ra-comment"
              className="ra-text"
              value={comment}
              maxLength={MAX_COMMENT}
              autoFocus={needsComment}
              placeholder={needsComment ? '¿Qué no funcionó o qué te gustaría que mejoremos?' : '¿Algo que quieras contarnos?'}
              onChange={(e) => { setComment(e.target.value); setError(''); }}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 4, fontSize: 12, color: '#6b6b80' }}>
              <span style={{ color: missing ? '#fca5a5' : undefined }}>{missing ? 'Con menos de 3 estrellas necesitamos saber qué pasó.' : ''}</span>
              <span>{comment.length}/{MAX_COMMENT}</span>
            </div>
          </div>
        )}

        {error && <div role="alert" style={{ marginTop: 10, textAlign: 'center', fontSize: 13, color: '#fca5a5' }}>{error}</div>}

        <button className="ra-btn" style={{ marginTop: 16, background: brand, color: textOn(brand) }} disabled={!canSend} onClick={submit}>
          {sending ? 'Enviando…' : 'Enviar calificación'}
        </button>
        <button className="ra-btn" style={{ marginTop: 6, background: 'transparent', color: '#a1a1b5', fontWeight: 700 }} disabled={sending} onClick={skip}>
          Ahora no
        </button>
      </div>
    </div>
  );
}
