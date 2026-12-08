import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import TonoLogo from '../components/TonoLogo';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, BarChart3, Check, Disc3, ListOrdered, MapPin, MessageCircle, Minus, Palette, Play, Plus, ReceiptText, SlidersHorizontal, Sparkles, Star, Wallet } from 'lucide-react';
import { cop, useLiveStats, usePaymentInfo, usePlans, waLink } from '../landing/config';
import { HeroHeadline } from '../landing/HeroHeadline';
import { HowItWorks } from '../landing/HowItWorks';
import { CountUp, Reveal, ScrollProgress, SectionSweep, WordReveal } from '../landing/motion';
import { track } from '../lib/track';

/** Registro de un bar nuevo (el mismo flujo de /login con ?registro). */
const SIGNUP = '/login?registro&prueba'; // prueba gratis de 7 días
type Niche = 'karaoke' | 'bar';
const demoLink = (n: Niche) => waLink(`Hola, tengo un ${n === 'karaoke' ? 'karaoke' : 'bar'} y quiero ver cómo funciona Tono`);

/** Textos que cambian según el negocio (todo lo demás de la página es igual). */
const COPY: Record<Niche, {
  tag: string; title: string; outlineFrom: number; sub: string; demo: string; chips: string[];
  problemTitle: ReactNode; pairs: [string, string][]; closing: string;
  faqs: { q: string; a: string }[];
  ctaTitle: ReactNode;
}> = {
  karaoke: {
    tag: 'Para karaokes',
    title: 'Cero papelitos. Cero gritos. La noche de karaoke se organiza sola.',
    outlineFrom: 4,
    sub: 'Cada mesa escanea un QR, pide su canción y entra a la cola con su turno.',
    demo: 'Agenda una demo en tu karaoke',
    chips: ['Sin apps para tus clientes', 'Listo en una tarde', 'Sin contratos'],
    problemTitle: <>Un viernes de karaoke sin orden se te va en <span className="text-hot">peleas, no en ventas.</span></>,
    pairs: [
      ['Papelitos que se pierden y clientes que reclaman «¡yo iba antes!»', 'Cada mesa ve su turno en la pantalla y en el celular'],
      ['Una mesa acapara el micrófono y las demás se aburren y se van', 'Turnos por mesa: todos cantan, nadie se va temprano'],
      ['El DJ pasa la noche anotando y buscando canciones', 'La cola avanza sola y el DJ solo ajusta'],
      ['Silencios entre canción y canción', 'Auto-DJ llena los huecos, la energía no cae'],
    ],
    closing: 'Mesa que canta es mesa que se queda. Mesa que se queda pide otra ronda.',
    faqs: [
      { q: '¿Funciona si ya tengo DJ?', a: 'Sí. Tono le quita el trabajo de anotar y buscar, y el DJ se dedica a animar.' },
      { q: '¿Puedo limitar cuántas canciones pide cada mesa?', a: 'Sí, con los turnos por mesa.' },
    ],
    ctaTitle: <>Que tu próximo viernes<br />se organice solo.</>,
  },
  bar: {
    tag: 'Para bares y gastrobares',
    title: 'Tus clientes ponen la música. Tú vendes más rondas.',
    outlineFrom: 5,
    sub: 'Un QR en cada mesa y tus clientes piden canciones desde el celular.',
    demo: 'Agenda una demo en tu bar',
    chips: ['Sin apps para tus clientes', 'Tú controlas lo que suena', 'Sin contratos'],
    problemTitle: <>Tu música está bien. Pero <span className="text-hot">no hace que nadie se quede.</span></>,
    pairs: [
      ['Una playlist que nadie eligió y que nadie recuerda', 'Tus clientes eligen y cada canción que suena es de una mesa'],
      ['Las mesas piden la cuenta apenas terminan de comer', 'Esperar «mi canción» es una razón para pedir otra'],
      ['Tu bar se parece al de al lado', 'Una experiencia que la gente graba y sube a Instagram'],
      ['Clientes que le piden canciones al mesero', 'El mesero atiende, la música se pide sola'],
      ['No sabes qué música le gusta a tu público', 'Ranking de lo más pedido cada noche'],
    ],
    closing: 'No es solo música. Es la razón para pedir una ronda más.',
    faqs: [
      { q: '¿Y si no quiero que suene cualquier cosa?', a: 'Auto-DJ mantiene tu estilo cuando nadie pide, y tú decides desde el panel qué sigue.' },
      { q: '¿No es solo para karaokes?', a: 'No. Funciona con cualquier canción en versión original, al volumen que tú pongas.' },
    ],
    ctaTitle: <>Dale a tu público el control de la música.<br />Quédate con las rondas extra.</>,
  },
};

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

