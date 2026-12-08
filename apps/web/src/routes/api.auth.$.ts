import { createFileRoute } from '@tanstack/react-router'
import { getWebAuth } from '@/server/auth.server'

async function handle({ request }: { request: Request }) {
  const auth = await getWebAuth(request).catch(() => undefined)
  return auth ? auth.handler(request) : new Response(null, { status: 503 })
}

export const Route = createFileRoute('/api/auth/$')({
  server: { handlers: { GET: handle, POST: handle } },
})
