// Sección "Reportes": descarga de los 4 reportes en Excel que exige la carta (punto 7).

import { useState } from 'react';
import {
  reporteCentrosConOpciones, reportePendientes, reportePorCentro, reportePorGrupo, TITULOS,
  type DatosReporte, type LibroReporte,
} from '../../lib/reportes';
import { IconoDescargar } from '../Iconos';
import type { Datos } from './comun';

const REPORTES: { id: string; titulo: string; descripcion: string; crear: (d: DatosReporte) => LibroReporte }[] = [
  {
    id: 'grupo', titulo: TITULOS.porGrupo, crear: reportePorGrupo,
    descripcion: 'Una hoja por grupo: las 3 opciones de cada estudiante, el centro asignado y qué opción obtuvo.',
  },
  {
    id: 'centro', titulo: TITULOS.porCentro, crear: reportePorCentro,
    descripcion: 'Una hoja por centro, con docente líder, grados y ocupación. Lista de estudiantes asignados.',
  },
  {
    id: 'opciones', titulo: TITULOS.centrosOpciones, crear: reporteCentrosConOpciones,
    descripcion: 'Igual al anterior, con la 2.ª y la 3.ª opción de cada estudiante.',
  },
  {
    id: 'pendientes', titulo: TITULOS.pendientes, crear: reportePendientes,
    descripcion: 'Una sola hoja con los estudiantes sin centro, sus opciones y el motivo.',
  },
];

export function Reportes({ datos }: { datos: Datos }) {
  const [generando, setGenerando] = useState<string | null>(null);
  const [error, setError] = useState('');
  const propuesta = datos.propuesta;
  const enLinea = import.meta.env.VITE_DEMO_EN_LINEA === '1';

  async function descargar(r: (typeof REPORTES)[number]) {
    if (!propuesta) return;
    setError('');
    setGenerando(r.id);
    try {
      const libro = r.crear({
        estudiantes: datos.estudiantes, oferta: datos.oferta, preferencias: datos.preferencias,
        propuesta, fecha: new Date(),
      });
      // Se carga aquí para no descargar ExcelJS hasta que se necesite.
      const { descargarReporte } = await import('../../lib/excelReportes');
      await descargarReporte(libro);
    } catch (e) {
      setError(`No se pudo generar el reporte: ${(e as Error).message}`);
    } finally {
      setGenerando(null);
    }
  }

  return (
    <div className="tarjeta">
      <h2>Reportes</h2>
      {!propuesta ? (
        <p className="alerta alerta--aviso">Primero genera una propuesta.</p>
      ) : propuesta.estado === 'borrador' && (
        <p className="alerta alerta--aviso">
          La propuesta está en <strong>borrador</strong>: los reportes saldrán marcados como BORRADOR.
        </p>
      )}
      {enLinea && <p className="ayuda">En la demo en línea la descarga de reportes está desactivada.</p>}
      <ul className="reportes">
        {REPORTES.map((r) => (
          <li key={r.id}>
            <div>
              <strong>{r.titulo}</strong>
              <span className="sutil">{r.descripcion}</span>
            </div>
            <button
              className="boton"
              onClick={() => descargar(r)}
              disabled={!propuesta || enLinea || generando !== null}
            >
              <IconoDescargar /> {generando === r.id ? 'Generando…' : 'Descargar Excel'}
            </button>
          </li>
        ))}
      </ul>
      {error && <p className="alerta alerta--error" role="alert">{error}</p>}
      <p className="ayuda">
        Los reportes contienen datos personales de menores de edad (Ley 1581 de 2012): guárdalos en un lugar
        seguro y no los compartas por canales públicos.
      </p>
    </div>
  );
}
