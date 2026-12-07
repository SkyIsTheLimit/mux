import { workspaceApi, workspaceFailure } from './workspace-api/index.ts'
import { GatewayRejected } from './gateway.server.ts'
import { getHubDatabase } from './db/local.server.ts'
import { readHubSettings } from './hub-config.server.ts'
import { readWorkspace } from './db/workspace.server.ts'
import type { WorkspaceAccount } from './workspace-auth.server.ts'
import type { createWorkspaceService } from './orchestrator.server.ts'

const workspaces = new Map<string, ReturnType<typeof createWorkspaceService>>()

async function getWorkspace(account: WorkspaceAccount, chatId?: string) {
  const db = await getHubDatabase()
  const identity = await readWorkspace(
    db,
    account.workspaceId,
    account.humanId,
    chatId,
  )
  if (!identity) throw new GatewayRejected('This chat is unavailable.', 404)
  if (chatId && chatId !== identity.workspaceChatId) await getWorkspace(account)

  const key = `${identity.workspaceId}/${identity.chatId}/${identity.humanId}`
  let service = workspaces.get(key)
  if (!service) {
    service = import('./orchestrator.server.ts')
      .then(({ createWorkspaceService }) =>
        createWorkspaceService(db, identity),
      )
      .catch((error) => {
        workspaces.delete(key)
        throw error
      })
    workspaces.set(key, service)
  }
  return service
}

export async function activateWorkspace(workspaceId: string) {
  const settings = await readHubSettings()
  if (settings?.ownerActorId)
    await getWorkspace({ workspaceId, humanId: settings.ownerActorId })
}

export async function loadInitialMachine(
  account: WorkspaceAccount,
  chatId?: string,
) {
  const service = await getWorkspace(account, chatId).catch(
    (error: unknown) => {
      if (
        !chatId ||
        !(error instanceof GatewayRejected) ||
        error.status !== 404
      )
        throw error
      return getWorkspace(account)
    },
  )
  return service.snapshot()
}

export async function relayToMachine(
  request: Request,
  account: WorkspaceAccount,
) {
  try {
    return await workspaceApi.fetch(request, {
      service: await getWorkspace(
        account,
        request.headers.get('X-Mux-Chat') ?? undefined,
      ),
    })
  } catch (cause) {
    return workspaceFailure(cause)
  }
}
