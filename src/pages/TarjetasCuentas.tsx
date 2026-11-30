// Vista a pantalla completa con las tarjetas recortables de las cuentas creadas o restablecidas.
// Las contraseñas solo existen en la memoria de esta vista: no se guardan en el navegador ni en la
// base de datos, y desaparecen al cerrarla. Mientras haya tarjetas, recargar o cerrar la pestaña
// muestra el aviso del navegador.

import { useEffect, useState } from 'react';
import { resumirResultados, type Tarjeta } from '../lib/creacionCuentas';
import type { ResultadoCuenta } from '../types';

interface Props {
  titulo: string;
  tarjetas: Tarjeta[];
  /** Todos los resultados (para el resumen y los motivos). Vacío al restablecer. */
  resultados: ResultadoCuenta[];
  /** Si un lote falló: cuántos quedaron sin procesar y por qué. */
  pendientes?: number;
  error?: string;
  /** 'docentes': la tarjeta muestra el correo (no un código) y el aviso no habla de menores. */
  tipo?: 'estudiantes' | 'docentes';
  alCerrar: () => void;
}

export function TarjetasCuentas({ titulo, tarjetas, resultados, pendientes = 0, error, tipo = 'estudiantes', alCerrar }: Props) {
  const [confirmando, setConfirmando] = useState(false);
  const hayContrasenas = tarjetas.length > 0;
  const docentes = tipo === 'docentes';

  useEffect(() => {
    if (!hayContrasenas) return;
    const avisar = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, [hayContrasenas]);

  const resumen = resumirResultados(resultados);
  const noCreadas = resultados.filter((r) => r.resultado !== 'creada');

  return (
    <div className="vista-tarjetas" role="dialog" aria-modal="true" aria-labelledby="titulo-tarjetas">
      <div className="vista-tarjetas__controles">
        <header className="cabecera">
          <div>
            <p className="eyebrow">Coordinación · Cuentas de {docentes ? 'docentes' : 'estudiantes'}</p>
            <h1 id="titulo-tarjetas">{titulo}</h1>
          </div>
          <div className="modal__acciones">
            {hayContrasenas && <button className="boton boton--primario" onClick={() => window.print()}>Imprimir tarjetas</button>}
            <button className="boton" onClick={() => (hayContrasenas ? setConfirmando(true) : alCerrar())}>Cerrar</button>
          </div>
        </header>

        {hayContrasenas && (
          <p className="alerta alerta--aviso" role="alert">
            <strong>Imprime o guarda estas tarjetas ahora. Las contraseñas no se podrán volver a ver.</strong>{' '}
            {docentes
              ? 'Entrégala solo al docente. Si la guardas como PDF, imprímelo y bórralo.'
              : 'Si las guardas como PDF, recuerda que contienen contraseñas de menores de edad: imprímelo y bórralo.'}
          </p>
        )}

        {error && (
          <p className="alerta alerta--error" role="alert">
            Se detuvo la creación: {error}
            {pendientes > 0 && <> Quedaron <strong>{pendientes}</strong> estudiantes sin procesar; vuelve a pulsar
              “Crear cuentas” para intentarlo de nuevo.</>}
          </p>
        )}

        {resultados.length > 0 && (
          <div className="resumen">
            <div><strong>{resumen.creadas}</strong><span>creadas</span></div>
            <div className={resumen.omitidas ? 'resumen--aviso' : ''}><strong>{resumen.omitidas}</strong><span>omitidas</span></div>
            <div className={resumen.conError ? 'resumen--error' : ''}><strong>{resumen.conError}</strong><span>con error</span></div>
          </div>
        )}

        {noCreadas.length > 0 && (
          <details className="errores" open={resumen.creadas === 0}>
            <summary>Omitidas y con error ({noCreadas.length})</summary>
            <ul>
              {noCreadas.map((r) => (
                <li key={r.id}>
                  <strong>{r.codigo ?? `id ${r.id}`}</strong> {r.apellidos ?? ''} {r.nombres ?? ''}
                  {' — '}{r.resultado === 'omitida' ? 'Omitida' : 'Error'}: {r.error}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>

      {hayContrasenas && (
        <div className="impresion">
          {tarjetas.map((t) => (
            <article key={t.id} className="tarjeta-cuenta">
              <p className="tarjeta-cuenta__colegio">I.E. San Francisco de Asís · Centros de Interés</p>
              <p className="tarjeta-cuenta__nombre">{t.nombreCompleto}</p>
              <p className="tarjeta-cuenta__salon">{t.salon}</p>
              <dl>
                <dt>{docentes ? 'Correo' : 'Código'}</dt><dd><code>{t.codigo}</code></dd>
                <dt>Contraseña</dt><dd><code className="tarjeta-cuenta__clave">{t.contrasena}</code></dd>
              </dl>
              <p className="tarjeta-cuenta__direccion">Entra en <strong>{t.direccion}</strong></p>
            </article>
          ))}
        </div>
      )}

      {confirmando && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="titulo-cerrar" onClick={() => setConfirmando(false)}>
          <div className="modal__caja tarjeta" onClick={(e) => e.stopPropagation()}>
            <h2 id="titulo-cerrar">¿Ya imprimiste o guardaste las tarjetas?</h2>
            <p>Al cerrar, las contraseñas se borran de la pantalla y no se podrán volver a ver.
              Si se pierde una, habrá que restablecerla.</p>
            <div className="modal__acciones">
              <button className="boton" onClick={() => setConfirmando(false)}>Volver a las tarjetas</button>
              <button className="boton boton--primario" onClick={alCerrar}>Sí, cerrar y borrar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
