import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// The API (menu, orders, AI waiter) is the separate backend in food-ordering-admin/backend.
// In development, /api is forwarded to it so the app and API share one origin.
// In production, set VITE_API_URL to the deployed backend's address.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@': '/src' } },
    server: {
      port: 5188,
      proxy: { '/api': { target: env.DEV_API_PROXY || 'http://localhost:8787', changeOrigin: true } },
    },
    preview: {
      port: 5188,
      proxy: { '/api': { target: env.DEV_API_PROXY || 'http://localhost:8787', changeOrigin: true } },
    },
    build: {
      target: 'es2022',
      rollupOptions: {
        output: {
          // Libraries change rarely: separate files stay cached between app updates
          // and download in parallel with the app code.
          manualChunks: {
            react: ['react', 'react-dom', 'react-dom/client', 'react-router'],
            motion: ['motion/react'],
          },
        },
      },
    },
  }
})
