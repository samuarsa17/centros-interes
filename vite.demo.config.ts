// Configuración SOLO para generar la demo en un único archivo HTML (no se usa en el despliegue real).
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  plugins: [react(), viteSingleFile()],
  build: { outDir: 'dist-demo', chunkSizeWarningLimit: 4000 },
});
