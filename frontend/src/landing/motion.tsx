import { Children, cloneElement, isValidElement, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

/** Aparece al entrar en pantalla. */
export function Reveal({ children, className = '', delay = 0, direction = 'up' }: {
  children: ReactNode;
  className?: string;
  delay?: number;
  direction?: 'up' | 'left' | 'right' | 'scale';
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setVisible(true); return; }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) { setVisible(true); observer.disconnect(); }
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={`reveal reveal-${direction} ${visible ? 'is-visible' : ''} ${className}`} style={{ '--reveal-delay': `${delay}ms` } as CSSProperties}>
      {children}
    </div>
  );
}

/** Separa el texto en palabras sin perder tildes, énfasis ni saltos de línea. */
export function WordReveal({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) { setVisible(true); observer.disconnect(); }
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  let index = 0;
  const split = (nodes: ReactNode): ReactNode => Children.map(nodes, (node) => {
    if (typeof node === 'string') {
      return node.split(/(\s+)/).map((part, i) => {
        if (!part.trim()) return part;
        const wordIndex = index++;
        return <span className="reveal-word" key={i} style={{ '--word-delay': `${delay + wordIndex * 80}ms` } as CSSProperties}>{part}</span>;
      });
    }
    if (isValidElement<{ children?: ReactNode }>(node) && node.props.children) {
      return cloneElement(node, {}, split(node.props.children));
    }
    return node;
  });
  return <span ref={ref} className={`word-reveal ${visible ? 'words-visible' : ''}`}>{split(children)}</span>;
}

export function SectionSweep() {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const section = ref.current?.parentElement;
    if (!section) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) { setVisible(true); observer.disconnect(); }
    }, { threshold: 0, rootMargin: '0px 0px -20% 0px' });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);
  return <div ref={ref} aria-hidden="true" className={`section-sweep ${visible ? 'sweep-visible' : ''}`} />;
}

export function ScrollProgress() {
  const barRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const progress = max > 0 ? Math.min(window.scrollY / max, 1) : 0;
      if (barRef.current) barRef.current.style.transform = `scaleX(${progress})`;
    };
    const requestUpdate = () => { if (!frame) frame = window.requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', requestUpdate, { passive: true });
    window.addEventListener('resize', requestUpdate);
    return () => {
      window.removeEventListener('scroll', requestUpdate);
      window.removeEventListener('resize', requestUpdate);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);
  return <div ref={barRef} aria-hidden="true" className="fixed inset-x-0 top-0 z-[70] h-0.5 origin-left scale-x-0 bg-neon" />;
}

/** Numero que sube animado hasta `value` al entrar en pantalla y, si cambia, se desliza al valor nuevo con un destello. */
export function CountUp({ value, className = '' }: { value: number | null | undefined; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(0);
  const [visible, setVisible] = useState(false);
  const [flash, setFlash] = useState(0);
  const from = useRef(0);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) { setVisible(true); observer.disconnect(); }
    }, { threshold: 0.3 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || value == null) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setShown(value); from.current = value; return; }
    const start = from.current;
    const first = start === 0;
    const dur = first ? 1800 : 900;
    const t0 = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      const v = Math.round(start + (value - start) * eased);
      setShown(v);
      from.current = v;
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    if (!first && value !== start) setFlash((n) => n + 1);
    return () => cancelAnimationFrame(frame);
  }, [value, visible]);

  return <span ref={ref} key={flash} className={`${className} ${flash ? 'count-flash' : ''}`}>{value == null ? '–' : shown.toLocaleString('es-CO')}</span>;
}
