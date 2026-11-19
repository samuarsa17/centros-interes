// Coordinación con la verificación en dos pasos ya activada: pide el código de 6 dígitos.
import { useState, type FormEvent } from 'react';
import { verificarCodigo, type EstadoAcceso } from '../data/autenticacion';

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
    <div className="login login--una-columna">
      <form className="tarjeta login__form" onSubmit={enviar}>
        <p className="eyebrow">Verificación en dos pasos · {correo}</p>
        <h2>Escribe el código de tu app autenticadora</h2>
        <p className="ayuda">Abre la app (Google Authenticator, Microsoft Authenticator u otra) y escribe los 6 dígitos
          de “Centros de Interés”.</p>
        <label>
          Código de 6 dígitos
          <input value={codigo} onChange={(e) => setCodigo(e.target.value)} inputMode="numeric"
            autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} placeholder="123456" required autoFocus />
        </label>
        {error && <p className="alerta alerta--error" role="alert">{error}</p>}
        <button className="boton boton--primario" disabled={cargando}>{cargando ? 'Verificando…' : 'Verificar'}</button>
        <button type="button" className="boton boton--texto" onClick={alSalir}>Salir</button>
      </form>
    </div>
  );
}
