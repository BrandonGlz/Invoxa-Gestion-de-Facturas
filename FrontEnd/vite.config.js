import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      // Permite importar como '@/assets/iconos/facturas' en vez de rutas
      // relativas largas ('../../../assets/...') dentro de src/.
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
