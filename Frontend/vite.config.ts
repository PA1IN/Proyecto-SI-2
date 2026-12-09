import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
      // Login de RRHH por el mismo origen: su CORS no acepta nuestro front.
      '/rrhh': {
        target: 'http://localhost:3002',
        changeOrigin: true,
        rewrite: (ruta) => ruta.replace(/^\/rrhh/, ''),
      },
    },
  },
})