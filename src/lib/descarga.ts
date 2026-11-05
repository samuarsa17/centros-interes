// Descarga de archivos generados en el navegador (sin enviarlos a ningún servidor).

export const TIPO_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export function descargarArchivo(datos: BlobPart, nombre: string, tipo: string): void {
  const url = URL.createObjectURL(new Blob([datos], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Liberar la URL enseguida puede cortar la descarga en algunos navegadores (Safari, Firefox).
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
