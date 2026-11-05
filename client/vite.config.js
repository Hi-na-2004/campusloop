import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In dev, the proxy makes the API and WebSocket same-origin, so the defaults in
// .env.example (VITE_API_URL=/api, empty VITE_SOCKET_URL) work without CORS or cookie issues.
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:5000', changeOrigin: true },
      '/socket.io': { target: 'http://localhost:5000', ws: true, changeOrigin: true },
    },
  },
});
