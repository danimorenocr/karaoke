import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BarChart3, Check, Disc3, ListOrdered, MessageCircle, Minus, Palette, Play, Plus, ReceiptText, SlidersHorizontal, Sparkles, Star, Wallet } from 'lucide-react';
import { cop, PAY_METHODS, usePlans, WA_CONTACT, waLink } from '../landing/config';
import { HeroHeadline } from '../landing/HeroHeadline';
import { HowItWorks } from '../landing/HowItWorks';
import { Reveal, ScrollProgress, SectionSweep, WordReveal } from '../landing/motion';

/** Registro de un bar nuevo (el mismo flujo de /login con ?registro). */
const SIGNUP = '/login?registro';
const WA_DEMO = waLink('Hola, quiero una demo de Tono karaoke.');

function Cta({ children, to, href, variant = 'neon' }: { children: ReactNode; to?: string; href?: string; variant?: 'neon' | 'ghost' }) {
  const cls = `inline-flex items-center justify-center gap-2 rounded-full px-7 py-4 text-sm font-bold uppercase tracking-wider transition duration-300 ${variant === 'neon'
    ? 'bg-neon text-neon-foreground glow-neon hover:scale-[1.03]'
    : 'border border-border text-foreground hover:bg-secondary'}`;
  if (to) return <Link to={to} className={cls}>{children}</Link>;
  const url = href ?? '#';
  return <a href={url} target={url.startsWith('#') ? undefined : '_blank'} rel="noreferrer" className={cls}>{children}</a>;
}

function Eyebrow({ n, children }: { n: string; children: ReactNode }) {
  return <p className="mb-4 font-display text-xs font-bold uppercase tracking-[0.3em] text-hot">{n} — {children}</p>;
}

const features = [
  { icon: ListOrdered, t: 'Turnos por mesa', d: 'Tus clientes ven su turno. Nadie acapara la noche.' },
  { icon: SlidersHorizontal, t: 'Panel del DJ', d: 'Aprueba, salta y ordena la cola cuando quieras.' },
  { icon: Star, t: 'El público vota', d: 'Cada actuación se califica.' },
  { icon: Disc3, t: 'Auto-DJ', d: 'La música nunca se detiene.' },
  { icon: BarChart3, t: 'Qué suena más', d: 'Cada noche, medida.' },
  { icon: Palette, t: 'Tu marca en pantalla', d: 'Logo, color y banner.' },
  { icon: Sparkles, t: 'Diseños para mesas', d: 'Una experiencia con tu estilo.' },
];

const faqs = [
  { q: '¿Tus clientes deben descargar algo?', a: 'No. Escanean el QR de su mesa, buscan y piden desde el navegador del celular.' },
  { q: '¿Qué necesito en el bar?', a: 'Una pantalla o TV con internet para abrir la pantalla de Tono, y un celular o computador para el panel del DJ.' },
  { q: '¿Alguien aprueba las canciones?', a: 'Tú decides: la cola puede avanzar sola o el DJ aprueba cada pedido. Desde su panel salta y ordena cuando quiera.' },
  { q: '¿Y si dos mesas piden la misma canción?', a: 'Entran las dos a la cola, en el orden en que llegaron. El DJ puede ajustar el orden.' },
  { q: '¿Cómo pago?', a: 'Por Bre-B o Nequi. Envías el comprobante por WhatsApp y activamos tu cuenta.' },
  { q: '¿Tono cobra por canciones o maneja derechos?', a: 'Tono es la herramienta de pedidos y cola. Los videos se reproducen desde YouTube; los permisos de uso musical de tu local siguen siendo tu responsabilidad.' },
  { q: '¿Sirve para más de un local?', a: 'Sí. Cada establecimiento tiene su cuenta, sus mesas y su panel. Escríbenos si tienes varios locales.' },
];

