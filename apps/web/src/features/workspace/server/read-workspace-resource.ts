import { createServerFn } from '@tanstack/react-start'
import { readWorkspaceResponse } from '@/lib/hub-client-for-workspace'

const resources = [
  'activity',
  'artifacts',
  'workers/custom',
  'bot/profile',
  'bot/instructions',
  'bot/skills',
] as const

type WorkspaceRead = {
  workspaceKey: string
  resource: (typeof resources)[number]
}

export const readWorkspaceResource = createServerFn({ method: 'GET' })
  .validator((data: WorkspaceRead | null | undefined) => {
    if (
      typeof data?.workspaceKey !== 'string' ||
      !data.workspaceKey ||
      !resources.includes(data.resource)
    ) {
      throw new Error('Invalid workspace read.')
    }
    return data
  })
  .handler(async ({ data }) => {
    const { getRequest } = await import('@tanstack/react-start/server')
    const { forwardHub } = await import('@/server/hub-client')
    const incoming = getRequest()
    const headers = new Headers(incoming.headers)
    headers.set('X-Mux-Workspace', data.workspaceKey)
    return readWorkspaceResponse(
      await forwardHub(
        new Request(incoming.url, {
          headers,
          signal: incoming.signal,
        }),
        '/api/workspace/' + data.resource,
      ),
    )
  })
