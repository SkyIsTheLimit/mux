import { workspaceApi, workspaceFailure } from './workspace-api/index.ts'
import { GatewayRejected } from './gateway.server.ts'
import { getHubDatabase } from './db/local.server.ts'
import { readHubSettings } from './hub-config.server.ts'
import { readWorkspace } from './db/workspace.server.ts'
import type { WorkspaceAccount } from './workspace-auth.server.ts'
import type { createWorkspaceService } from './orchestrator.server.ts'

const workspaces = new Map<string, ReturnType<typeof createWorkspaceService>>()

async function getWorkspace(account: WorkspaceAccount) {
  const key = account.workspaceId
  let service = workspaces.get(key)
  if (!service) {
    service = (async () => {
      const db = await getHubDatabase()
      const identity = await readWorkspace(db, key, account.humanId)
      if (!identity)
        throw new GatewayRejected('This workspace is unavailable.', 404)
      const { createWorkspaceService } =
        await import('./orchestrator.server.ts')
      return createWorkspaceService(db, identity)
    })().catch((error) => {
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

export async function loadInitialMachine(account: WorkspaceAccount) {
  return (await getWorkspace(account)).snapshot()
}

export async function relayToMachine(
  request: Request,
  account: WorkspaceAccount,
) {
  try {
    return await workspaceApi.fetch(request, {
      service: await getWorkspace(account),
    })
  } catch (cause) {
    return workspaceFailure(cause)
  }
}
