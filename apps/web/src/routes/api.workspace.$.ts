import { createFileRoute } from '@tanstack/react-router'
import { forwardHub } from '@/server/hub-client'

const handle = ({ request }: { request: Request }) => forwardHub(request)

export const Route = createFileRoute('/api/workspace/$')({
  server: {
    handlers: { GET: handle, POST: handle, PATCH: handle, DELETE: handle },
  },
})
