import { createFileRoute } from '@tanstack/react-router'
import { getAuth } from '@/server/workspace-auth.server'

async function handle({ request }: { request: Request }) {
  const hub = await getAuth(request)
  return hub ? hub.auth.handler(request) : new Response(null, { status: 503 })
}

export const Route = createFileRoute('/api/auth/$')({
  server: { handlers: { GET: handle, POST: handle } },
})
