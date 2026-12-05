import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // relative base so the built SPA also works from file:// inside Electron
  base: './',
  plugins: [react(), tailwindcss()],
  // keep the documented dev port (README / help page say 5199)
  server: { port: 5199 },
});
