// Controles de paginación reutilizables: "Mostrando 1–10 de 23 docentes", Anterior / Página X de Y / Siguiente.
// En celular los controles bajan a otra línea y los botones conservan un tamaño cómodo para tocar.

import type { Pagina } from '../lib/paginacion';

export function Paginacion<T>({ pagina, nombre, singular, onCambiar }: {
  pagina: Pagina<T>;
  /** En plural, p. ej. "docentes". */
  nombre: string;
  /** En singular, p. ej. "docente": se usa cuando el total es 1. */
  singular?: string;
  onCambiar: (pagina: number) => void;
}) {
  if (pagina.total === 0) return null;
  return (
    <nav className="paginacion" aria-label={`Paginación de ${nombre}`}>
      <p className="paginacion__resumen" aria-live="polite">
        Mostrando {pagina.desde}–{pagina.hasta} de {pagina.total} {pagina.total === 1 && singular ? singular : nombre}
      </p>
      {pagina.totalPaginas > 1 && (
        <div className="paginacion__controles">
          <button type="button" className="boton" disabled={pagina.pagina === 1} onClick={() => onCambiar(pagina.pagina - 1)}>
            ‹ Anterior
          </button>
          <span className="paginacion__actual">Página {pagina.pagina} de {pagina.totalPaginas}</span>
          <button type="button" className="boton" disabled={pagina.pagina === pagina.totalPaginas} onClick={() => onCambiar(pagina.pagina + 1)}>
            Siguiente ›
          </button>
        </div>
      )}
    </nav>
  );
}
