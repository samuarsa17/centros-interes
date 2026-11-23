// Coordinación sin verificación en dos pasos: la activa con un código QR (o la clave en texto).
import { useEffect, useState, type FormEvent } from 'react';
import { confirmarActivacion, prepararActivacion, type DatosActivacion, type EstadoAcceso } from '../data/autenticacion';
import { agruparClave } from '../lib/acceso';
import { IconoSalir } from './Iconos';
import { Logo } from './Logo';

interface Props {
  correo: string;
  alActivar: (estado: EstadoAcceso) => void;
  alSalir: () => void;
}

export function ActivarVerificacion({ correo, alActivar, alSalir }: Props) {
  const [datos, setDatos] = useState<DatosActivacion | null>(null);
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  useEffect(() => {
    let vigente = true; // evita mostrar un QR viejo si el efecto se repite (modo estricto de React)
    prepararActivacion()
      .then((d) => { if (vigente) setDatos(d); })
      .catch((err: Error) => { if (vigente) setError(err.message); });
    return () => { vigente = false; };
  }, []);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!datos) return;
    setError('');
    setCargando(true);
    try {
      alActivar(await confirmarActivacion(datos.factorId, codigo));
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
          <h2>Activa la verificación en dos pasos</h2>
          <p className="acceso__cuenta">Cuenta: <strong>{correo}</strong></p>
        </div>
        <p className="ayuda">Coordinación la necesita para entrar. Hazlo una sola vez:</p>
        <ol className="pasos">
          <li>Instala en tu celular una app autenticadora (Google Authenticator, Microsoft Authenticator u otra).</li>
          <li>En la app, agrega una cuenta y escanea este código QR.</li>
          <li>Escribe abajo los 6 dígitos que muestra la app.</li>
        </ol>

        {!datos && !error && <p className="sutil">Preparando el código QR…</p>}
        {datos && (
          <div className="qr">
            <img src={datos.qr} alt="Código QR para la app autenticadora" width={200} height={200} />
            <p className="ayuda">¿No puedes escanearlo? Escribe esta clave en la app:</p>
            <code className="qr__clave">{agruparClave(datos.clave)}</code>
          </div>
        )}

        <label>
          Código de 6 dígitos
          <input className="campo-codigo" value={codigo} onChange={(e) => setCodigo(e.target.value)} inputMode="numeric"
            autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} placeholder="123456" required
            disabled={!datos} />
        </label>
        {error && <p className="alerta alerta--error" role="alert">{error}</p>}
        <button className="boton boton--primario" disabled={!datos || cargando}>
          {cargando ? 'Verificando…' : 'Activar y entrar'}
        </button>
        <button type="button" className="boton acceso__salir" onClick={alSalir}><IconoSalir /> Salir</button>
      </form>
    </div>
  );
}
