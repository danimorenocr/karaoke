/** Isotipo de TONO dentro de un circulo: sin bordes ni fondo cuadrado, el simbolo queda centrado y ajustado al circulo. */
export default function TonoMark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="62 64 900 900" role="img" aria-label="TONO" className={`aspect-square shrink-0 rounded-full ${className}`}>
      <circle cx="512" cy="514" r="450" fill="#0a0710" />
      <circle cx="512" cy="514" r="441" fill="none" stroke="#c0f447" strokeOpacity=".45" strokeWidth="18" />
      <path fill="#f5f3f7" d="M358.3 371.9H495.3V711H358.3ZM215 313H638.6V435H215Z" />
      <path fill="#c0f447" d="M736.2 717.4Q716.1 717.4 699.4 707.9Q682.6 698.3 673.1 681.6Q663.5 664.9 663.5 644.7Q663.5 624 673.1 607.5Q682.6 591.1 699.4 581.5Q716.1 572 736.2 572Q756.9 572 773.4 581.5Q789.9 591.1 799.4 607.5Q809 624 809 644.7Q809 664.9 799.4 681.6Q789.9 698.3 773.4 707.9Q756.9 717.4 736.2 717.4Z" />
    </svg>
  );
}