export default function Landing() {
  const [open, setOpen] = useState<number | null>(0);
  const plans = usePlans();
  return (
    <main id="top" className="tono-skin min-h-screen overflow-x-clip bg-background text-foreground">
      <ScrollProgress />

      {/* NAV */}
      <header className="sticky top-0 z-50 border-b border-border bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <a href="#top" className="font-display text-2xl font-black tracking-tight">TONO<span className="text-neon">.</span></a>
          <nav className="hidden gap-8 text-sm text-muted-foreground md:flex">
            <a href="#problema" className="transition-colors hover:text-foreground">El problema</a>
            <a href="#como" className="transition-colors hover:text-foreground">Cómo funciona</a>
            <a href="#precios" className="transition-colors hover:text-foreground">Precios</a>
            <a href="#faq" className="transition-colors hover:text-foreground">Preguntas</a>
          </nav>
          <div className="flex items-center gap-4">
            <Link to="/login" className="text-sm text-muted-foreground transition-colors hover:text-foreground">Entrar</Link>
            <Link to={SIGNUP} className="rounded-full bg-neon px-5 py-2 text-xs font-bold uppercase tracking-wider text-neon-foreground transition-transform duration-300 hover:scale-105">Prueba gratis</Link>
          </div>
        </div>
      </header>

      {/* 1. HERO — atención */}
      <section className="bg-grain hero-section relative">
        <div className="hero-content relative mx-auto max-w-6xl px-5 pb-20 pt-16 md:pt-24">
          <div className="hero-organic-shape" aria-hidden="true" />
          <div className="hero-dotted-circle" aria-hidden="true" />
          <div className="relative z-10">
            <p className="mb-6 inline-flex rounded-full border border-border px-4 py-1.5 text-xs uppercase tracking-widest text-muted-foreground">
              Para bares, gastrobares y karaokes
            </p>
            <HeroHeadline />
            <p className="mt-6 max-w-md text-lg text-muted-foreground">
              Un QR en cada mesa: buscan, piden y la canción entra sola a la cola. Sin apps, sin gritos, sin papelitos.
            </p>
            <div className="mt-10 flex flex-col gap-3 sm:flex-row">
              <Cta to={SIGNUP}>Prueba gratis <ArrowRight className="h-4 w-4" /></Cta>
              <Cta href="#demo" variant="ghost"><Play className="h-4 w-4" /> Ver cómo funciona</Cta>
            </div>
            <p className="hero-chips mt-4 flex flex-wrap items-center gap-x-2 gap-y-2 text-xs uppercase tracking-widest text-muted-foreground">
              <span className="hero-chip">Sin apps</span><span aria-hidden="true">✦</span><span className="hero-chip">Listo en minutos</span><span aria-hidden="true">✦</span><span className="hero-chip">Prueba gratis</span>
            </p>
          </div>
        </div>
        <div className="overflow-hidden border-y border-border bg-neon py-3 text-neon-foreground">
          <div className="animate-marquee flex w-max gap-10 whitespace-nowrap font-display text-sm font-bold uppercase">
            {Array.from({ length: 4 }).flatMap((_, k) => ['Escanea', 'Busca', 'Pide', 'Suena', 'Repite'].map((w) => <span key={k + w}>{w} ✦</span>))}
          </div>
        </div>
      </section>

      {/* 2. PROBLEMA — interés */}
      <section id="problema" className="relative isolate overflow-hidden border-b border-border bg-card/30 py-24">
        <SectionSweep />
        <div className="mx-auto max-w-6xl px-5">
          <Reveal>
            <Eyebrow n="01">El problema</Eyebrow>
            <h2 className="max-w-4xl text-4xl font-black md:text-6xl"><WordReveal delay={250}>El desorden <span className="text-hot">apaga la fiesta.</span></WordReveal></h2>
            <p className="mt-5 text-lg text-muted-foreground">Papelitos. Gritos. Clientes pidiéndote la canción al oído.</p>
          </Reveal>
          <div className="mt-12 grid gap-10 md:grid-cols-2 md:gap-16">
            <Reveal direction="left">
              <div className="h-full border-t border-border pt-6">
                <p className="mb-4 font-display text-lg font-bold text-muted-foreground">Sin TONO</p>
                {['Tus clientes gritan su pedido', 'Nadie sabe quién sigue', 'Las quejas te llegan a ti'].map((t) => (
                  <p key={t} className="flex min-h-16 items-center gap-4 border-b border-border py-4 text-base text-muted-foreground md:text-lg">
                    <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full border border-hot/25 bg-hot/5 text-hot"><Minus className="size-4" strokeWidth={1.5} /></span>
                    {t}
                  </p>
                ))}
              </div>
            </Reveal>
            <Reveal direction="right" delay={120}>
              <div className="h-full border-t border-neon/50 pt-6">
                <p className="mb-4 font-display text-lg font-bold text-neon">Con TONO</p>
                {['Piden desde su mesa', 'Cada quien ve su turno', 'La cola avanza sola'].map((t) => (
                  <p key={t} className="flex min-h-16 items-center gap-4 border-b border-border py-4 text-base md:text-lg">
                    <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full border border-neon/30 bg-neon/10 text-neon"><Check className="size-4" strokeWidth={1.8} /></span>
                    {t}
                  </p>
                ))}
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* 3. CÓMO FUNCIONA */}
      <HowItWorks />

      {/* 4. DEMO — deseo */}
      <section id="demo" className="scroll-mt-20 border-y border-border bg-secondary/40 py-24 text-center">
        <Reveal className="mx-auto max-w-6xl px-5" direction="scale">
          <Eyebrow n="03">Demo</Eyebrow>
          <h2 className="text-4xl font-black md:text-5xl"><WordReveal>Míralo en 26 segundos.</WordReveal></h2>
          <p className="mt-4 text-muted-foreground">Así se ve Tono por dentro: la cola, el panel del DJ y la tele.</p>
          <div className="mx-auto mt-10 max-w-4xl overflow-hidden rounded-3xl border border-border bg-card glow-neon">
            <video src="/2-demo-tono-v3.mp4" poster="/demo-tono-poster.jpg" controls playsInline preload="metadata" className="block aspect-video h-auto w-full bg-black" />
          </div>
        </Reveal>
      </section>

      {/* 5. FUNCIONES */}
      <section id="funciones" className="mx-auto max-w-6xl px-5 py-24">
        <Reveal>
          <Eyebrow n="04">Funciones</Eyebrow>
          <h2 className="text-4xl font-black md:text-5xl"><WordReveal>Todo pasa <span className="text-neon">solo.</span></WordReveal></h2>
        </Reveal>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f, i) => (
            <Reveal key={f.t} delay={i * 80} className={`feature-pop ${i === 2 ? 'lg:row-span-2' : ''}`}>
              <div className={`h-full rounded-3xl border border-border bg-card p-7 transition duration-500 hover:-translate-y-1 hover:border-neon/60 ${i === 2 ? 'bg-hot/10' : ''}`}>
                <f.icon className="h-7 w-7 text-neon" />
                <h3 className="mt-5 text-lg font-bold">{f.t}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{f.d}</p>
              </div>
            </Reveal>
          ))}
        </div>
        <Reveal className="mt-12 text-center"><Cta to={SIGNUP}>Probar gratis <ArrowRight className="h-4 w-4" /></Cta></Reveal>
      </section>

      {/* 6. PRECIOS — acción (los planes vienen de /auth/plans, los edita el super admin) */}
      <section id="precios" className="scroll-mt-20 border-y border-border bg-card/30 py-24">
        <div className="mx-auto max-w-5xl px-5">
          <Reveal className="text-center">
            <Eyebrow n="05">Precios</Eyebrow>
            <h2 className="text-4xl font-black md:text-5xl"><WordReveal>Un precio claro.</WordReveal></h2>
            <p className="mt-4 text-muted-foreground">Cada mes. Sin contratos.</p>
          </Reveal>
          <Reveal className="mt-14" direction="scale">
            <div className={`grid gap-4 ${plans.length > 1 ? 'md:grid-cols-2' : ''}`}>
              {plans.map((p) => (
                <div key={p.id} className={`relative flex flex-col rounded-3xl border bg-card p-7 md:p-9 ${p.highlight ? 'border-neon/60 glow-neon' : 'border-border'}`}>
                  {p.badge && <span className="absolute right-6 top-6 rounded-full bg-hot px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-white">{p.badge}</span>}
                  <p className="text-xs font-bold uppercase tracking-widest text-neon">Plan</p>
                  <h3 className="mt-3 text-2xl font-black">{p.name}</h3>
                  <p className="mt-3 text-sm text-muted-foreground">{p.desc}</p>
                  <div className="mt-6 flex items-center gap-2 text-sm text-muted-foreground"><Wallet className="size-4" aria-hidden="true" />Mensual</div>
                  <p className="mt-2 font-display text-4xl font-black text-neon">{cop(p.price)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">COP / mes</p>
                  <ul className="mt-7 flex-1 space-y-4">
                    {p.features.map((item) => (
                      <li key={item} className="flex items-center gap-3 text-sm">
                        <span aria-hidden="true" className="flex size-5 shrink-0 items-center justify-center rounded-full bg-neon/10 text-neon"><Check className="size-3.5" strokeWidth={2} /></span>
                        {item}
                      </li>
                    ))}
                  </ul>
                  <Link to={`/login?registro&plan=${encodeURIComponent(p.id)}`} className={`mt-8 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-bold transition duration-300 ${p.highlight ? 'bg-neon text-neon-foreground hover:scale-[1.02]' : 'border border-border hover:border-neon hover:text-neon'}`}>
                    Quiero este plan <ArrowRight className="size-4" />
                  </Link>
                </div>
              ))}
            </div>
            <div className="mt-8 grid gap-6 border-y border-border py-6 sm:grid-cols-2 sm:items-center">
              <div>
                <p className="text-xs text-muted-foreground">Medios de pago</p>
                <div className="mt-3 flex items-center gap-5">
                  {PAY_METHODS.map((m, i) => (
                    <span key={m.name} className="flex items-center gap-5">
                      {i > 0 && <span aria-hidden="true" className="h-5 w-px bg-border" />}
                      <span className={`text-xl font-extrabold ${i % 2 ? 'text-hot' : ''}`}>{m.name}</span>
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-3 sm:justify-end">
                <ReceiptText aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
                <div><p className="text-sm text-muted-foreground">Envía tu comprobante</p><a href={WA_CONTACT} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm font-bold text-neon hover:underline">Por WhatsApp <MessageCircle className="size-4" /></a></div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* 7. FAQ — objeciones */}
      <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-5 py-24">
        <Reveal>
          <Eyebrow n="06">Preguntas</Eyebrow>
          <h2 className="text-4xl font-black md:text-5xl"><WordReveal>Sin dudas.</WordReveal></h2>
        </Reveal>
        <div className="mt-10 divide-y divide-border border-y border-border">
          {faqs.map((f, i) => (
            <Reveal key={f.q} delay={i * 40}>
              <button onClick={() => setOpen(open === i ? null : i)} className="flex w-full items-center justify-between gap-4 py-6 text-left font-bold" aria-expanded={open === i}>
                {f.q}<Plus className={`h-5 w-5 shrink-0 text-neon transition-transform duration-300 ${open === i ? 'rotate-45' : ''}`} />
              </button>
              <div className={`grid transition-[grid-template-rows,opacity] duration-300 ${open === i ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                <div className="overflow-hidden"><p className="pb-6 text-muted-foreground">{f.a}</p></div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* 8. CTA FINAL */}
      <section className="px-5 pb-24">
        <Reveal direction="scale" className="mx-auto max-w-6xl">
          <div className="rounded-[2.5rem] bg-neon px-8 py-16 text-center text-neon-foreground md:py-24">
            <h2 className="mx-auto max-w-3xl text-4xl font-black md:text-6xl"><WordReveal>Que tu público<br />pida la música.</WordReveal></h2>
            <p className="mx-auto mt-6 max-w-lg opacity-80">Registra tu bar. Empieza en minutos.</p>
            <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
              <Link to={SIGNUP} className="rounded-full bg-background px-8 py-4 text-sm font-bold uppercase tracking-wider text-foreground transition-transform duration-300 hover:scale-105">Prueba gratis</Link>
              <a href={WA_DEMO} target="_blank" rel="noreferrer" className="rounded-full border-2 border-neon-foreground px-8 py-4 text-sm font-bold uppercase tracking-wider transition-transform duration-300 hover:scale-105">Hablar por WhatsApp</a>
            </div>
          </div>
        </Reveal>
      </section>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 text-sm text-muted-foreground sm:flex-row">
          <div className="text-center sm:text-left">
            <span className="font-display font-black text-foreground">TONO<span className="text-neon">.</span></span>
            <p className="mt-1 text-xs">© {new Date().getFullYear()} Tono. Pedidos de música y karaoke por QR.</p>
          </div>
          <div className="flex gap-6">
            <Link to="/terminos" className="transition-colors hover:text-foreground">Términos</Link>
            <Link to="/privacidad" className="transition-colors hover:text-foreground">Política de privacidad</Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
