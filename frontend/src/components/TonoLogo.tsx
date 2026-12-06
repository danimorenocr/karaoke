/** Logotipo de TONO (SVG). Un solo tamaño en todas las pantallas; se cambia aqui. */
export default function TonoLogo({ className = '' }: { className?: string }) {
  return <img src="/tono-logo.svg" alt="TONO" className={`h-6 w-auto select-none ${className}`} draggable={false} />;
}
