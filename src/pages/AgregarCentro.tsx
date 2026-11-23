// Ventana "Agregar centro" de la pantalla Oferta: registra un Centro de Interés (una oferta nueva) en el año activo.
// El docente se ELIGE de la lista (se crean en la pantalla Docentes). Solo usa la capa de datos a través de `onGuardar`.

import { useMemo, useState, type FormEvent } from 'react';
import { contextoNuevaDe, type DatosOferta } from '../data/oferta';
import { GRADOS, PAQUETES } from '../data/grados';
import {
  buscarCentro, errorNuevaOferta, estadoOferta, opcionesLineaEje, prepararNuevaOferta, type NuevaOferta,
} from '../lib/oferta';
import type { CodigoGrado, EstadoOferta } from '../types';

const OTRA = '__otra';
const ESTADOS: Record<EstadoOferta, string> = { activo: 'Activo', por_definir: 'Por definir', inactivo: 'Inactivo' };

/** Lista con los valores existentes + "Otra…", que abre un campo para escribir. */
function ListaConOtra({ etiqueta, valor, texto, opciones, onValor, onTexto }: {
  etiqueta: string; valor: string; texto: string; opciones: string[];
  onValor: (v: string) => void; onTexto: (t: string) => void;
}) {
  return (
    <label>{etiqueta}
      <select value={valor} onChange={(e) => onValor(e.target.value)} required>
        <option value="" disabled>Elige…</option>
        {opciones.map((o) => <option key={o} value={o}>{o}</option>)}
        <option value={OTRA}>Otra (escribirla)…</option>
      </select>
      {valor === OTRA && (
        <input value={texto} onChange={(e) => onTexto(e.target.value)} maxLength={120} required
          aria-label={`${etiqueta}: escribe la nueva`} placeholder="Escribe la nueva" autoFocus />
      )}
    </label>
  );
}

