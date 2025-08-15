import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
// Allow overriding the backend URL via env (useful in Docker Compose)
const backendTarget = process.env.VITE_BACKEND_URL || 'http://localhost:3000'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/api': {
        target: backendTarget,
        changeOrigin: true,
        // keep the same /api path on backend
        rewrite: (path) => path,
      },
    },
  },
})
