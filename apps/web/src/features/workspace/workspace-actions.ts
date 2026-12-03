import { createServerFn } from '@tanstack/react-start'
import { workspaceAction } from '@mux/protocol'

export const selectWorkspace = createServerFn({ method: 'POST' })
  .validator(workspaceAction)
  .handler(async ({ data }) => {
    const { getWorkspaceAccess } =
      await import('@/server/workspace-auth.server')
    const { getHubDatabase } = await import('@/server/db/local.server')
    const { workspaceRows } = await import('@/server/db/workspace.server')
    const { readHubSettings } = await import('@/server/hub-config.server')
    const { setCookie } = await import('@tanstack/react-start/server')
    const access = await getWorkspaceAccess()
    if (access.status !== 200) throw new Error('Sign in to manage workspaces.')
    let id: string
    if (data.action === 'switch') {
      if (!access.workspaces.some((workspace) => workspace.id === data.id))
        throw new Error('This workspace does not exist.')
      id = data.id
    } else {
      const db = await getHubDatabase()
      const workspace = workspaceRows(
        db,
        access.account.humanId,
        data.name,
        data.description,
      )
      await db.batch(workspace.statements)
      const { centralDispatch } =
        await import('@/server/central-dispatch.server')
      await centralDispatch.emit('chats.all.create', {
        chatId: workspace.chatId,
        workspaceId: workspace.workspaceId,
      })
      id = workspace.workspaceId
    }
    const settings = await readHubSettings()
    setCookie('mux_workspace', id, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: settings?.origin.startsWith('https://'),
      maxAge: 60 * 60 * 24 * 365,
    })
  })
