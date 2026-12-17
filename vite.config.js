import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue()],
  server: {
    // 5273 y no el 5173 por defecto: Windows reserva el rango 5102-5201
    // (exclusión de Hyper-V/WSL) y no deja usar el 5173.
    port: 5373, // AXOM: 5373 para poder abrirlo junto al Monitor de actiVida (5273)
    // Para abrirlo desde otra red con un túnel temporal de Cloudflare (*.trycloudflare.com)
    allowedHosts: ['.trycloudflare.com'],
    // Proxy: cualquier llamada a /api la reenvía al backend.
    // Así en el frontend puedes usar fetch('/api/corredores') sin líos de CORS.
    proxy: {
      '/api': {
        // 127.0.0.1 y no "localhost": Node resuelve localhost a IPv6 (::1)
        // y el backend escucha en IPv4, así que la conexión sería rechazada.
        target: 'http://127.0.0.1:3100', // axom-back,
        changeOrigin: true,
      },
    },
  },
});
