// Importación de estudiantes desde Excel: leer → validar → revisar → confirmar.

import { useEffect, useState, type ChangeEvent } from 'react';
import { repositorio } from '../data/repositorio';
import { GRADOS, etiquetaGrado } from '../data/grados';
import { descargarPlantilla, leerExcelEstudiantes, type ResultadoImportacion } from '../lib/excel';
import type { Estudiante } from '../types';

export function AdminImportar() {
  const [estudiantes, setEstudiantes] = useState<Estudiante[]>([]);
  const [resultado, setResultado] = useState<ResultadoImportacion | null>(null);
  const [archivo, setArchivo] = useState('');
  const [leyendo, setLeyendo] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: 'exito' | 'error'; texto: string } | null>(null);

  useEffect(() => { repositorio.listarEstudiantes().then(setEstudiantes); }, []);

  async function alSeleccionar(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = ''; // permite volver a elegir el mismo archivo
    if (!f) return;
    setAviso(null); setResultado(null); setArchivo(f.name); setLeyendo(true);
    try {
      setResultado(await leerExcelEstudiantes(f, new Set(estudiantes.map((x) => x.codigo))));
    } catch {
      setAviso({ tipo: 'error', texto: 'No se pudo leer el archivo. Verifica que sea un Excel (.xlsx).' });
    } finally {
      setLeyendo(false);
    }
  }

  async function confirmar() {
    if (!resultado) return;
    const n = await repositorio.importarEstudiantes(resultado.validos);
    setEstudiantes(await repositorio.listarEstudiantes());
    setResultado(null);
    setAviso({ tipo: 'exito', texto: `Se importaron ${n} estudiantes.` });
  }

  const porGrado = GRADOS.map((g) => ({ ...g, n: estudiantes.filter((e) => e.grado === g.codigo).length }))
    .filter((g) => g.n > 0);

  return (
    <section className="contenido">
      <header className="cabecera">
        <div>
          <p className="eyebrow">Coordinación</p>
          <h1>Importar estudiantes</h1>
        </div>
        {import.meta.env.VITE_DEMO_EN_LINEA === '1'
          ? <span className="ayuda">En la demo en línea la descarga de la plantilla está desactivada.</span>
          : <button className="boton" onClick={() => descargarPlantilla()}>Descargar plantilla</button>}
      </header>

      <div className="tarjeta pasos">
        <ol>
          <li>Descarga la plantilla o usa tu Excel con las columnas <strong>APELLIDOS, NOMBRES, CÓDIGO INSTITUCIONAL, GRADO, GRUPO y JORNADA</strong>.</li>
          <li>Selecciona el archivo. La aplicación revisa cada fila antes de guardar.</li>
          <li>Revisa el resultado y confirma. Las filas con errores no se importan.</li>
        </ol>
        <label className="boton boton--primario cargar">
          {leyendo ? 'Leyendo…' : 'Seleccionar archivo Excel'}
          <input type="file" accept=".xlsx" onChange={alSeleccionar} hidden />
        </label>
        {aviso && <p className={`alerta alerta--${aviso.tipo}`} role="status">{aviso.texto}</p>}
      </div>

      {resultado && (
        <div className="tarjeta">
          <h2>Revisión de «{archivo}»</h2>
          {resultado.columnasFaltantes.length > 0 ? (
            <p className="alerta alerta--error">
              No encontramos estas columnas: <strong>{resultado.columnasFaltantes.join(', ')}</strong>.
              Revisa los encabezados o usa la plantilla.
            </p>
          ) : (
            <>
              <div className="resumen">
                <div><strong>{resultado.validos.length}</strong><span>filas correctas</span></div>
                <div className={resultado.conError.length ? 'resumen--error' : ''}>
                  <strong>{resultado.conError.length}</strong><span>filas con errores</span>
                </div>
              </div>

              {resultado.conError.length > 0 && (
                <details open className="errores">
                  <summary>Filas con errores (no se importarán)</summary>
                  <ul>
                    {resultado.conError.map((f) => (
                      <li key={f.fila}><strong>Fila {f.fila}</strong> {f.datos.apellidos} {f.datos.nombres}: {f.errores.join('; ')}</li>
                    ))}
                  </ul>
                </details>
              )}

              {resultado.validos.length > 0 && (
                <>
                  <TablaEstudiantes datos={resultado.validos.slice(0, 50)} />
                  {resultado.validos.length > 50 && <p className="ayuda">Mostrando 50 de {resultado.validos.length}.</p>}
                  <div className="modal__acciones">
                    <button className="boton" onClick={() => setResultado(null)}>Cancelar</button>
                    <button className="boton boton--primario" onClick={confirmar}>
                      Importar {resultado.validos.length} estudiantes
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}

      <div className="tarjeta">
        <h2>Estudiantes cargados ({estudiantes.length})</h2>
        <div className="chips-grado">
          {porGrado.map((g) => <span key={g.codigo} className="chip">{g.etiqueta}: {g.n}</span>)}
        </div>
        <TablaEstudiantes datos={estudiantes} />
      </div>
    </section>
  );
}

function TablaEstudiantes({ datos }: { datos: Estudiante[] }) {
  return (
    <div className="tabla-envoltura">
      <table className="tabla">
        <thead><tr><th>Código</th><th>Apellidos</th><th>Nombres</th><th>Grado</th><th>Grupo</th><th>Jornada</th></tr></thead>
        <tbody>
          {datos.map((e) => (
            <tr key={e.codigo}>
              <td data-label="Código">{e.codigo}</td>
              <td data-label="Apellidos" className="tabla__principal">{e.apellidos}</td>
              <td data-label="Nombres">{e.nombres}</td>
              <td data-label="Grado">{etiquetaGrado(e.grado)}</td>
              <td data-label="Grupo">{e.grupo}</td>
              <td data-label="Jornada">{e.jornada}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