export function AgregarCentro({ datos, onCancelar, onGuardar }: {
  datos: DatosOferta; onCancelar: () => void; onGuardar: (nueva: NuevaOferta) => Promise<void>;
}) {
  const [nombre, setNombre] = useState('');
  const [linea, setLinea] = useState('');
  const [lineaTexto, setLineaTexto] = useState('');
  const [eje, setEje] = useState('');
  const [ejeTexto, setEjeTexto] = useState('');
  const [grados, setGrados] = useState<CodigoGrado[]>([]);
  const [docenteId, setDocenteId] = useState('');
  const [cupo, setCupo] = useState('35');
  const [activa, setActiva] = useState(false);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  const { lineas, ejes } = useMemo(() => opcionesLineaEje(datos.oferta), [datos.oferta]);
  const docentes = useMemo(
    () => datos.docentes.filter((d) => d.activo).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    [datos.docentes]);
  const existente = buscarCentro(nombre, datos.oferta);
  const conDocente = docenteId !== '';

  const nueva: NuevaOferta = {
    nombre,
    lineaFormacion: linea === OTRA ? lineaTexto : linea,
    eje: eje === OTRA ? ejeTexto : eje,
    grados,
    docenteId: conDocente ? Number(docenteId) : null,
    cupo: cupo.trim() === '' ? Number.NaN : Number(cupo),
    activa: activa && conDocente,
  };

  function cambiarGrado(g: CodigoGrado, marcado: boolean) {
    setGrados((actual) => (marcado ? [...actual, g] : actual.filter((x) => x !== g)));
    setError('');
  }
  /** Atajo: marca todo el grupo; si ya estaba completo, lo desmarca. */
  function cambiarPaquete(lista: CodigoGrado[]) {
    setGrados((actual) => (lista.every((g) => actual.includes(g))
      ? actual.filter((g) => !lista.includes(g))
      : [...new Set([...actual, ...lista])]));
    setError('');
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    // Aviso previo; la capa de datos lo revisa otra vez y la base de datos decide al final.
    const motivo = errorNuevaOferta(prepararNuevaOferta(nueva, datos.oferta), contextoNuevaDe(datos));
    if (motivo) return setError(motivo);
    setError('');
    setGuardando(true);
    try {
      await onGuardar(nueva);
    } catch (err) {
      setError((err as Error).message);
      setGuardando(false);
    }
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="titulo-agregar" onClick={onCancelar}>
      <form className="modal__caja tarjeta" onSubmit={enviar} onClick={(e) => e.stopPropagation()} noValidate>
        <div>
          <p className="eyebrow">Oferta del año escolar activo</p>
          <h2 id="titulo-agregar">Agregar centro</h2>
        </div>

        <label>Nombre del centro
          <input value={nombre} onChange={(e) => { setNombre(e.target.value); setError(''); }} maxLength={120} required autoFocus
            placeholder="Ej.: Ajedrez" />
        </label>
        {existente && (
          <p className="alerta alerta--aviso" role="status">
            Ya existe «{existente.nombre}». Se creará otra oferta de ese mismo centro (con otro docente o para otros grados),
            con su línea y su eje.
          </p>
        )}

        {existente ? (
          <div className="dos-columnas">
            <div className="campo-fijo"><span>Línea de formación</span><strong>{existente.lineaFormacion || '—'}</strong></div>
            <div className="campo-fijo"><span>Eje</span><strong>{existente.eje || '—'}</strong></div>
          </div>
        ) : (
          <div className="dos-columnas">
            <ListaConOtra etiqueta="Línea de formación" valor={linea} texto={lineaTexto} opciones={lineas}
              onValor={(v) => { setLinea(v); setError(''); }} onTexto={(t) => { setLineaTexto(t); setError(''); }} />
            <ListaConOtra etiqueta="Eje" valor={eje} texto={ejeTexto} opciones={ejes}
              onValor={(v) => { setEje(v); setError(''); }} onTexto={(t) => { setEjeTexto(t); setError(''); }} />
          </div>
        )}

        <fieldset className="grados-elegir">
          <legend>Grados autorizados <small className="sutil">({grados.length} elegidos)</small></legend>
          <div className="atajos" aria-label="Atajos por grupo de grados">
            {PAQUETES.map((p) => {
              const completo = p.grados.every((g) => grados.includes(g));
              return (
                <button key={p.id} type="button" className={`atajo${completo ? ' atajo--activo' : ''}`} aria-pressed={completo}
                  onClick={() => cambiarPaquete(p.grados)}>{p.nombre}</button>
              );
            })}
          </div>
          <div className="grados-casillas">
            {GRADOS.map((g) => (
              <label key={g.codigo} className="casilla">
                <input type="checkbox" checked={grados.includes(g.codigo)} onChange={(e) => cambiarGrado(g.codigo, e.target.checked)} />
                {g.etiqueta}
              </label>
            ))}
          </div>
        </fieldset>

        <label>Docente líder <small className="sutil">(opcional; no lo ven los estudiantes)</small>
          <select value={docenteId} onChange={(e) => { setDocenteId(e.target.value); if (e.target.value === '') setActiva(false); setError(''); }}>
            <option value="">Sin docente (Por definir)</option>
            {docentes.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
          </select>
          <small className="ayuda">¿No está en la lista? Agrégalo en Docentes.</small>
        </label>

        <div className="dos-columnas">
          <label>Cupo
            <input type="number" min={1} step={1} value={cupo} onChange={(e) => { setCupo(e.target.value); setError(''); }} required />
          </label>
          <label className="casilla">
            <input type="checkbox" checked={activa && conDocente} disabled={!conDocente}
              onChange={(e) => { setActiva(e.target.checked); setError(''); }} />
            Activo (los estudiantes lo ven y el algoritmo lo usa)
          </label>
        </div>
        <p className="ayuda">
          Quedará: <span className={`chip chip--${estadoOferta(activa && conDocente, conDocente)}`}>
            {ESTADOS[estadoOferta(activa && conDocente, conDocente)]}</span>
          {!conDocente && ' · Sin docente no se puede activar.'}
        </p>

        {error && <p className="alerta alerta--error" role="alert">{error}</p>}
        <div className="modal__acciones">
          <button type="button" className="boton" onClick={onCancelar} disabled={guardando}>Cancelar</button>
          <button className="boton boton--primario" disabled={guardando}>{guardando ? 'Guardando…' : 'Agregar centro'}</button>
        </div>
      </form>
    </div>
  );
}
