// Vercel Function: POST /api/agent. Set OPENROUTER_API_KEY in the Vercel project's
// Environment Variables (never with a VITE_ prefix, which would ship it to browsers).
import { handleAgent } from '../server/agent'

export async function POST(request: Request): Promise<Response> {
  const body = await request.json().catch(() => null)
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  const result = await handleAgent(body, process.env, ip)
  return Response.json(result.body, { status: result.status, headers: { 'Cache-Control': 'no-store' } })
}
