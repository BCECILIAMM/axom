import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath } from 'node:url';

// Tailwind CSS (gratuito). Si todavía no corres `npm install`, el Monitor abre igual
// sin las clases de Tailwind y avisa en la terminal.
let tailwind = null;
try {
  tailwind = (await import('@tailwindcss/vite')).default;
} catch {
  console.warn('[AXOM] Falta instalar Tailwind: corre `npm install` en la carpeta axom.');
}
const sinTailwind = fileURLToPath(new URL('./src/estilos/sin-tailwind.css', import.meta.url));

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue(), ...(tailwind ? [tailwind()] : [])],
  resolve: {
    alias: tailwind ? [] : [{ find: './estilos/tailwind.css', replacement: sinTailwind }],
  },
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
