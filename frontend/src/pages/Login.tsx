import { FormEvent, ReactNode, useEffect, useState } from 'react';
import TonoLogo from '../components/TonoLogo';
import PasswordChecklist from '../components/PasswordChecklist';
import { PASSWORD_MAX, PASSWORD_MIN } from '../lib/password';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { api, auth, SessionUser } from '../lib/api';
import { ArrowLeft, ArrowRight, Building2, Clock, Eye, EyeOff, KeyRound, LockKeyhole, Mail, MessageCircle, Phone, User } from 'lucide-react';
import { cop, PlanId, usePaymentInfo, usePlans } from '../landing/config';
import { visitorId } from '../lib/track';

export const homeFor = (role: SessionUser['role']) => (role === 'SUPER_ADMIN' ? '/super-admin' : role === 'ADMIN' ? '/admin' : '/dj');



/** Marco común de las pantallas de acceso: tarjeta centrada con acentos neón. */
function AuthShell({ children, note }: { children: ReactNode; note?: ReactNode }) {
  return (
    <main className="tono-skin login-page">
      <header className="login-header">
        <Link to="/" className="login-back"><ArrowLeft /> Volver al inicio</Link>
      </header>
      <div className="login-center">
        <Link to="/" className="login-brand" aria-label="TONO, volver al inicio"><TonoLogo /></Link>
        <section className="login-card">
          <div className="login-card-accent" aria-hidden="true" />
          {children}
        </section>
        {note && <p className="login-client-note">{note}</p>}
      </div>
      <footer className="login-legal">
        <Link to="/privacidad">Privacidad</Link>
        <span aria-hidden="true">✦</span>
        <Link to="/terminos">Términos</Link>
      </footer>
    </main>
  );
}

function Head({ kicker, title, intro }: { kicker: string; title: string; intro: ReactNode }) {
  return (
    <>
      <p className="login-form-kicker">{kicker}</p>
      <h1>{title}<span className="text-neon">.</span></h1>
      <p className="login-form-intro">{intro}</p>
    </>
  );
}

function Field({ id, label, icon, children }: { id: string; label: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <div className="login-field">
      <label htmlFor={id}>{label}</label>
      <div className="login-input-wrap">{icon}{children}</div>
    </div>
  );
}

