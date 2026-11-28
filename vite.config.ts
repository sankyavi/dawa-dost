import { defineConfig } from 'vitest/config'
import { loadEnv, type Plugin, type ViteDevServer } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import type { IncomingMessage, ServerResponse } from 'node:http'

/**
 * Dev only: serve the Vercel functions in /api from `npm run dev`, so real providers can be tried
 * locally with a .env file (server-side env is never exposed to the client bundle).
 */
function devApi(): Plugin {
  return {
    name: 'dawadost-dev-api',
    apply: 'serve',
    configureServer(server: ViteDevServer) {
      Object.assign(process.env, loadEnv('development', process.cwd(), ''))
      server.middlewares.use('/api', async (req: IncomingMessage, res: ServerResponse, next) => {
        const name = (req.url ?? '').split('?')[0]!.replace(/^\/+/, '')
        if (!/^[a-z]+$/.test(name)) return next()
        try {
          const mod = (await server.ssrLoadModule(`/api/${name}.ts`)) as Record<string, (r: Request) => Promise<Response>>
          const handler = mod[req.method ?? 'GET']
          if (!handler) {
            res.statusCode = 405
            return res.end()
          }
          const chunks: Buffer[] = []
          for await (const c of req) chunks.push(c as Buffer)
          const body = chunks.length ? Buffer.concat(chunks) : undefined
          const request = new Request(`http://localhost/api/${name}`, {
            method: req.method,
            headers: req.headers as Record<string, string>,
            body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
          })
          const response = await handler(request)
          res.statusCode = response.status
          response.headers.forEach((v, k) => res.setHeader(k, v))
          res.end(Buffer.from(await response.arrayBuffer()))
        } catch (e) {
          server.config.logger.error(`[dev-api] ${name}: ${e instanceof Error ? e.stack : e}`)
          res.statusCode = 500
          res.end(JSON.stringify({ error: 'dev api error' }))
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), devApi()],
  test: { environment: 'node', include: ['src/**/*.test.ts', 'shared/**/*.test.ts', 'test/**/*.test.ts'] },
})
