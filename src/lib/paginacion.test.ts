import { describe, expect, it } from 'vitest';
import { paginar } from './paginacion';

const lista = Array.from({ length: 23 }, (_, i) => i + 1);

describe('paginar', () => {
  it('primera, del medio y última página', () => {
    expect(paginar(lista, 1, 10)).toMatchObject({ elementos: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], pagina: 1, totalPaginas: 3, desde: 1, hasta: 10 });
    expect(paginar(lista, 2, 10)).toMatchObject({ pagina: 2, desde: 11, hasta: 20 });
    expect(paginar(lista, 3, 10)).toMatchObject({ elementos: [21, 22, 23], pagina: 3, desde: 21, hasta: 23, total: 23 });
  });
  it('ajusta una página fuera de rango (p. ej. después de filtrar)', () => {
    expect(paginar(lista, 9, 10).pagina).toBe(3);
    expect(paginar(lista, 0, 10).pagina).toBe(1);
    expect(paginar(lista.slice(0, 5), 3, 10)).toMatchObject({ pagina: 1, totalPaginas: 1, desde: 1, hasta: 5 });
  });
  it('lista vacía: una página sin elementos', () => {
    expect(paginar([], 1, 10)).toEqual({ elementos: [], pagina: 1, totalPaginas: 1, total: 0, desde: 0, hasta: 0 });
  });
  it('exactamente una página llena', () => {
    expect(paginar(lista.slice(0, 10), 1, 10)).toMatchObject({ totalPaginas: 1, hasta: 10 });
  });
});
