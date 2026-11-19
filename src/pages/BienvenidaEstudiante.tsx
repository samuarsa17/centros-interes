// TEMPORAL (entrega 3): pantalla del estudiante con inicio de sesión real.
// Lee su propia fila desde Supabase (RLS solo deja ver la suya). El formulario de preferencias
// llegará cuando la capa de datos se conecte a Supabase.
import { useEffect, useState } from 'react';
import { miEstudiante, type MiEstudiante } from '../data/autenticacion';
import { etiquetaGrado } from '../data/grados';

export function BienvenidaEstudiante() {
  const [datos, setDatos] = useState<MiEstudiante | null | undefined>(undefined);
  const [error, setError] = useState('');

  useEffect(() => {
    let vigente = true;
    miEstudiante()
      .then((d) => { if (vigente) setDatos(d); })
      .catch((err: Error) => { if (vigente) setError(err.message); });
    return () => { vigente = false; };
  }, []);

  if (error) return <p className="alerta alerta--error" role="alert">{error}</p>;
  if (datos === undefined) return <p className="sutil">Cargando tus datos…</p>;
  if (datos === null) {
    return <p className="alerta alerta--aviso">Tu cuenta no está vinculada a un estudiante. Comunícate con coordinación.</p>;
  }

  return (
    <section className="tarjeta">
      <header className="saludo">
        <p className="eyebrow">Grado {etiquetaGrado(datos.grado)}{datos.grupo ? ` · Grupo ${datos.grupo}` : ''}</p>
        <h1>Hola, {datos.nombres}</h1>
      </header>
      <p>Pronto podrás elegir aquí, en orden, tus tres Centros de Interés.</p>
    </section>
  );
}
