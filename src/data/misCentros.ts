// Capa de datos de la pantalla del DOCENTE ("Mis Centros de Interés"). SOLO LECTURA.
// El docente no lee ninguna tabla directamente (RLS "Solo coordinación"): usa tres funciones de la base de datos
// que lo identifican por su sesión: mi_docente_id(), mis_centros_docente() y mis_estudiantes_docente().
// Los estudiantes solo llegan cuando la propuesta del año activo está APROBADA.

import { obtenerSupabase } from '../lib/supabase';
import { mensajeErrorBD } from '../lib/inscripcion';
import { agruparPorCentro, type DatosDocente, type EstadoPropuestaDocente } from '../lib/misCentros';
import { normalizarGrado, normalizarJornada } from './grados';
import type { CodigoGrado, Jornada } from '../types';

interface FilaCentro {
  offering_id: number;
  nombre: string;
  linea_formacion: string;
  eje: string;
  grados: string[] | null;
  activa: boolean;
  estado_propuesta: EstadoPropuestaDocente;
}

interface FilaEstudiante {
  offering_id: number;
  apellidos: string;
  nombres: string;
  grado: string;
  grupo: string | null;
  jornada: string | null;
}

export async function cargarMisCentros(): Promise<DatosDocente> {
  const sb = obtenerSupabase();
  const [docente, centros, estudiantes] = await Promise.all([
    sb.rpc('mi_docente_id'),
    sb.rpc('mis_centros_docente'),
    sb.rpc('mis_estudiantes_docente'),
  ]);
  const error = docente.error ?? centros.error ?? estudiantes.error;
  if (error) throw new Error(mensajeErrorBD(error));

  const filasCentros = (centros.data ?? []) as FilaCentro[];
  const filasEstudiantes = (estudiantes.data ?? []) as FilaEstudiante[];
  return {
    activo: docente.data !== null,
    // Todas las filas traen el mismo estado (el de la propuesta más reciente del año activo).
    estadoPropuesta: filasCentros[0]?.estado_propuesta ?? 'sin_propuesta',
    centros: agruparPorCentro(
      filasCentros.map((c) => ({
        id: c.offering_id,
        nombre: c.nombre,
        lineaFormacion: c.linea_formacion,
        eje: c.eje,
        grados: (c.grados ?? []).map((g) => (normalizarGrado(g) ?? g) as CodigoGrado),
        activa: c.activa,
      })),
      filasEstudiantes.map((e) => ({
        ofertaId: e.offering_id,
        apellidos: e.apellidos,
        nombres: e.nombres,
        grado: (normalizarGrado(e.grado) ?? e.grado) as CodigoGrado,
        grupo: e.grupo ?? '',
        jornada: (normalizarJornada(e.jornada) ?? e.jornada ?? '') as Jornada,
      })),
    ),
  };
}
