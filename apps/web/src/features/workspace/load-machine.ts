import { createServerFn } from '@tanstack/react-start'
import type { Machine } from '@mux/protocol'

type WorkspaceAccess =
  | { status: 401 }
  | { status: 503 }
  | {
      status: 200
      workspaceKey: string
      workspaces: { id: string; name: string; description: string }[]
      snapshot: Machine
    }

export const loadWorkspace = createServerFn({ method: 'GET' }).handler(
  async (): Promise<WorkspaceAccess> => {
    const { getRequest, setResponseHeader } =
      await import('@tanstack/react-start/server')
    const { forwardHub } = await import('@/server/hub-client')
    setResponseHeader('Cache-Control', 'no-store')
    const response = await forwardHub(getRequest(), '/internal/workspace')
    if (response.status === 401) return { status: 401 }
    if (!response.ok) return { status: 503 }
    return response.json()
  },
)
