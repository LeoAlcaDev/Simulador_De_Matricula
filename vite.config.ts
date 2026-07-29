import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    // El catálogo de cursos incluido pesa bastante para ser un JSON, así que
    // subimos el umbral del aviso: aquí ese tamaño es lo esperado, no un problema.
    chunkSizeWarningLimit: 700,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
