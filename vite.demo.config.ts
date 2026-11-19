// Configuración SOLO para generar la demo en un único archivo HTML (no se usa en el despliegue real).
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  plugins: [react(), viteSingleFile()],
  // La demo siempre usa los datos simulados (no necesita .env.local ni Supabase).
  // Las variables de Supabase se vacían para que el HTML de la demo no lleve la URL ni la clave.
  define: {
    'import.meta.env.VITE_MODO_DEMO': JSON.stringify('1'),
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(''),
    'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(''),
  },
  build: { outDir: 'dist-demo', chunkSizeWarningLimit: 4000 },
});
