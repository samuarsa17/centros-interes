// Paginación de listas en pantalla (regla pura, sin React). La prueba src/lib/paginacion.test.ts.

export interface Pagina<T> {
  /** Elementos de la página actual. */
  elementos: T[];
  /** Página actual (desde 1), ya ajustada al rango válido. */
  pagina: number;
  totalPaginas: number;
  total: number;
  /** Posición (desde 1) del primer y del último elemento mostrado; 0 y 0 si la lista está vacía. */
  desde: number;
  hasta: number;
}

/**
 * Corta la lista en páginas de `tamano` elementos. Si `pagina` se sale del rango (por ejemplo, porque un
 * filtro dejó menos elementos), se ajusta a la primera o a la última página válida.
 */
export function paginar<T>(lista: readonly T[], pagina: number, tamano: number): Pagina<T> {
  const porPagina = Math.max(1, Math.floor(tamano));
  const total = lista.length;
  const totalPaginas = Math.max(1, Math.ceil(total / porPagina));
  const actual = Math.min(Math.max(1, Math.floor(pagina) || 1), totalPaginas);
  const inicio = (actual - 1) * porPagina;
  const elementos = lista.slice(inicio, inicio + porPagina);
  return {
    elementos,
    pagina: actual,
    totalPaginas,
    total,
    desde: total === 0 ? 0 : inicio + 1,
    hasta: inicio + elementos.length,
  };
}
