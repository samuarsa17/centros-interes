import { useState, type FormEvent } from 'react';
import { CONTRASENA_DEMO } from '../data/repositorio';

interface Props {
  /** Intenta iniciar sesión; si falla, lanza un Error con el mensaje para mostrar. */
  alEnviar: (usuario: string, contrasena: string) => Promise<void>;
  /** true = modo demostración (muestra las cuentas ficticias). */
  demo: boolean;
  /** Mensaje para mostrar al llegar (p. ej. "Tu cuenta no tiene permisos…"). */
  aviso?: string;
}

export function Login({ alEnviar, demo, aviso }: Props) {
  const [usuario, setUsuario] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError('');
    setCargando(true);
    try {
      await alEnviar(usuario, contrasena);
    } catch (err) {
      setError((err as Error).message);
      setContrasena('');
    } finally {
      setCargando(false);
    }
  }

  const mensaje = error || aviso;

  return (
    <div className="login">
      <div className="login__marca">
        <p className="eyebrow">Institución Educativa San Francisco de Asís</p>
        <h1>Centros de Interés</h1>
        <p className="login__lema">Inscríbete y elige, en orden, los tres centros que más te gustan.</p>
      </div>

      <form className="tarjeta login__form" onSubmit={enviar}>
        <h2>Iniciar sesión</h2>
        <label>
          {demo ? 'Código institucional' : 'Código institucional (o correo, si eres de coordinación)'}
          <input value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="username"
            placeholder={demo ? 'Ej. DEMO-01' : 'Ej. 2027A015'} autoCapitalize="none" spellCheck={false} required />
        </label>
        <label>
          Contraseña
          <input type="password" value={contrasena} onChange={(e) => setContrasena(e.target.value)}
            autoComplete="current-password" required />
        </label>
        {mensaje && <p className="alerta alerta--error" role="alert">{mensaje}</p>}
        <button className="boton boton--primario" disabled={cargando}>
          {cargando ? 'Ingresando…' : 'Ingresar'}
        </button>
        <p className="ayuda">¿Olvidaste tu contraseña? Acércate a coordinación para restablecerla.</p>
      </form>

      {demo && (
        <aside className="demo">
          <strong>Modo demostración — todos los datos son ficticios.</strong>
          <span>Contraseña para todas las cuentas: <code>{CONTRASENA_DEMO}</code></span>
          <span>Coordinación: <code>coordinacion</code></span>
          <span>Estudiantes: <code>DEMO-01</code> (4°), <code>DEMO-02</code> (1°), <code>DEMO-03</code> (7°),{' '}
            <code>DEMO-04</code> (Transición), <code>DEMO-05</code> (10°)</span>
        </aside>
      )}
    </div>
  );
}