/** Negocios que ya usan Tono. `maps`: busqueda en Google Maps (reemplazar por el enlace exacto del local si se tiene). */
const mapsSearch = (q: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
const CLIENTS = [
  { name: 'Orange Karaoke', kind: 'Karaoke', logo: '/clientes/Orange.jpeg', maps: mapsSearch('Orange Karaoke') },
  { name: 'Chatica Linda', kind: 'Gastrobar', logo: '/clientes/chatica.png', maps: mapsSearch('Chatica Linda gastrobar') },
  { name: 'Triángulo Café Pub', kind: 'Bar', logo: '/clientes/triangulo.jpg', maps: mapsSearch('Triángulo Café Pub') },
];

/** Negocio que ya usa Tono: una tarjeta pequeña que cambia sola cada ~2 segundos (se detiene al pasar el cursor). */
function ClientRotator() {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setI((n) => (n + 1) % CLIENTS.length), 1800);
    return () => clearInterval(t);
  }, [paused]);
  const cl = CLIENTS[i];
  return (
    <div className="mt-8 flex flex-col items-center gap-3" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div key={cl.name} className="client-swap flex w-full max-w-md items-center gap-4 rounded-2xl border border-border bg-card p-3 pr-4">
        <img src={cl.logo} alt={`Logo de ${cl.name}`} className="size-16 shrink-0 rounded-xl border border-border bg-black object-cover" />
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-widest text-neon">{cl.kind}</p>
          <p className="truncate font-display text-lg font-black">{cl.name}</p>
        </div>
        <a href={cl.maps} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border px-4 py-2 text-xs font-bold transition hover:border-neon/60 hover:text-neon"><MapPin className="size-4" aria-hidden="true" />Maps</a>
      </div>
      <div className="flex gap-1.5" aria-hidden="true">
        {CLIENTS.map((c, n) => <span key={c.name} className={`h-1.5 rounded-full transition-all duration-500 ${n === i ? 'w-6 bg-neon' : 'w-1.5 bg-border'}`} />)}
      </div>
    </div>
  );
}

const features = [
  { icon: ListOrdered, t: 'Turnos por mesa', d: 'Nadie acapara la noche, así ninguna mesa se va aburrida.' },
  { icon: SlidersHorizontal, t: 'Panel del DJ', d: 'Tú mandas: saltas o reordenas canciones desde el celular.' },
  { icon: Star, t: 'El público vota', d: 'Cada canción se califica en pantalla. La gente se engancha y se queda a ver quién gana.' },
  { icon: Disc3, t: 'Auto-DJ', d: 'Si nadie pide, Tono sigue sonando. Cero silencios incómodos.' },
  { icon: BarChart3, t: 'Lo más pedido', d: 'Sabes qué le gusta a tu público y armas noches temáticas que sí llenan.' },
  { icon: Palette, t: 'Tu marca en pantalla', d: 'Tu logo, tus colores y tus promos entre canciones. Tu TV se vuelve publicidad.' },
  { icon: Sparkles, t: 'Diseños para mesas', d: 'QR con el estilo de tu bar, listos para imprimir.' },
];

