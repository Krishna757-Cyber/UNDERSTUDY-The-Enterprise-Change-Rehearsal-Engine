import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'build',
    emptyOutDir: true,
    sourcemap: false,
    chunkSizeWarningLimit: 1400,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes('/three/') ||
            id.includes('\\three\\') ||
            id.includes('@react-three') ||
            id.includes('postprocessing')
          ) {
            return 'three-stage';
          }
          if (id.includes('gsap')) {
            return 'gsap-story';
          }
          return undefined;
        },
      },
    },
  },
});