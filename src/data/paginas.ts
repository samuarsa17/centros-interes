// Lectura por páginas: Supabase devuelve como máximo 1000 filas por consulta.

export const TAMANO_PAGINA = 1000;

/** Lee todas las páginas de una consulta ORDENADA. `queLeia` completa el mensaje "No se pudo leer …". */
export async function leerTodo<T>(
  pagina: (desde: number, hasta: number) => PromiseLike<{ data: unknown; error: unknown }>,
  queLeia: string,
): Promise<T[]> {
  const filas: T[] = [];
  for (let desde = 0; ; desde += TAMANO_PAGINA) {
    const { data, error } = await pagina(desde, desde + TAMANO_PAGINA - 1);
    if (error) throw new Error(`No se pudo leer ${queLeia}.`);
    const lote = (data ?? []) as T[];
    filas.push(...lote);
    if (lote.length < TAMANO_PAGINA) return filas;
  }
}