const faqs = [
  { q: '¿Mis clientes tienen que descargar algo?', a: 'No. Escanean el QR y Tono abre en el navegador del celular.' },
  { q: '¿Qué necesito?', a: 'Un TV, internet y los QR en las mesas. Tienes pantalla de Tono para el TV y un panel para el DJ desde el celular o el computador.' },
  { q: '¿Qué pasa si alguien pide una canción que no va con mi bar?', a: 'Desde el panel la saltas o la reordenas en un toque. También puedes decidir si cada pedido necesita tu aprobación.' },
  { q: '¿Y los derechos de la música?', a: 'Tono es la herramienta de pedidos y cola. Los videos se reproducen desde YouTube; los permisos de uso musical de tu local siguen siendo tu responsabilidad.' },
  { q: '¿Cómo pago?', a: 'Por Bre-B o Nequi. Envías el comprobante por WhatsApp y activamos tu cuenta.' },
  { q: '¿Sirve para más de un local?', a: 'Sí. Cada establecimiento tiene su cuenta, sus mesas y su panel. Escríbenos si tienes varios locales.' },
];

export default function Landing() {
  const [open, setOpen] = useState<number | null>(0);
  const { pathname, search } = useLocation();
  const [niche, setNiche] = useState<Niche>(() => (pathname === '/bares' || new URLSearchParams(search).get('para') === 'bar' ? 'bar' : 'karaoke'));
  const pick = (n: Niche) => { setNiche(n); window.history.replaceState(null, '', n === 'bar' ? '/bares' : '/karaoke'); };
  const c = COPY[niche];
  const allFaqs = [...c.faqs, ...faqs];
  const plans = usePlans();
  const live = useLiveStats();
  const pi = usePaymentInfo();
  // Medicion para el super admin: una visita por carga y los clics en "prueba gratis" o en la demo por WhatsApp
  const page = niche === 'bar' ? 'bares' : 'karaoke';
  useEffect(() => { track('LANDING_VIEW', page); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const onClickCapture = (e: MouseEvent) => {
    const href = (e.target as HTMLElement).closest('a')?.getAttribute('href') ?? '';
    if (href.startsWith(SIGNUP.split('&')[0])) track('TRIAL_CLICK', page);
    else if (href.startsWith('https://wa.me/')) track('DEMO_CLICK', page);
  };
  return (
    <main id="top" className="tono-skin min-h-screen overflow-x-clip bg-background text-foreground" onClickCapture={onClickCapture}>
      <ScrollProgress />

      {/* NAV */}
      <header className="sticky top-0 z-50 border-b border-border bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <a href="#top" aria-label="TONO"><TonoLogo /></a>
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
        <div className="hero-content relative mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-14 md:pt-20 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-14">
          <div className="relative z-10">
            <div role="tablist" aria-label="Tipo de negocio" className="mb-6 inline-flex rounded-full border border-border p-1 text-xs font-bold uppercase tracking-wider">
              {([['karaoke', 'Tengo un karaoke'], ['bar', 'Tengo un bar o gastrobar']] as const).map(([id, label]) => (
                <button key={id} type="button" role="tab" aria-selected={niche === id} onClick={() => pick(id)}
                  className={`rounded-full px-4 py-2 transition ${niche === id ? 'bg-neon text-neon-foreground' : 'text-muted-foreground hover:text-foreground'}`}>{label}</button>
              ))}
            </div>
            <HeroHeadline key={niche} text={c.title} outlineFrom={c.outlineFrom} />
            <p className="mt-6 max-w-xl text-lg text-muted-foreground">{c.sub}</p>
            <div className="mt-10 flex flex-col gap-3 sm:flex-row">
              <Cta href={demoLink(niche)}>{c.demo} <ArrowRight className="h-4 w-4" /></Cta>
              <Cta to={SIGNUP} variant="ghost">Pruébalo 7 días gratis</Cta>
            </div>
          </div>

          {/* Producto: la demo real, sin sonido y en bucle */}
          <div className="relative z-10">
            <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[0_30px_80px_-30px_color-mix(in_oklab,var(--neon)_35%,transparent)]">
              <video src="/2-demo-tono-v3.mp4" autoPlay muted loop playsInline preload="metadata" aria-label="Tono funcionando: el celular del cliente, el panel del DJ y la pantalla del bar" className="block aspect-video h-auto w-full bg-black object-cover" />
            </div>
            <a href="#demo" className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-muted-foreground transition hover:text-neon"><Play className="size-4" aria-hidden="true" />Ver la demo completa con sonido</a>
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
            <h2 className="max-w-4xl text-4xl font-black md:text-6xl"><WordReveal key={niche} delay={250}>{c.problemTitle}</WordReveal></h2>
          </Reveal>
          <div className="mt-12">
            <div className="hidden grid-cols-[1fr_2.5rem_1fr] gap-4 border-b border-border pb-3 font-display text-sm font-bold md:grid">
              <p className="text-muted-foreground">Sin TONO</p><span /><p className="text-neon">Con TONO</p>
            </div>
            {c.pairs.map(([bad, good], i) => (
              <Reveal key={`${niche}-${i}`} delay={i * 70}>
                <div className="grid items-center gap-2 border-b border-border py-5 md:grid-cols-[1fr_2.5rem_1fr] md:gap-4">
                  <p className="flex items-start gap-3 text-base text-muted-foreground md:text-lg">
                    <Minus className="mt-1 size-4 shrink-0 text-hot" strokeWidth={1.8} aria-hidden="true" /><span><b className="mr-2 text-xs font-bold uppercase tracking-widest md:hidden">Sin TONO</b>{bad}</span>
                  </p>
                  <ArrowRight className="hidden size-5 justify-self-center text-muted-foreground md:block" aria-hidden="true" />
                  <p className="flex items-start gap-3 text-base font-medium md:text-lg">
                    <Check className="mt-1 size-4 shrink-0 text-neon" strokeWidth={2} aria-hidden="true" /><span><b className="mr-2 text-xs font-bold uppercase tracking-widest text-neon md:hidden">Con TONO</b>{good}</span>
                  </p>
                </div>
              </Reveal>
            ))}
          </div>
          <Reveal><p className="mt-12 max-w-3xl font-display text-xl font-bold text-neon md:text-2xl">{c.closing}</p></Reveal>
        </div>
      </section>

      {/* 3. CÓMO FUNCIONA */}
      <HowItWorks />

      {/* 4. DEMO — deseo */}
      <section id="demo" className="scroll-mt-20 border-y border-border bg-secondary/40 py-24 text-center">
        <Reveal className="mx-auto max-w-6xl px-5" direction="scale">
          <Eyebrow n="03">Demo</Eyebrow>
          <h2 className="text-4xl font-black md:text-5xl"><WordReveal>Míralo funcionando en 26 segundos.</WordReveal></h2>
          <p className="mt-4 text-muted-foreground">El celular del cliente, el panel del DJ y la pantalla del bar, al mismo tiempo.</p>
          <div className="mx-auto mt-10 max-w-4xl overflow-hidden rounded-3xl border border-border bg-card glow-neon">
            <video src="/2-demo-tono-v3.mp4" poster="/demo-tono-poster.jpg" controls playsInline preload="metadata" className="block aspect-video h-auto w-full bg-black" />
          </div>
          <div className="mt-10"><Cta href={demoLink(niche)}>Quiero verlo en mi bar <ArrowRight className="h-4 w-4" /></Cta></div>
        </Reveal>
      </section>

      {/* PRUEBA SOCIAL: negocios que ya usan Tono */}
      <section id="clientes" className="mx-auto max-w-6xl px-5 py-24">
        <Reveal>
          <Eyebrow n="04">Quién ya lo usa</Eyebrow>
          <h2 className="text-4xl font-black md:text-5xl"><WordReveal>Ya suena en <span className="text-neon">bares de verdad.</span></WordReveal></h2>
        </Reveal>
        <div className="mt-10 grid grid-cols-3 gap-3 sm:gap-4">
          {([
            [live?.activeBusinesses, 'Establecimientos activos'],
            [live?.totalRequests, 'Canciones pedidas'],
            [live?.liveTables, 'Mesas participando ahora'],
          ] as const).map(([n, label], i) => (
            <Reveal key={label} delay={i * 120} direction="scale" className="min-w-0">
              <div className="h-full min-w-0 rounded-2xl border border-border bg-card px-2 py-4 text-center sm:p-6">
                <div className="font-display text-2xl font-black tabular-nums leading-none text-neon sm:text-5xl"><CountUp value={n} /></div>
                <div className="mt-2 text-[9px] font-bold uppercase leading-tight tracking-wide text-muted-foreground [overflow-wrap:anywhere] [hyphens:auto] sm:text-xs sm:tracking-widest">{label}</div>
              </div>
            </Reveal>
          ))}
        </div>
        <ClientRotator />
      </section>

      {/* 5. FUNCIONES */}
      <section id="funciones" className="mx-auto max-w-6xl px-5 py-24">
        <Reveal>
          <Eyebrow n="05">Funciones</Eyebrow>
          <h2 className="text-4xl font-black md:text-5xl"><WordReveal>Todo lo que necesitas para que la música <span className="text-neon">trabaje para tu negocio.</span></WordReveal></h2>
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
            <Eyebrow n="06">Precios</Eyebrow>
            <h2 className="text-4xl font-black md:text-5xl"><WordReveal>Un plan. Todo incluido. Menos de lo que vendes en una mesa un viernes.</WordReveal></h2>
            <p className="mt-4 text-muted-foreground">7 días gratis · Sin contratos · Cancelas cuando quieras</p>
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
                  <Link to={`/login?registro&prueba&plan=${encodeURIComponent(p.id)}`} className={`mt-8 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-bold transition duration-300 ${p.highlight ? 'bg-neon text-neon-foreground hover:scale-[1.02]' : 'border border-border hover:border-neon hover:text-neon'}`}>
                    Quiero este plan <ArrowRight className="size-4" />
                  </Link>
                </div>
              ))}
            </div>
            <div className="mt-8 grid gap-6 border-y border-border py-6 sm:grid-cols-2 sm:items-center">
              <div>
                <p className="text-xs text-muted-foreground">Medios de pago</p>
                <div className="mt-3 flex items-center gap-5">
                  {pi.methods.map((m, i) => (
                    <span key={m.name} className="flex items-center gap-5">
                      {i > 0 && <span aria-hidden="true" className="h-5 w-px bg-border" />}
                      <span className={`text-xl font-extrabold ${i % 2 ? 'text-hot' : ''}`}>{m.name}</span>
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-3 sm:justify-end">
                <ReceiptText aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
                <div><p className="text-sm text-muted-foreground">Envía tu comprobante</p><a href={pi.link('Hola, ya hice el pago de Tono karaoke.')} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm font-bold text-neon hover:underline">Por WhatsApp <MessageCircle className="size-4" /></a></div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* 7. FAQ — objeciones */}
      <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-5 py-24">
        <Reveal>
          <Eyebrow n="07">Preguntas</Eyebrow>
          <h2 className="text-4xl font-black md:text-5xl"><WordReveal>Preguntas frecuentes.</WordReveal></h2>
        </Reveal>
        <div className="mt-10 divide-y divide-border border-y border-border">
          {allFaqs.map((f, i) => (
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
            <h2 className="mx-auto max-w-3xl text-4xl font-black md:text-6xl"><WordReveal key={niche}>{c.ctaTitle}</WordReveal></h2>
            <p className="mx-auto mt-6 max-w-lg opacity-80">Te lo instalamos y lo pruebas 7 días en tu {niche === 'bar' ? 'bar' : 'karaoke'}, sin pagar nada.</p>
            <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
              <Link to={SIGNUP} className="rounded-full bg-background px-8 py-4 text-sm font-bold uppercase tracking-wider text-foreground transition-transform duration-300 hover:scale-105">Empieza la prueba gratis</Link>
              <a href={demoLink(niche)} target="_blank" rel="noreferrer" className="rounded-full border-2 border-neon-foreground px-8 py-4 text-sm font-bold uppercase tracking-wider transition-transform duration-300 hover:scale-105">Agenda una demo por WhatsApp</a>
            </div>
          </div>
        </Reveal>
      </section>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 text-sm text-muted-foreground sm:flex-row">
          <div className="text-center sm:text-left">
            <TonoLogo className="mx-auto sm:mx-0" />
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
