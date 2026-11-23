import { useState, type FormEvent } from 'react';
import { CONTRASENA_DEMO } from '../data/repositorio';
import { Logo } from './Logo';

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
    <div className="acceso">
      {/* Tarjeta dividida: panel verde con la identidad de la app y, al lado, el formulario. */}
      <div className="acceso__tarjeta acceso__tarjeta--dividida">
        <section className="acceso__panel">
          <Logo tamano={72} medallon />
          <p className="acceso__institucion">Institución Educativa San Francisco de Asís</p>
          <h1>Centros de Interés</h1>
          <p className="acceso__lema">Inscríbete y elige, en orden, los tres centros que más te gustan.</p>
          <ol className="acceso__pasos">
            <li>Ingresa con el código y la contraseña de tu tarjeta.</li>
            <li>Elige tres Centros de Interés en orden de preferencia.</li>
            <li>Guarda tus opciones antes de que cierre la inscripción.</li>
          </ol>
        </section>

      <form className="acceso__form" onSubmit={enviar}>
        <div>
          <h2>Iniciar sesión</h2>
          <p className="ayuda">Escribe los datos que te entregó coordinación.</p>
        </div>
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
        <p className="ayuda acceso__nota">¿Olvidaste tu contraseña? Acércate a coordinación para restablecerla.</p>
      </form>
      </div>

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
