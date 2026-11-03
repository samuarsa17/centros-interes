import { useState } from 'react';
import { Login } from './pages/Login';
import { SeleccionPreferencias } from './pages/SeleccionPreferencias';
import { AdminOferta } from './pages/AdminOferta';
import { AdminImportar } from './pages/AdminImportar';
import type { Sesion } from './types';

type VistaAdmin = 'oferta' | 'importar';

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
          </div>
        )}
        <button className="barra__salir" onClick={() => setSesion(null)}>Salir</button>
      </nav>
      <main>
        {sesion.rol === 'estudiante'
          ? <SeleccionPreferencias estudiante={sesion.estudiante} />
          : vista === 'oferta' ? <AdminOferta /> : <AdminImportar />}
      </main>
      <footer className="pie">Modo demostración · datos ficticios · los cambios se pierden al recargar</footer>
    </div>
  );
}
