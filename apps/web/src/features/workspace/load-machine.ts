import { createServerFn } from '@tanstack/react-start'
import { workspaceChatSelection } from '@mux/protocol'

export const loadWorkspace = createServerFn({ method: 'GET' })
  .validator(workspaceChatSelection)
  .handler(async ({ data }) => {
    const { setResponseHeader } = await import('@tanstack/react-start/server')
    const { getWorkspaceAccess } =
      await import('@/server/workspace-auth.server')
    setResponseHeader('Cache-Control', 'no-store')
    const access = await getWorkspaceAccess()
    if (access.status !== 200) return access
    const { loadInitialMachine } = await import('@/server/machine.server')
    return {
      status: 200 as const,
      workspaceKey: access.account.workspaceId,
      workspaces: access.workspaces,
      snapshot: await loadInitialMachine(access.account, data.chat),
    }
  })
