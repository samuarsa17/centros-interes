// Administración de la oferta: ver, filtrar, editar y agregar Centros de Interés.

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { repositorio } from '../data/repositorio';
import { GRADOS, PAQUETES, resumenGrados } from '../data/grados';
import type { CodigoGrado, EstadoOferta, Oferta } from '../types';

const ESTADOS: Record<EstadoOferta, string> = { activo: 'Activo', por_definir: 'Por definir', inactivo: 'Inactivo' };
const LINEAS = ['Científicos en Acción', 'Expresión Franciscana'];

const NUEVA: Oferta = { id: 0, lineaFormacion: LINEAS[0], eje: '', nombre: '', docente: null, grados: [], cupo: 35, estado: 'por_definir' };

export function AdminOferta() {
  const [oferta, setOferta] = useState<Oferta[]>([]);
  const [paquete, setPaquete] = useState('todos');
  const [estado, setEstado] = useState<'todos' | EstadoOferta>('todos');
  const [editando, setEditando] = useState<Oferta | null>(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => { repositorio.listarOferta().then((o) => { setOferta(o); setCargando(false); }); }, []);

  const filtrada = useMemo(() => {
    const grados = PAQUETES.find((p) => p.id === paquete)?.grados;
    return oferta.filter((o) =>
      (!grados || o.grados.some((g) => grados.includes(g))) && (estado === 'todos' || o.estado === estado));
  }, [oferta, paquete, estado]);

  const conteo = (e: EstadoOferta) => oferta.filter((o) => o.estado === e).length;

  async function guardar(o: Oferta) {
    const guardada = await repositorio.guardarOferta(o);
    setOferta((act) => (o.id === 0 ? [...act, guardada] : act.map((x) => (x.id === guardada.id ? guardada : x))));
    setEditando(null);
  }

  return (
    <section className="contenido">
      <header className="cabecera">
        <div>
          <p className="eyebrow">Coordinación</p>
          <h1>Oferta de Centros de Interés</h1>
        </div>
        <button className="boton boton--primario" onClick={() => setEditando({ ...NUEVA })}>+ Agregar centro</button>
      </header>

      <div className="resumen">
        <div><strong>{oferta.length}</strong><span>centros registrados</span></div>
        <div><strong>{conteo('activo')}</strong><span>activos</span></div>
        <div className="resumen--aviso"><strong>{conteo('por_definir')}</strong><span>por definir</span></div>
      </div>

      <div className="filtros">
        <label>Grados
          <select value={paquete} onChange={(e) => setPaquete(e.target.value)}>
            <option value="todos">Todos</option>
            {PAQUETES.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
        </label>
        <label>Estado
          <select value={estado} onChange={(e) => setEstado(e.target.value as typeof estado)}>
            <option value="todos">Todos</option>
            {Object.entries(ESTADOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
      </div>

      <div className="tabla-envoltura tarjeta">
        <table className="tabla">
          <thead>
            <tr><th>Centro de Interés</th><th>Línea / Eje</th><th>Docente líder</th><th>Grados</th><th>Cupo</th><th>Estado</th><th /></tr>
          </thead>
          <tbody>
            {filtrada.map((o) => (
              <tr key={o.id}>
                <td data-label="Centro" className="tabla__principal">{o.nombre}</td>
                <td data-label="Línea / Eje"><span><span className="sutil">{o.lineaFormacion}</span><br />{o.eje}</span></td>
                <td data-label="Docente">{o.docente ?? <em className="sutil">Sin asignar</em>}</td>
                <td data-label="Grados">{resumenGrados(o.grados)}</td>
                <td data-label="Cupo">{o.cupo}</td>
                <td data-label="Estado"><span className={`chip chip--${o.estado}`}>{ESTADOS[o.estado]}</span></td>
                <td><button className="boton boton--texto" onClick={() => setEditando(structuredClone(o))}>Editar</button></td>
              </tr>
            ))}
            {filtrada.length === 0 && (
              <tr><td colSpan={7} className="vacio">{cargando ? 'Cargando la oferta…' : 'No hay centros con estos filtros.'}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {editando && <FormularioOferta inicial={editando} onCancelar={() => setEditando(null)} onGuardar={guardar} />}
    </section>
  );
}

function FormularioOferta({ inicial, onCancelar, onGuardar }: {
  inicial: Oferta; onCancelar: () => void; onGuardar: (o: Oferta) => void;
}) {
  const [o, setO] = useState<Oferta>(inicial);
  const [error, setError] = useState('');
  const set = <K extends keyof Oferta>(k: K, v: Oferta[K]) => setO((act) => ({ ...act, [k]: v }));

  function alternarGrado(g: CodigoGrado) {
    set('grados', o.grados.includes(g) ? o.grados.filter((x) => x !== g) : [...o.grados, g]);
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    if (!o.nombre.trim()) return setError('Escribe el nombre del Centro de Interés.');
    if (o.grados.length === 0) return setError('Marca al menos un grado autorizado.');
    if (!Number.isInteger(o.cupo) || o.cupo < 1) return setError('El cupo debe ser un número entero mayor que 0.');
    if (o.estado === 'activo' && !o.docente?.trim()) return setError('Un centro activo necesita docente líder. Si aún no lo tiene, márcalo "Por definir".');
    onGuardar({ ...o, nombre: o.nombre.trim(), eje: o.eje.trim(), docente: o.docente?.trim() || null });
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="titulo-modal" onClick={onCancelar}>
      <form className="modal__caja tarjeta" onSubmit={enviar} onClick={(e) => e.stopPropagation()}>
        <h2 id="titulo-modal">{o.id === 0 ? 'Agregar Centro de Interés' : 'Editar Centro de Interés'}</h2>
        <label>Nombre<input value={o.nombre} onChange={(e) => set('nombre', e.target.value)} autoFocus /></label>
        <div className="dos-columnas">
          <label>Línea de formación
            <select value={o.lineaFormacion} onChange={(e) => set('lineaFormacion', e.target.value)}>
              {LINEAS.map((l) => <option key={l}>{l}</option>)}
            </select>
          </label>
          <label>Eje<input value={o.eje} onChange={(e) => set('eje', e.target.value)} /></label>
        </div>
        <label>Docente líder <small className="sutil">(no lo ven los estudiantes)</small>
          <input value={o.docente ?? ''} onChange={(e) => set('docente', e.target.value)} placeholder="Por definir" />
        </label>
        <fieldset>
          <legend>Grados autorizados</legend>
          <div className="grados">
            {GRADOS.map((g) => (
              <label key={g.codigo} className={o.grados.includes(g.codigo) ? 'grado grado--activo' : 'grado'}>
                <input type="checkbox" checked={o.grados.includes(g.codigo)} onChange={() => alternarGrado(g.codigo)} />
                {g.etiqueta}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="dos-columnas">
          <label>Cupo<input type="number" min={1} value={o.cupo} onChange={(e) => set('cupo', Number(e.target.value))} /></label>
          <label>Estado
            <select value={o.estado} onChange={(e) => set('estado', e.target.value as EstadoOferta)}>
              {Object.entries(ESTADOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
        </div>
        {error && <p className="alerta alerta--error" role="alert">{error}</p>}
        <div className="modal__acciones">
          <button type="button" className="boton" onClick={onCancelar}>Cancelar</button>
          <button className="boton boton--primario">Guardar</button>
        </div>
      </form>
    </div>
  );
}
