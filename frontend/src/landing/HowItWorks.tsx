import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowRight, Music2, Play, QrCode, Search } from "lucide-react";

import { WordReveal } from "./motion";

const steps = [
  { title: "Escanea", text: "El QR de su mesa, sin apps que descargar." },
  { title: "Busca", text: "Karaoke o la versión original." },
  { title: "Pide", text: "Un toque y listo." },
  { title: "Suena solo", text: "La canción entra a la cola y la TV la reproduce. Tú no tocas nada." },
];
const songs = ["La bicicleta", "Vivir mi vida", "La camisa negra"];

function Equalizer() {
  return <span className="how-equalizer">{Array.from({ length: 7 }, (_, i) => <i key={i} />)}</span>;
}

function Song({ title = "La bicicleta", className = "" }: { title?: string; className?: string }) {
  return <div className={`how-song ${className}`}><span className="how-song-art"><Music2 /></span><span><strong>{title}</strong><small>Versión original</small></span><ArrowRight className="how-song-arrow" /></div>;
}

function Scene({ step }: { step: number }) {
  return (
    <div className={`how-scene how-scene-${step}`} aria-hidden="true">
      {step === 0 && <div className="how-qr-stage"><span className="how-ripple" /><span className="how-ripple how-ripple-second" /><div className="how-qr"><span className="how-scene-brand">TONO.</span><QrCode size={176} strokeWidth={1.4} /><span className="how-table">MESA 04</span></div><span className="how-scan-line" /></div>}
      {step === 1 && <div className="how-search-stage"><div className="how-search"><Search size={20} /><span className="how-typing">La bicicleta</span><span className="how-caret" /></div><div className="how-results">{songs.map(song => <Song title={song} key={song} />)}</div></div>}
      {step === 2 && <div className="how-request-stage"><div className="how-request-source"><Song /><span className="how-request-button">Pedir <ArrowRight /></span></div><div className="how-flight"><Song /></div><div className="how-queue-target"><span className="how-scene-brand">COLA</span><div className="how-queue-line" /><div className="how-queue-line" /><div className="how-queue-arrival"><Music2 size={18} /><span>La bicicleta</span></div></div></div>}
      {step === 3 && <div className="how-playing-stage"><div className="how-tv"><span className="how-scene-brand">TONO.</span><div className="how-tv-center"><span className="how-record"><Music2 size={36} /></span><strong>La bicicleta</strong><small>Versión original</small><Equalizer /></div><div className="how-playback"><Play size={12} fill="currentColor" /><span /></div></div><div className="how-tv-stand" /><div className="how-playing-queue"><Equalizer /><span>La bicicleta</span><span className="how-next">Vivir mi vida <ArrowRight size={14} /></span></div></div>}
    </div>
  );
}

function Progress({ progress }: { progress: number }) {
  return <div className="how-progress" aria-hidden="true">{steps.map((step, i) => <span key={step.title}><i style={{ "--step-fill": Math.max(0, Math.min(1, progress - i)) } as CSSProperties} /></span>)}</div>;
}

export function HowItWorks() {
  const sectionRef = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const desktop = window.matchMedia("(min-width: 1024px) and (prefers-reduced-motion: no-preference)");
    let frame = 0;
    const update = () => {
      frame = 0;
      if (!desktop.matches) return;
      const travel = section.offsetHeight - window.innerHeight;
      const value = Math.max(0, Math.min(4, -section.getBoundingClientRect().top / travel * 4));
      setProgress(value);
      setActive(Math.min(3, Math.floor(value)));
    };
    const requestUpdate = () => { if (!frame) frame = requestAnimationFrame(update); };
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        update();
        window.addEventListener("scroll", requestUpdate, { passive: true });
      } else {
        window.removeEventListener("scroll", requestUpdate);
      }
    });
    observer.observe(section);
    window.addEventListener("resize", requestUpdate);
    const revealObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add("how-revealed");
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.15 });
    section.querySelectorAll(".how-mobile-step").forEach(node => revealObserver.observe(node));
    return () => {
      observer.disconnect();
      revealObserver.disconnect();
      window.removeEventListener("scroll", requestUpdate);
      window.removeEventListener("resize", requestUpdate);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <section id="como" ref={sectionRef} className="how-section">
      <div className="how-pinned">
        <div className="how-inner">
          <div className="how-heading"><p>02 — Cómo funciona</p><h2><WordReveal>Cuatro pasos. <span className="how-heading-accent">Cero caos.</span></WordReveal></h2></div>
          <div className="how-desktop-stage">
            {steps.map((step, i) => <div key={step.title} className={`how-panel ${active === i ? "how-active" : i < active ? "how-before" : "how-after"}`} aria-hidden={active !== i}>
              <div className="how-copy"><p className="how-counter">0{i + 1}<span>/04</span></p><h3>{step.title}</h3><p className="how-description">{step.text}</p></div>
              <Scene step={i} />
            </div>)}
            <div className="how-desktop-progress"><Progress progress={progress} /></div>
          </div>
          <div className="how-mobile-steps">{steps.map((step, i) => <article className="how-mobile-step" key={step.title}><div className="how-copy"><p className="how-counter">0{i + 1}<span>/04</span></p><h3>{step.title}</h3><p className="how-description">{step.text}</p><Progress progress={i + 1} /></div><Scene step={i} /></article>)}</div>
        </div>
      </div>
    </section>
  );
}