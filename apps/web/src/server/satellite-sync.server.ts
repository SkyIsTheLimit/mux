import type { GatewaySnapshot } from '@mux/protocol'
import type { GatewayClient } from './gateway.server.ts'
import type { Database } from './db/local.server.ts'
import {
  linkedMachineFolders,
  listWorkspaces,
  readSelectedProject,
  registerProject,
  rememberProject,
} from './db/workspace.server.ts'
import {
  artifactDirectory,
  createArtifactStore,
  importCodingArtifacts,
} from './db/artifacts.server.ts'

export async function syncMachine(
  db: Database,
  machineId: string,
  loadArtifact: GatewayClient['artifact'],
  snapshot: GatewaySnapshot,
) {
  const workspaces = await listWorkspaces(db)
  const defaultWorkspace = workspaces.at(0)
  if (
    snapshot.autoProject &&
    defaultWorkspace &&
    !(await readSelectedProject(db, defaultWorkspace.id))
  ) {
    const project = await registerProject(
      db,
      defaultWorkspace.id,
      machineId,
      snapshot,
    )
    await rememberProject(db, defaultWorkspace.id, project, true)
  }
  if (loadArtifact && snapshot.runs.some((run) => run.artifactIds?.length)) {
    for (const { id } of workspaces)
      await importCodingArtifacts(
        db,
        id,
        createArtifactStore(db, id, artifactDirectory()),
        machineId,
        snapshot,
        loadArtifact,
      )
  }
}

export async function refreshLinkedFolders(
  db: Database,
  machineId: string,
  gateway: Pick<GatewayClient, 'project'>,
  snapshot: GatewaySnapshot,
) {
  for (const {
    localPath,
    projectId,
    workspaceId,
  } of await linkedMachineFolders(db, machineId)) {
    const current =
      snapshot.rootPath === localPath
        ? snapshot
        : await gateway.project(localPath).catch(() => undefined)
    if (current)
      await registerProject(db, workspaceId, machineId, current, projectId)
  }
}
