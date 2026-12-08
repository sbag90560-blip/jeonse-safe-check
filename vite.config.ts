import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages project site: https://sbag90560-blip.github.io/jeonse-safe-check/
export default defineConfig({
  base: '/jeonse-safe-check/',
  plugins: [react()],
  build: {
    target: 'es2020',
    assetsInlineLimit: 0,
  },
});
