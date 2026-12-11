import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': '/src' } },
  server: { port: 5188 },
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
})
