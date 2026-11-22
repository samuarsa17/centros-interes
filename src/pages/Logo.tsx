// Icono de la aplicación: el mismo dibujo del favicon (cuadrado verde con "SF" en blanco).
// Es decorativo (siempre va junto al nombre "Centros de Interés"), por eso se oculta a los lectores de pantalla.
// El escudo del colegio como imagen queda pendiente de autorización de coordinación.

export function Logo({ tamano = 28, claro = false }: {
  /** Lado en píxeles. */
  tamano?: number;
  /** true = versión para fondo verde (cuadrado blanco con letras verdes). */
  claro?: boolean;
}) {
  return (
    <svg className={claro ? 'logo logo--claro' : 'logo'} viewBox="0 0 64 64" width={tamano} height={tamano}
      aria-hidden="true" focusable="false">
      <rect className="logo__fondo" width="64" height="64" rx="12" />
      <text className="logo__texto" x="32" y="43" textAnchor="middle" fontSize="30" fontWeight="700" letterSpacing="1">SF</text>
    </svg>
  );
}
