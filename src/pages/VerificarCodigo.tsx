// Coordinación con la verificación en dos pasos ya activada: pide el código de 6 dígitos.
import { useState, type FormEvent } from 'react';
import { verificarCodigo, type EstadoAcceso } from '../data/autenticacion';
import { IconoSalir } from './Iconos';
import { Logo } from './Logo';

interface Props {
  correo: string;
  alVerificar: (estado: EstadoAcceso) => void;
  alSalir: () => void;
}

export function VerificarCodigo({ correo, alVerificar, alSalir }: Props) {
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError('');
    setCargando(true);
    try {
      alVerificar(await verificarCodigo(codigo));
    } catch (err) {
      setError((err as Error).message);
      setCodigo('');
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="acceso acceso--estrecho">
      <form className="acceso__tarjeta acceso__form" onSubmit={enviar}>
        <div className="acceso__marca"><Logo tamano={44} /><span>Centros de Interés</span></div>
        <div>
          <p className="eyebrow">Verificación en dos pasos</p>
          <h2>Escribe el código de tu app autenticadora</h2>
          <p className="acceso__cuenta">Cuenta: <strong>{correo}</strong></p>
        </div>
        <p className="ayuda">Abre la app (Google Authenticator, Microsoft Authenticator u otra) y escribe los 6 dígitos
          de “Centros de Interés”.</p>
        <label>
          Código de 6 dígitos
          <input className="campo-codigo" value={codigo} onChange={(e) => setCodigo(e.target.value)} inputMode="numeric"
            autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} placeholder="123456" required autoFocus />
        </label>
        {error && <p className="alerta alerta--error" role="alert">{error}</p>}
        <button className="boton boton--primario" disabled={cargando}>{cargando ? 'Verificando…' : 'Verificar'}</button>
        <button type="button" className="boton acceso__salir" onClick={alSalir}><IconoSalir /> Salir</button>
      </form>
    </div>
  );
}
