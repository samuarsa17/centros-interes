// Asignación (coordinación): preescolar por salón → generar propuesta (borrador) →
// ajustes manuales con motivo → aprobar (o reabrir). Todo cambio queda en el historial.
// Las partes de la pantalla están en ./asignacion/.

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { asignacion } from '../data/asignacion';
import { esPreescolar } from '../data/grados';
import { asignar } from '../lib/asignacion';
import type { Estudiante, Salon } from '../types';
import { etiquetaJornada, listarPendientes, prepararEntrada, type Datos } from './asignacion/comun';
import { Preescolar } from './asignacion/Preescolar';
import { BarraEstado } from './asignacion/BarraEstado';
import { ResumenPropuesta } from './asignacion/ResumenPropuesta';
import { Buscador } from './asignacion/Buscador';
import { Pendientes } from './asignacion/Pendientes';
import { PanelAjuste } from './asignacion/PanelAjuste';
import { Historial } from './asignacion/Historial';
import { HistorialPropuesta } from './asignacion/HistorialPropuesta';
import { Reportes } from './asignacion/Reportes';

export function AdminAsignacion() {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [proporcional, setProporcional] = useState(true);
  const [semillaTexto, setSemillaTexto] = useState('');
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState('');
  const [confirmarRegenerar, setConfirmarRegenerar] = useState(false);
  const [avisoDemo, setAvisoDemo] = useState('');
  const [errorPreescolar, setErrorPreescolar] = useState('');
  const [preescolarCambiado, setPreescolarCambiado] = useState(false);
  /** Código del estudiante cuyo panel de ajuste está abierto. */
  const [ajustando, setAjustando] = useState<string | null>(null);

  const [errorCarga, setErrorCarga] = useState('');

  useEffect(() => {
    let vigente = true;
    asignacion.cargar()
      .then((d) => { if (vigente) setDatos(d); })
      .catch((e: Error) => { if (vigente) setErrorCarga(e.message); });
    return () => { vigente = false; };
  }, []);
  const recargar = async () => {
    try {
      setDatos(await asignacion.cargar());
      setErrorCarga('');
    } catch (e) {
      setErrorCarga((e as Error).message);
    }
  };

  const propuesta = datos?.propuesta ?? null;
  const aprobada = propuesta?.estado === 'aprobada';
  const puedeAjustar = propuesta !== null && !aprobada;
  const manuales = propuesta?.asignaciones.filter((a) => a.origen === 'manual').length ?? 0;
  const pendientes = datos ? listarPendientes(datos).length : 0;

  const conPreferencias = useMemo(() => {
    if (!datos) return { con: 0, total: 0 };
    const participan = datos.estudiantes.filter((e) => !esPreescolar(e.grado));
    return {
      con: participan.filter((e) => (datos.preferencias[e.codigo]?.length ?? 0) > 0).length,
      total: participan.length,
    };
  }, [datos]);

  async function generarPreferenciasPrueba() {
    if (!asignacion.generarPreferenciasPrueba) return;
    try {
      const n = await asignacion.generarPreferenciasPrueba();
      await recargar();
      setAvisoDemo(n === 0
        ? 'Todos los estudiantes ya tenían preferencias; no se generó ninguna.'
        : `Se generaron preferencias FICTICIAS para ${n} estudiantes. Genera la propuesta de nuevo para usarlas.`);
    } catch (e) {
      setAvisoDemo((e as Error).message);
    }
  }

  async function cambiarCentroSalon(salon: Salon, valor: string) {
    setErrorPreescolar('');
    try {
      await asignacion.elegirCentroSalon(salon, valor === '' ? null : Number(valor));
      await recargar();
      if (propuesta) setPreescolarCambiado(true);
    } catch (e) {
      // El selector vuelve solo al valor guardado, porque el estado no cambió.
      setErrorPreescolar(`${salon.grupo} (${etiquetaJornada(salon.jornada)}): ${(e as Error).message}`);
    }
  }

  function leerSemilla(): number | undefined | null {
    const texto = semillaTexto.trim();
    if (texto === '') return undefined;
    const n = Number(texto);
    return Number.isInteger(n) && n >= 0 && n <= 0xffffffff ? n : null; // null = inválida
  }

  function alEnviarPropuesta(ev: FormEvent) {
    ev.preventDefault();
    setError('');
    if (leerSemilla() === null) {
      setError('La semilla debe ser un número entero entre 0 y 4294967295, o dejarse vacía.');
      return;
    }
    if (manuales > 0) { setConfirmarRegenerar(true); return; } // pedir confirmación en la página
    void generar();
  }

  async function generar() {
    setConfirmarRegenerar(false);
    setGenerando(true);
    try {
      const frescos = await asignacion.cargar(); // datos al día (p. ej. preferencias recién guardadas)
      const resultado = asignar(prepararEntrada(frescos, proporcional, leerSemilla() ?? undefined));
      await asignacion.guardarPropuesta(resultado);
      await recargar();
      setPreescolarCambiado(false);
      setAjustando(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGenerando(false);
    }
  }

  async function ajustar(codigo: string, ofertaId: number, motivo: string) {
    await asignacion.ajustar(codigo, ofertaId, motivo); // si falla, el panel muestra el error
    await recargar();
    setAjustando(null);
  }

  async function aprobar() {
    try {
      await asignacion.aprobar();
    } finally {
      await recargar(); // también si falló: así se ve el estado real
    }
    setAjustando(null);
    setConfirmarRegenerar(false);
  }

  async function reabrir(motivo: string) {
    try {
      await asignacion.reabrir(motivo);
    } finally {
      await recargar();
    }
  }

  if (!datos) {
    return (
      <section className="contenido">
        {errorCarga
          ? <p className="alerta alerta--error" role="alert">{errorCarga}</p>
          : <p className="vacio">Cargando datos…</p>}
      </section>
    );
  }

  const panel = (e: Estudiante) => (
    <PanelAjuste
      key={e.codigo}
      estudiante={e}
      datos={datos}
      onGuardar={(ofertaId, motivo) => ajustar(e.codigo, ofertaId, motivo)}
      onCancelar={() => setAjustando(null)}
    />
  );

  return (
    <section className="contenido">
      <header className="cabecera">
        <div>
          <p className="eyebrow">Coordinación</p>
          <h1>Asignación</h1>
        </div>
      </header>

      {errorCarga && <p className="alerta alerta--error" role="alert">{errorCarga}</p>}

      {asignacion.generarPreferenciasPrueba && (
        <div className="demo">
          <strong>Modo demostración · datos ficticios</strong>
          <span>
            {conPreferencias.con} de {conPreferencias.total} estudiantes (sin contar preescolar) tienen preferencias.
            Para probar el sorteo puedes generar preferencias aleatorias de prueba para quienes no tengan.
          </span>
          <div>
            <button className="boton" onClick={generarPreferenciasPrueba} disabled={aprobada}>
              Generar preferencias de prueba
            </button>
          </div>
          {avisoDemo && <span role="status">{avisoDemo}</span>}
        </div>
      )}

      <Preescolar
        datos={datos}
        error={errorPreescolar}
        bloqueado={aprobada}
        aviso={aprobada ? 'La propuesta está aprobada: para cambiar preescolar, primero reábrela.'
          : preescolarCambiado ? 'Cambiaste preescolar después de generar la propuesta. Genera la propuesta de nuevo para aplicarlo.'
          : ''}
        onCambiar={cambiarCentroSalon}
      />

      <form className="tarjeta propuesta" onSubmit={alEnviarPropuesta}>
        <h2>Generar propuesta</h2>
        <p className="ayuda">
          Se resuelven primero todas las 1.ª opciones, luego las 2.ª y luego las 3.ª. Si un centro tiene más
          solicitudes que cupos libres, se sortean. El resultado queda como <strong>borrador</strong> hasta que se apruebe.
        </p>
        {aprobada && (
          <p className="alerta alerta--aviso">La propuesta está aprobada. Para generar de nuevo, primero reábrela.</p>
        )}
        <fieldset className="propuesta__controles" disabled={aprobada || generando}>
          <label className="casilla">
            <input type="checkbox" checked={proporcional} onChange={(e) => setProporcional(e.target.checked)} />
            Reparto proporcional por salón
          </label>
          <label>Semilla <small className="sutil">(opcional, para repetir un sorteo)</small>
            <input inputMode="numeric" value={semillaTexto} onChange={(e) => setSemillaTexto(e.target.value)} placeholder="Al azar" />
          </label>
          {!confirmarRegenerar && (
            <button className="boton boton--primario">{generando ? 'Generando…' : 'Generar propuesta'}</button>
          )}
        </fieldset>
        {confirmarRegenerar && (
          <div className="confirmacion" role="group" aria-label="Confirmar nueva generación">
            <p className="alerta alerta--aviso">
              El borrador tiene <strong>{manuales}</strong> ajustes manuales. Si generas de nuevo, <strong>se descartarán</strong> (quedará
              registrado en el historial).
            </p>
            <div className="modal__acciones">
              <button type="button" className="boton" onClick={() => setConfirmarRegenerar(false)}>Cancelar</button>
              <button type="button" className="boton boton--primario" onClick={() => void generar()} autoFocus>
                Generar de todos modos
              </button>
            </div>
          </div>
        )}
        {error && <p className="alerta alerta--error" role="alert">{error}</p>}
      </form>

      {propuesta && (
        <>
          <BarraEstado propuesta={propuesta} pendientes={pendientes} onAprobar={aprobar} onReabrir={reabrir} />
          <ResumenPropuesta propuesta={propuesta} datos={datos} pendientes={pendientes} />
        </>
      )}

      <Buscador datos={datos} puedeAjustar={puedeAjustar} ajustando={ajustando} onAjustar={setAjustando} panel={panel} />

      {propuesta && (
        <Pendientes datos={datos} puedeAjustar={puedeAjustar} ajustando={ajustando} onAjustar={setAjustando} panel={panel} />
      )}

      <Reportes datos={datos} />

      <HistorialPropuesta datos={datos} />

      <Historial datos={datos} />
    </section>
  );
}
