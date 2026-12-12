import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/**
 * Serves POST /api/agent inside `npm run dev`, using the same handler as the
 * Vercel function. Server-only variables (OPENROUTER_API_KEY) are read here and
 * never reach the browser bundle: Vite only exposes variables prefixed VITE_.
 */
function agentDevApi(env: Record<string, string>): Plugin {
  return {
    name: 'agent-dev-api',
    configureServer(server) {
      server.middlewares.use('/api/agent', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405
          res.end()
          return
        }
        let raw = ''
        for await (const chunk of req) {
          raw += chunk
          if (raw.length > 64_000) break
        }
        let body: unknown = null
        try {
          body = JSON.parse(raw)
        } catch {
          /* handled as bad request */
        }
        const { handleAgent } = (await server.ssrLoadModule('/server/agent.ts')) as typeof import('./server/agent')
        const result = await handleAgent(body, env, req.socket.remoteAddress ?? 'local')
        res.statusCode = result.status
        res.setHeader('Content-Type', 'application/json')
        res.setHeader('Cache-Control', 'no-store')
        res.end(JSON.stringify(result.body))
      })
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), agentDevApi(loadEnv(mode, process.cwd(), ''))],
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
}))
