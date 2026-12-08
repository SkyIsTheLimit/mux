import { redirect } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import type { Machine } from '@mux/protocol'

type WorkspaceData = {
  workspaceKey: string
  workspaces: { id: string; name: string; description: string }[]
  snapshot: Machine
}

export const loadWorkspace = createServerFn({ method: 'GET' }).handler(
  async (): Promise<WorkspaceData> => {
    const { getRequest, setResponseHeader, setResponseStatus } =
      await import('@tanstack/react-start/server')
    const { forwardHub } = await import('@/server/hub-client')
    setResponseHeader('Cache-Control', 'no-store')
    const response = await forwardHub(getRequest(), '/internal/workspace')
    if (response.status === 401)
      throw redirect({ to: '/signin', replace: true })
    if (!response.ok) {
      setResponseStatus(503)
      throw new Error('Mux is unavailable.')
    }
    return response.json()
  },
)
