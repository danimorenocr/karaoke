import { useEffect, useRef, useState, type CSSProperties } from "react";
import { MousePointerClick, QrCode, Search, Tv } from "lucide-react";

import { WordReveal } from "./motion";

const steps = [
  { title: "Escanean", text: "El QR de la mesa abre Tono en el celular. Nada que descargar." },
  { title: "Buscan", text: "Cualquier canción, en versión original o karaoke." },
  { title: "Piden", text: "Un toque y la canción entra a la cola con el número de su mesa." },
  { title: "Suena", text: "Tu TV la pone sola. Tu equipo no tiene que hacer nada." },
];
const icons = [QrCode, Search, MousePointerClick, Tv];

/** Visual simple de cada paso: un icono grande dentro de anillos. */
function Scene({ step }: { step: number }) {
  const Icon = icons[step];
  return (
    <div className="how-scene" aria-hidden="true">
      <div className="how-visual">
        <span className="how-visual-ring how-visual-ring-1" />
        <span className="how-visual-ring how-visual-ring-2" />
        <span className="how-visual-core"><Icon size={84} strokeWidth={1.3} /></span>
      </div>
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
          <div className="how-heading"><p>02 — Cómo funciona</p><h2><WordReveal>Así de simple para tus clientes. <span className="how-heading-accent">Así de fácil para ti.</span></WordReveal></h2></div>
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