import { useState, type ComponentType } from 'react';
import { Login } from './pages/Login';
import { SeleccionPreferencias } from './pages/SeleccionPreferencias';
import { AdminOferta } from './pages/AdminOferta';
import { AdminImportar } from './pages/AdminImportar';
import { AdminAsignacion } from './pages/AdminAsignacion';
import { repositorio } from './data/repositorio';
import type { Sesion } from './types';

type VistaAdmin = 'oferta' | 'importar' | 'asignacion';

const VISTAS: Record<VistaAdmin, ComponentType> = {
  oferta: AdminOferta,
  importar: AdminImportar,
  asignacion: AdminAsignacion,
};

export default function App() {
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const [vista, setVista] = useState<VistaAdmin>('oferta');

  if (!sesion) return <Login onIngresar={setSesion} />;

  return (
    <div className="app">
      <nav className="barra">
        <span className="barra__marca">Centros de Interés</span>
        {sesion.rol === 'coordinacion' && (
          <div className="barra__menu">
            <button className={vista === 'oferta' ? 'activo' : ''} onClick={() => setVista('oferta')}>Oferta</button>
            <button className={vista === 'importar' ? 'activo' : ''} onClick={() => setVista('importar')}>Estudiantes</button>
            <button className={vista === 'asignacion' ? 'activo' : ''} onClick={() => setVista('asignacion')}>Asignación</button>
          </div>
        )}
        <button className="barra__salir" onClick={() => { void repositorio.cerrarSesion(); setSesion(null); }}>Salir</button>
      </nav>
      <main>
        {sesion.rol === 'estudiante'
          ? <SeleccionPreferencias estudiante={sesion.estudiante} />
          : <VistaActual vista={vista} />}
      </main>
      <footer className="pie">Modo demostración · datos ficticios · los cambios se pierden al recargar</footer>
    </div>
  );
}

function VistaActual({ vista }: { vista: VistaAdmin }) {
  const Vista = VISTAS[vista];
  return <Vista />;
}
