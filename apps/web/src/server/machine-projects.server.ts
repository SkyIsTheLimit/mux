import type { Control, GitCommand, RunSessionFormat } from '@mux/protocol'
import { GatewayRejected } from './gateway.server.ts'
import type { Database } from './db/local.server.ts'
import {
  listProjects,
  readSelectedProject,
  readProject,
  registerProject,
  rememberProject,
  selectProject,
} from './db/workspace.server.ts'
import {
  assignedRun,
  readRuns,
  queueContinuation,
  transitionQueuedRun,
} from './db/coding-runs.server.ts'
import { machines } from './db/schema/schema.ts'
import { centralDispatch } from './central-dispatch.server.ts'
import { satelliteClient } from './satellites.server.ts'

export function createMachineProjects(db: Database, workspaceId: string) {
  const selected = () => readSelectedProject(db, workspaceId)
  async function connected(machineId?: string) {
    const entries = await db.select({ id: machines.id }).from(machines)
    const preferred = machineId ?? (await selected())?.machine.id
    const id =
      preferred && satelliteClient(preferred)
        ? preferred
        : machineId
          ? undefined
          : entries.find((entry) => satelliteClient(entry.id))?.id
    const client = id && satelliteClient(id)
    if (!id || !client)
      throw new GatewayRejected('Connect a Satellite to browse or add folders.')
    return { id, client }
  }

  return {
    selected,
    async snapshot() {
      const project = await selected()
      const entries = (
        await db.select({ id: machines.id, name: machines.name }).from(machines)
      ).map((entry) => ({
        ...entry,
        online: Boolean(satelliteClient(entry.id)),
      }))
      const machine = entries.find(({ id }) => id === project?.machine.id)
      return {
        name: machine?.name ?? 'Satellite',
        projectId: project?.id,
        projects: await listProjects(db, workspaceId, (id) =>
          Boolean(satelliteClient(id)),
        ),
        machines: entries,
        project: project?.name ?? '',
        online: machine?.online ?? entries.some((entry) => entry.online),
        runs: await readRuns(db, workspaceId, project?.id),
      }
    },
    async folders(path?: string, machineId?: string) {
      return (await connected(machineId)).client.folders(path)
    },
    async addProject(path: string, machineId?: string, projectId?: string) {
      const { client, id } = await connected(machineId)
      const added = await registerProject(
        db,
        workspaceId,
        id,
        await client.project(path),
        projectId,
      )
      await rememberProject(db, workspaceId, added)
    },
    async chooseProject(id: string) {
      const project = await selectProject(db, workspaceId, id)
      if (!project) throw new GatewayRejected('This project no longer exists.')
      const client = satelliteClient(project.machine.id)
      const updated = await client
        ?.project(project.primary.localPath)
        .catch(() => undefined)
      const current = updated
        ? await registerProject(
            db,
            workspaceId,
            project.machine.id,
            updated,
            project.id,
          )
        : project
      await rememberProject(db, workspaceId, current)
    },
    async codingModels(id: string) {
      const run = await assignedRun(db, id, { workspaceId })
      if (!run) throw new GatewayRejected('This run is not available.', 404)
      const gateway = satelliteClient(run.target.machineId)
      if (!gateway) throw new GatewayRejected('The Satellite is offline.')
      return gateway.codingModels(id, run.target.localPath)
    },
    async nativeSession(id: string, offset: number, format: RunSessionFormat) {
      const run = await assignedRun(db, id, { workspaceId })
      if (!run || (run.entry.status === 'queued' && !run.entry.continuation))
        return
      const gateway = satelliteClient(run.target.machineId)
      if (!gateway) throw new GatewayRejected('The Satellite is offline.', 503)
      try {
        return await gateway.session(id, run.target.localPath, offset, format)
      } catch (error) {
        if (error instanceof GatewayRejected && error.status === 404) return
        throw error
      }
    },
    async git(worktreeId: string, command: GitCommand) {
      const project = await readProject(db, workspaceId, worktreeId)
      if (!project)
        throw new GatewayRejected('Choose a worktree in this workspace.', 404)
      const gateway = satelliteClient(project.machine.id)
      if (!gateway) throw new GatewayRejected('The Satellite is offline.')
      await gateway.project(project.primary.localPath)
      const result = await gateway.git(project.primary.localPath, command)
      if (command.action.endsWith('Worktree'))
        await registerProject(
          db,
          workspaceId,
          project.machine.id,
          await gateway.project(project.primary.localPath),
          project.id,
        )
      return result
    },
    async control(id: string, command: Control) {
      const target = await assignedRun(db, id, { workspaceId })
      if (!target) throw new GatewayRejected('This run is not available.', 404)
      const currentId = target.entry.continuation?.id ?? null
      if (
        command.continuationId !== undefined &&
        command.continuationId !== currentId
      )
        throw new GatewayRejected(
          'This run has since been continued. Refresh and try again.',
        )
      const machineId = target.target.machineId
      if (command.action === 'continue') {
        if (
          !(await queueContinuation(db, target.entry, {
            id: crypto.randomUUID(),
            previousId: currentId,
            requestedAt: Date.now(),
            message: command.message,
            attachments: command.attachments,
            ...(command.model && { model: command.model }),
          }))
        )
          throw new GatewayRejected(
            'Only completed runs can be continued when the task has no active run.',
          )
        void centralDispatch.emit('codingRuns.all.update', {
          runId: id,
          machineId,
        })
        return
      }
      if (!['queued', 'running'].includes(target.entry.status))
        throw new GatewayRejected('This run is no longer active.')
      if (target.entry.status === 'queued') {
        if (command.action !== 'stop')
          throw new GatewayRejected('This run has not started.')
        if (await transitionQueuedRun(db, id, machineId, 'stopped')) return
      }
      const gateway = satelliteClient(machineId)
      if (!gateway)
        throw new GatewayRejected(
          'The Satellite is offline. Reconnect to control this run.',
        )
      await gateway.control(id, { ...command, continuationId: currentId })
    },
  }
}