const Alert = ({ kind, children }: { kind: 'error' | 'info'; children: ReactNode }) => (
  <div className={`login-alert login-alert-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>{children}</div>
);

export default function Login() {
  const nav = useNavigate();
  const [qs] = useSearchParams();
  const [verifyCode, setVerifyCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [codeBusy, setCodeBusy] = useState(false);
  // Todo registro desde la pagina es prueba gratis (7 dias sin pagar y luego se cobra).
  // Solo ?pago fuerza el registro pagando de una vez (link que se le puede enviar a alguien que ya uso su prueba).
  const trial = !qs.has('pago');
  const [mode, setMode] = useState<'login' | 'register'>(qs.has('registro') ? 'register' : 'login');
  const PLANS = usePlans();
  const pi = usePaymentInfo();
  const [planSel, setPlan] = useState<PlanId>(qs.get('plan') ?? '');
  const plan = PLANS.some((p) => p.id === planSel) ? planSel : PLANS[0].id;
  const [phone, setPhone] = useState('');
  // Despues de registrarse (o al entrar sin haber pagado) se muestra la pantalla de pago
  // Recuperar contrasena: correo -> codigo OTP + contrasena nueva
  const [rec, setRec] = useState<{ step: 'email' | 'code' } | null>(null);
  const [code, setCode] = useState('');
  const [info, setInfo] = useState('');
  const [pay, setPay] = useState<{ biz: string; plan: PlanId; review?: boolean } | null>(null);
  const [bizName, setBizName] = useState('');
  const [venue, setVenue] = useState<'KARAOKE' | 'BAR'>('KARAOKE');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Si ya hay sesion iniciada, va directo a su panel
  const current = auth.user();
  if (auth.token() && current) return <Navigate to={current.suspended ? '/renovar' : homeFor(current.role)} replace />;

  /** Prueba gratis: envia el codigo al correo. Devuelve true si salio. */
  async function sendVerification() {
    setCodeBusy(true);
    setError(''); setInfo('');
    try {
      await api('POST', '/auth/verify-email', { email: email.trim(), phone: phone.trim() }, false);
      setCodeSent(true);
      return true;
    } catch (e: any) {
      setError(e.status ? e.message : 'No se pudo conectar con el servidor. Si estaba inactivo, espera unos segundos e intenta de nuevo.');
      return false;
    } finally { setCodeBusy(false); }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    // Prueba gratis: con los datos completos se envia el codigo y se pasa a la pantalla de verificacion
    if (mode === 'register' && trial && !codeSent) {
      if (await sendVerification()) setVerifyCode('');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const r = mode === 'login'
        ? await api('POST', '/auth/login', { email: email.trim(), password }, false)
        : await api('POST', '/auth/register', { businessName: bizName.trim(), name: name.trim(), email: email.trim(), password, phone: phone.trim(), plan, venueType: venue, visitorId: visitorId(), ...(trial ? { trial: true, code: verifyCode.trim() } : {}) }, false);
      if (r.pendingPayment) { setPay({ biz: r.businessName, plan: r.plan }); return; }
      auth.save(r.token, r.user);
      nav(r.user.suspended ? '/renovar' : homeFor(r.user.role), { replace: true });
    } catch (e: any) {
      if (e.message === 'PAGO_REVISION') { setPay({ biz: bizName.trim() || 'tu establecimiento', plan, review: true }); return; }
      if (e.message === 'PAGO_PENDIENTE') { setPay({ biz: bizName.trim() || 'tu establecimiento', plan }); return; }
      // "Failed to fetch" = el servidor no respondio (suele ser que esta despertando)
      setError(e.status ? e.message : 'No se pudo conectar con el servidor. Si estaba inactivo, espera unos segundos e intenta de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  async function paid() {
    setBusy(true); setError('');
    try { await api('POST', '/auth/payment-sent', { email: email.trim(), password }, false); setPay({ ...pay!, review: true }); }
    catch (e: any) { setError(e.status ? e.message : 'No se pudo conectar con el servidor. Intenta de nuevo.'); }
    finally { setBusy(false); }
  }

  async function sendCode(e?: FormEvent) {
    e?.preventDefault();
    setBusy(true); setError(''); setInfo('');
    try {
      await api('POST', '/auth/forgot', { email: email.trim() }, false);
      setRec({ step: 'code' });
      setInfo(`Si ${email.trim()} tiene cuenta, te enviamos un código de 6 dígitos. Vence en 10 minutos.`);
    } catch (e: any) {
      setError(e.status ? e.message : 'No se pudo conectar con el servidor. Intenta de nuevo.');
    } finally { setBusy(false); }
  }

  async function resetPassword(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      await api('POST', '/auth/reset', { email: email.trim(), code: code.trim(), password }, false);
      setRec(null); setCode(''); setPassword(''); setMode('login');
      setInfo('Contraseña actualizada. Ya puedes iniciar sesión.');
    } catch (e: any) {
      setError(e.status ? e.message : 'No se pudo conectar con el servidor. Intenta de nuevo.');
    } finally { setBusy(false); }
  }

  // Entra con las credenciales; devuelve true si ya hay acceso
  async function tryEnter(): Promise<boolean> {
    try {
      const r = await api('POST', '/auth/login', { email: email.trim(), password }, false);
      if (r.token) { auth.save(r.token, r.user); nav(r.user.suspended ? '/renovar' : homeFor(r.user.role), { replace: true }); return true; }
    } catch { /* sigue pendiente o sin conexion */ }
    return false;
  }
  const waiting = !!pay?.review;
  useEffect(() => {
    if (!waiting) return;
    const id = setInterval(() => { tryEnter(); }, 15000);
    return () => clearInterval(id);
  }, [waiting]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (
    <button type="button" className="login-password-toggle" onClick={() => setShow((v) => !v)} aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'} aria-pressed={show}>
      {show ? <EyeOff /> : <Eye />}
    </button>
  );

  if (rec) {
    return (
      <AuthShell>
        <Head kicker="Recuperar acceso" title={rec.step === 'email' ? '¿Olvidaste tu contraseña?' : 'Revisa tu correo'} intro={rec.step === 'email' ? 'Escribe tu correo y te enviamos un código de verificación.' : 'Escribe el código y elige una contraseña nueva.'} />
        {rec.step === 'email' ? (
          <form onSubmit={sendCode} className="login-form">
            <Field id="rec-email" label="Correo" icon={<Mail aria-hidden="true" />}>
              <input id="rec-email" className="login-input" type="email" autoComplete="username" placeholder="tu@correo.com" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
            </Field>
            {error && <Alert kind="error">{error}</Alert>}
            <button className="login-submit" disabled={busy}>{busy ? 'Enviando…' : <>Enviar código <ArrowRight /></>}</button>
          </form>
        ) : (
          <form onSubmit={resetPassword} className="login-form">
            {info && <Alert kind="info">{info}</Alert>}
            <Field id="rec-code" label="Código">
              <input id="rec-code" className="login-input login-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} required pattern="[0-9]{6}" title="Código de 6 dígitos" autoFocus />
            </Field>
            <Field id="rec-pass" label="Contraseña nueva" icon={<LockKeyhole aria-hidden="true" />}>
              <input id="rec-pass" className="login-input login-password-input" type={show ? 'text' : 'password'} autoComplete="new-password" placeholder="Mínimo 8 caracteres" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={PASSWORD_MIN} maxLength={PASSWORD_MAX} />
              {toggle}
            </Field>
            <PasswordChecklist value={password} />
            {error && <Alert kind="error">{error}</Alert>}
            <button className="login-submit" disabled={busy || code.length !== 6}>{busy ? 'Guardando…' : <>Cambiar contraseña <ArrowRight /></>}</button>
            <button type="button" disabled={busy} onClick={() => sendCode()} className="login-link text-center">¿No llegó? Reenviar código</button>
          </form>
        )}
        <p className="login-register">
          <button type="button" onClick={() => { setRec(null); setError(''); setInfo(''); setPassword(''); }} className="login-link inline-flex items-center gap-1.5"><ArrowLeft className="h-3.5 w-3.5" />Volver a iniciar sesión</button>
        </p>
      </AuthShell>
    );
  }

  if (pay?.review) {
    return (
      <AuthShell>
        <div className="text-center">
          <div className="login-status-icon" aria-hidden="true"><Clock /></div>
          <Head kicker="Casi listo" title="Estamos revisando tu pago" intro={<>Apenas lo confirmemos tendrás acceso a <b className="text-foreground">{pay.biz}</b>. Luego solo inicia sesión con tu correo y contraseña.</>} />
        </div>
        <div className="login-form">
          <a href={pi.link(`Hola, ya hice el pago de Tono karaoke. Establecimiento: ${pay.biz}. Correo: ${email.trim()}.`)} target="_blank" rel="noreferrer" className="login-submit"><MessageCircle /> Enviar comprobante por WhatsApp</a>
          <button type="button" className="login-secondary" disabled={busy} onClick={async () => { setBusy(true); setError(''); const ok = await tryEnter(); setBusy(false); if (!ok) setError('Aún no hemos confirmado tu pago. Esta pantalla se actualiza sola cuando lo hagamos.'); }}>{busy ? 'Revisando…' : 'Ya me confirmaron, entrar'}</button>
          {error && <Alert kind="error">{error}</Alert>}
        </div>
        <p className="login-register">Esta pantalla revisa tu acceso cada pocos segundos y te deja entrar apenas confirmemos el pago.</p>
      </AuthShell>
    );
  }

  if (pay) {
    const sel = PLANS.find((p) => p.id === pay.plan) ?? PLANS[0];
    const msg = `Hola, ya hice el pago de Tono karaoke (plan ${sel.name}, ${cop(sel.price)}). Establecimiento: ${pay.biz}. Correo: ${email.trim()}.`;
    return (
      <AuthShell>
        <Head kicker="Último paso" title="Realiza tu pago" intro={<>Tu cuenta de <b className="text-foreground">{pay.biz}</b> queda lista y se activa en cuanto confirmemos el pago. Paga con Bre-B, Nequi o llave y pulsa «Ya pagué»; mientras tanto no podrás ingresar al panel.</>} />
        <div className="login-pay-box">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-sm text-muted-foreground">Plan {sel.name}</span>
            <span className="font-display text-3xl font-black text-neon">{cop(sel.price)}<small className="font-tono text-xs font-normal text-muted-foreground"> COP/mes</small></span>
          </div>
          <div className="mt-4 border-t border-border pt-4 text-sm">
            <div className="mb-3 rounded-xl bg-secondary/60 px-3 py-2.5"><small className="block text-[11px] uppercase tracking-wider text-muted-foreground">A nombre de</small><b className="break-words">{pi.holder}</b></div>
            {pi.qrImage && <div className="mb-3 grid place-items-center rounded-xl bg-white p-3"><img src={pi.qrImage} alt="QR de pago" className="max-h-56 w-auto object-contain" /></div>}
            {pi.methods.length ? (
              <ul className="space-y-2">{pi.methods.map((m) => <li key={m.name} className="flex justify-between gap-3"><span className="text-muted-foreground">{m.name}</span><b>{m.value || 'pídelo por WhatsApp'}</b></li>)}</ul>
            ) : (
              <p className="text-muted-foreground">Escríbenos por WhatsApp y te enviamos los datos de pago.</p>
            )}
          </div>
        </div>
        <div className="login-form">
          <a href={pi.link(msg)} target="_blank" rel="noreferrer" className="login-submit"><MessageCircle /> Enviar comprobante por WhatsApp</a>
          {error && <Alert kind="error">{error}</Alert>}
          <button type="button" className="login-secondary" disabled={busy || !password} onClick={paid}>{busy ? 'Enviando…' : 'Ya pagué'}</button>
        </div>
      </AuthShell>
    );
  }

  const isLogin = mode === 'login';

  // Prueba gratis, paso 2: escribir el codigo que llego al correo
  if (!isLogin && trial && codeSent) {
    return (
      <AuthShell>
        <Head kicker="Último paso" title="Verifica tu correo" intro={<>Te enviamos un código de 6 dígitos a <b className="text-foreground">{email.trim()}</b>. Revisa también la carpeta de spam. Vence en 10 minutos.</>} />
        <form onSubmit={submit} className="login-form">
          <Field id="code" label="Código de verificación" icon={<KeyRound aria-hidden="true" />}>
            <input id="code" className="login-input tracking-[.3em]" inputMode="numeric" autoComplete="one-time-code" placeholder="6 dígitos" maxLength={6} pattern="[0-9]{6}" title="El código tiene 6 dígitos" value={verifyCode} onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, ''))} required autoFocus />
          </Field>
          {info && !error && <Alert kind="info">{info}</Alert>}
          {error && <Alert kind="error">{error}</Alert>}
          <button className="login-submit" disabled={busy || verifyCode.length !== 6}>
            {busy ? 'Creando…' : <>Empezar mis 7 días gratis <ArrowRight /></>}
          </button>
          <button type="button" className="login-secondary" disabled={codeBusy || busy} onClick={async () => { if (await sendVerification()) setInfo(`Te enviamos un código nuevo a ${email.trim()}.`); }}>
            {codeBusy ? 'Enviando…' : 'Reenviar código'}
          </button>
        </form>
        <p className="login-register">
          <button type="button" onClick={() => { setCodeSent(false); setVerifyCode(''); setError(''); setInfo(''); }} className="login-link inline-flex items-center gap-1"><ArrowLeft className="h-3.5 w-3.5" /> Cambiar mis datos</button>
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell note="¿Eres cliente? Escanea el QR de tu mesa para pedir tu canción.">
      <Head kicker={isLogin ? 'Acceso para tu bar' : 'Nuevo establecimiento'} title={isLogin ? 'Inicia sesión' : 'Crea tu cuenta'} intro={isLogin ? 'Tu panel. Tu cola. Tu noche.' : 'Registra tu bar y empieza a recibir canciones en minutos.'} />

      <form onSubmit={submit} className="login-form">
        {!isLogin && (
          <>
            <Field id="biz" label="Nombre del establecimiento" icon={<Building2 aria-hidden="true" />}>
              <input id="biz" className="login-input" placeholder="Mi bar" value={bizName} onChange={(e) => setBizName(e.target.value)} required minLength={2} maxLength={80} autoFocus />
            </Field>
            <Field id="name" label="Tu nombre" icon={<User aria-hidden="true" />}>
              <input id="name" className="login-input" autoComplete="name" placeholder="Nombre y apellido" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={80} />
            </Field>
            <Field id="phone" label="WhatsApp" icon={<Phone aria-hidden="true" />}>
              <input id="phone" className="login-input" type="tel" inputMode="tel" autoComplete="tel" placeholder="318 941 3881" value={phone} onChange={(e) => setPhone(e.target.value)} required pattern="\+?[0-9 ()\-]{7,18}" title="Número de celular con WhatsApp" />
            </Field>
            <fieldset className="login-field">
              <legend className="mb-2.5">¿Qué tipo de negocio es?</legend>
              <div className="grid grid-cols-2 gap-2">
                {([['KARAOKE', 'Karaoke', 'Se canta toda la noche'], ['BAR', 'Bar', 'Música con Video']] as const).map(([id, label, hint]) => (
                  <button key={id} type="button" onClick={() => setVenue(id)} aria-pressed={venue === id} className="login-plan">
                    <small>{hint}</small>
                    <strong>{label}</strong>
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className="login-field">
              <legend className="mb-2.5">Plan</legend>
              <div className="grid grid-cols-2 gap-2">
                {PLANS.map((p) => (
                  <button key={p.id} type="button" onClick={() => setPlan(p.id)} aria-pressed={plan === p.id} className="login-plan">
                    <small>{p.name}</small>
                    <strong>{cop(p.price)}<span> /mes</span></strong>
                  </button>
                ))}
              </div>
            </fieldset>
          </>
        )}
        <Field id="email" label="Correo" icon={<Mail aria-hidden="true" />}>
          <input id="email" className="login-input" type="email" autoComplete="username" placeholder="tu@correo.com" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus={isLogin} />
        </Field>
        <div className="grid gap-2.5">
          <Field id="password" label="Contraseña" icon={<LockKeyhole aria-hidden="true" />}>
            <input id="password" className="login-input login-password-input" type={show ? 'text' : 'password'} autoComplete={isLogin ? 'current-password' : 'new-password'} placeholder={isLogin ? 'Tu contraseña' : 'Mínimo 8 caracteres'} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={isLogin ? undefined : PASSWORD_MIN} maxLength={isLogin ? undefined : PASSWORD_MAX} />
            {toggle}
          </Field>
          {!isLogin && <PasswordChecklist value={password} />}
          {isLogin && (
            <div className="text-right"><button type="button" onClick={() => { setRec({ step: 'email' }); setError(''); setInfo(''); setPassword(''); }} className="login-link inline-flex items-center gap-1.5"><KeyRound className="h-3.5 w-3.5" />¿Olvidaste tu contraseña?</button></div>
          )}
        </div>

        {info && !error && <Alert kind="info">{info}</Alert>}
        {error && <Alert kind="error">{error}</Alert>}

        {!isLogin && (
          <p className="login-terms">
            Al crear tu cuenta aceptas los <Link to="/terminos" target="_blank">Términos y condiciones</Link> y la <Link to="/privacidad" target="_blank">Política de tratamiento de datos</Link>.
          </p>
        )}
        {!isLogin && trial && <p className="text-center text-xs text-muted-foreground">Sin pagar hoy: tienes 7 días gratis y, al terminar, se cobra el plan que elegiste.</p>}
        <button className="login-submit" disabled={busy || codeBusy}>
          {codeBusy ? 'Enviando código…' : busy ? (isLogin ? 'Entrando…' : 'Creando…') : <>{isLogin ? 'Entrar al panel' : trial ? 'Empezar mis 7 días gratis' : 'Continuar al pago'} <ArrowRight /></>}
        </button>
      </form>

      <p className="login-register">
        {isLogin ? '¿Aún no tienes cuenta?' : '¿Ya tienes cuenta?'}{' '}
        <button type="button" onClick={() => { setMode(isLogin ? 'register' : 'login'); setError(''); }} className="login-link inline-flex items-center gap-1">
          {isLogin ? <>Registra tu bar <ArrowRight className="h-3.5 w-3.5" /></> : 'Inicia sesión'}
        </button>
      </p>
    </AuthShell>
  );
}
