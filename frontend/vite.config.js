import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In local dev, Vite forwards API + websocket calls to the backend on :4000.
// In Docker/Kubernetes, nginx does the same job (see nginx.conf.template).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:4000',
      '/socket.io': { target: 'http://localhost:4000', ws: true },
    },
  },
});
