import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { Login } from './pages/Login';
import { SeleccionPreferencias } from './pages/SeleccionPreferencias';
import { MisCentros } from './pages/MisCentros';
import { AdminOferta } from './pages/AdminOferta';
import { AdminImportar } from './pages/AdminImportar';
import { AdminAsignacion } from './pages/AdminAsignacion';
import { AdminDocentes } from './pages/AdminDocentes';
import { VerificarCodigo } from './pages/VerificarCodigo';
import { ActivarVerificacion } from './pages/ActivarVerificacion';
import { IconoSalir } from './pages/Iconos';
import { Logo } from './pages/Logo';
import { inscripcionReal } from './data/inscripcion';
import {
  alCerrarseLaSesion, cerrarSesion, estadoActual, iniciarSesion, revisarConfiguracion,
  type EstadoAcceso,
} from './data/autenticacion';
import { MENSAJE_SIN_PERMISOS } from './lib/acceso';

type VistaAdmin = 'oferta' | 'importar' | 'asignacion' | 'docentes';

const VISTAS: Record<VistaAdmin, ComponentType> = {
  oferta: AdminOferta,
  importar: AdminImportar,
  asignacion: AdminAsignacion,
  docentes: AdminDocentes,
};

// ── Inicio de sesión real con Supabase Auth ──────────────────────────────────

export default function App() {
  // Si falta .env.local, se avisa en el inicio de sesión y no se intenta conectar.
  const [errorConfiguracion] = useState(revisarConfiguracion);
  if (errorConfiguracion) return <Login alEnviar={async () => { throw new Error(errorConfiguracion); }} aviso={errorConfiguracion} />;
  return <AppConectada />;
}

function AppConectada() {
  const [estado, setEstado] = useState<EstadoAcceso | null>(null);
  const [cargando, setCargando] = useState(true);
  const [aviso, setAviso] = useState('');
  const [vista, setVista] = useState<VistaAdmin>('oferta');

  function aplicar(e: EstadoAcceso | null) {
    if (e?.pantalla === 'sin-permisos') {
      setEstado(null);
      setAviso(MENSAJE_SIN_PERMISOS);
      return;
    }
    setAviso('');
    setEstado(e);
  }

  // Si la sesión se cierra (Salir, vencida, otra pestaña), vuelve al inicio de sesión.
  useEffect(() => alCerrarseLaSesion(() => setEstado(null)), []);

  // Al abrir: recupera la sesión de esta pestaña, si la hay.
  useEffect(() => {
    let vigente = true;
    estadoActual()
      .then((e) => {
        if (!vigente) return;
        if (e?.pantalla === 'sin-permisos') { setAviso(MENSAJE_SIN_PERMISOS); setEstado(null); }
        else setEstado(e);
      })
      .catch((err: Error) => { if (vigente) setAviso(err.message); })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, []);

  async function entrar(usuario: string, contrasena: string) {
    const e = await iniciarSesion(usuario, contrasena);
    if (e.pantalla === 'sin-permisos') throw new Error(MENSAJE_SIN_PERMISOS);
    aplicar(e);
  }

  async function salir() {
    try { await cerrarSesion(); } finally { setEstado(null); setVista('oferta'); }
  }

  if (cargando) return <p className="sutil cargando-app">Cargando…</p>;
  if (!estado) return <Login alEnviar={entrar} aviso={aviso} />;

  switch (estado.pantalla) {
    case 'verificar-codigo':
      return <VerificarCodigo correo={estado.correo} alVerificar={aplicar} alSalir={salir} />;
    case 'activar-verificacion':
      return <ActivarVerificacion correo={estado.correo} alActivar={aplicar} alSalir={salir} />;
    case 'estudiante':
      return (
        <Marco alSalir={salir} pie="Inicio de sesión real">
          <SeleccionPreferencias fuente={inscripcionReal} />
        </Marco>
      );
    case 'docente':
      // Solo lectura: sus centros y, con la propuesta aprobada, sus estudiantes.
      return (
        <Marco alSalir={salir} pie="Inicio de sesión real">
          <MisCentros />
        </Marco>
      );
    case 'coordinacion':
      // Solo se llega aquí con la sesión en aal2 (lo decide decidirPantalla).
      return (
        <Marco
          menu={<MenuAdmin vista={vista} alCambiar={setVista} />}
          alSalir={salir}
          pie="Inicio de sesión real · datos de Supabase"
        >
          <VistaActual vista={vista} />
        </Marco>
      );
    default:
      return <Login alEnviar={entrar} aviso={MENSAJE_SIN_PERMISOS} />;
  }
}

// ── Piezas comunes ───────────────────────────────────────────────────────────

function Marco({ menu, alSalir, pie, children }: { menu?: ReactNode; alSalir: () => void; pie: string; children: ReactNode }) {
  return (
    <div className="app">
      <nav className="barra">
        <span className="barra__marca"><Logo /><span className="barra__nombre">Centros de Interés</span></span>
        {menu}
        <button type="button" className="barra__salir" onClick={alSalir}><IconoSalir /> Salir</button>
      </nav>
      <main>{children}</main>
      <footer className="pie">{pie}</footer>
    </div>
  );
}

function MenuAdmin({ vista, alCambiar }: { vista: VistaAdmin; alCambiar: (v: VistaAdmin) => void }) {
  return (
    <div className="barra__menu">
      <button className={vista === 'oferta' ? 'activo' : ''} onClick={() => alCambiar('oferta')}>Oferta</button>
      <button className={vista === 'importar' ? 'activo' : ''} onClick={() => alCambiar('importar')}>Estudiantes</button>
      <button className={vista === 'asignacion' ? 'activo' : ''} onClick={() => alCambiar('asignacion')}>Asignación</button>
      <button className={vista === 'docentes' ? 'activo' : ''} onClick={() => alCambiar('docentes')}>Docentes</button>
    </div>
  );
}

function VistaActual({ vista }: { vista: VistaAdmin }) {
  const Vista = VISTAS[vista];
  return <Vista />;
}
