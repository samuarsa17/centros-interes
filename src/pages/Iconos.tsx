// Iconos de línea en SVG (sin librerías). Toman el color del texto (currentColor) y son decorativos
// (aria-hidden): el botón lleva su texto o, si es solo icono, su nombre en title y aria-label.

import type { ReactNode } from 'react';

function Icono({ children }: { children: ReactNode }) {
  return (
    <svg className="icono" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

/** Más: agregar. */
export const IconoAgregar = () => (
  <Icono><path d="M12 5v14" /><path d="M5 12h14" /></Icono>
);

/** Flecha hacia abajo a una bandeja: descargar. */
export const IconoDescargar = () => (
  <Icono><path d="M12 4v11" /><path d="m7 10 5 5 5-5" /><path d="M4 19h16" /></Icono>
);

/** Flecha hacia arriba desde una bandeja: subir un archivo. */
export const IconoSubir = () => (
  <Icono><path d="M12 15V4" /><path d="m7 9 5-5 5 5" /><path d="M4 19h16" /></Icono>
);

/** Llave: restablecer contraseña. */
export const IconoLlave = () => (
  <Icono><circle cx="8" cy="15" r="4" /><path d="m11 12 9-9" /><path d="m17 6 3 3" /><path d="m14 9 2 2" /></Icono>
);

/** Flecha que entra a un recuadro: asignar a un centro. */
export const IconoAsignar = () => (
  <Icono><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" /><path d="M3 12h11" /><path d="m10 8 4 4-4 4" /></Icono>
);

/** Puerta con flecha hacia afuera: salir (cerrar sesión). */
export const IconoSalir = () => (
  <Icono><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5" /><path d="M21 12H9" /></Icono>
);

/** Flecha hacia arriba: subir en el orden. */
export const IconoArriba = () => (
  <Icono><path d="M12 19V5" /><path d="m5 12 7-7 7 7" /></Icono>
);

/** Flecha hacia abajo: bajar en el orden. */
export const IconoAbajo = () => (
  <Icono><path d="M12 5v14" /><path d="m19 12-7 7-7-7" /></Icono>
);

/** Equis: quitar. */
export const IconoQuitar = () => (
  <Icono><path d="M18 6 6 18" /><path d="m6 6 12 12" /></Icono>
);

/** Lápiz: editar. */
export const IconoEditar = () => (
  <Icono><path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" /></Icono>
);

/** Círculo tachado: desactivar. */
export const IconoDesactivar = () => (
  <Icono><circle cx="12" cy="12" r="9" /><path d="m5.7 5.7 12.6 12.6" /></Icono>
);

/** Círculo con visto: activar. */
export const IconoActivar = () => (
  <Icono><circle cx="12" cy="12" r="9" /><path d="m8 12.5 2.7 2.7L16 9.8" /></Icono>
);

/** Papelera: eliminar. */
export const IconoEliminar = () => (
  <Icono>
    <path d="M3 6h18" /><path d="M8 6V4h8v2" /><path d="M19 6 18 20H6L5 6" /><path d="M10 11v5" /><path d="M14 11v5" />
  </Icono>
);

/** Persona con un más: crear la cuenta de un docente. */
export const IconoCrearCuenta = () => (
  <Icono><circle cx="9" cy="8" r="4" /><path d="M2 21a7 7 0 0 1 14 0" /><path d="M19 8v6" /><path d="M16 11h6" /></Icono>
);

/** Persona con un menos: quitar la cuenta de un docente. */
export const IconoQuitarCuenta = () => (
  <Icono><circle cx="9" cy="8" r="4" /><path d="M2 21a7 7 0 0 1 14 0" /><path d="M16 11h6" /></Icono>
);

/** Ángulo hacia abajo: abrir o cerrar una sección plegable (se gira hacia la derecha cuando está cerrada). */
export const IconoDesplegar = () => (
  <Icono><path d="m6 9 6 6 6-6" /></Icono>
);
