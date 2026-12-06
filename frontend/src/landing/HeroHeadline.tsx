import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';


/** Mide las líneas reales del texto para que la máscara siga la pantalla y la fuente actuales. */
/** `text`: titular; las palabras desde `outlineFrom` salen con trazo (segunda frase). */
export function HeroHeadline({ text, outlineFrom }: { text: string; outlineFrom: number }) {
  const words = useMemo(() => text.split(' '), [text]);
  const measureRef = useRef<HTMLSpanElement>(null);
  const [lines, setLines] = useState<number[][]>([]);

  useEffect(() => {
    const node = measureRef.current;
    if (!node) return;
    let disposed = false;
    const measure = () => {
      if (disposed) return;
      const next: number[][] = [];
      let previousTop = -Infinity;
      node.querySelectorAll<HTMLElement>('[data-hero-word]').forEach((word, index) => {
        const top = word.offsetTop;
        if (Math.abs(top - previousTop) > 2) { next.push([]); previousTop = top; }
        next.at(-1)?.push(index);
      });
      setLines((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next));
      node.closest<HTMLElement>('.hero-content')?.style.setProperty('--hero-chips-start', `${800 + Math.max(0, next.length - 1) * 120 + 100}ms`);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    void document.fonts.ready.then(measure);
    measure();
    return () => { disposed = true; observer.disconnect(); };
  }, [words]);

  const word = (index: number) => <span key={index} className={index >= outlineFrom ? 'text-outline' : undefined}>{words[index]}</span>;

  return (
    <h1 className="hero-headline text-4xl font-black leading-[0.98] sm:text-5xl xl:text-6xl" aria-label={words.join(' ')}>
      <span ref={measureRef} className="hero-line-measure" aria-hidden="true">
        {words.map((text, index) => <span key={index}><span data-hero-word className={index >= outlineFrom ? 'text-outline' : undefined}>{text}</span>{index < words.length - 1 ? ' ' : ''}</span>)}
      </span>
      <span aria-hidden="true">
        {lines.length ? lines.map((line, index) => (
          <span className="hero-line-mask" key={line.join('-')}>
            <span className="hero-line-enter" style={{ '--hero-line-delay': `${index * 120}ms` } as CSSProperties}>
              {line.map((wordIndex, position) => <span key={wordIndex}>{word(wordIndex)}{position < line.length - 1 ? ' ' : ''}</span>)}
            </span>
          </span>
        )) : words.map((_, index) => <span key={index}>{word(index)}{index < words.length - 1 ? ' ' : ''}</span>)}
      </span>
    </h1>
  );
}
