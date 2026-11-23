// Escudo oficial de la I.E. San Francisco de Asís (autorizado por coordinación el 23 nov 2026).
// Se importa desde src/assets para que el build le ponga versión al nombre y la demo (un solo HTML) lo incluya.

import escudo from '../assets/escudo.png';

export const TEXTO_ESCUDO = 'Escudo de la I.E. San Francisco de Asís';

export function Logo({ tamano = 32, medallon = false }: {
  /** Lado en píxeles (el escudo es cuadrado, con fondo transparente; la imagen mide 216 px: nítida hasta 72 px × 3). */
  tamano?: number;
  /** true = dentro de un círculo blanco, para que se distinga sobre el panel verde. */
  medallon?: boolean;
}) {
  const imagen = <img className="logo" src={escudo} alt={TEXTO_ESCUDO} width={tamano} height={tamano} decoding="async" />;
  return medallon ? <span className="logo-medallon">{imagen}</span> : imagen;
}
