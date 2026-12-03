import type { Run } from '@mux/protocol'
import { centralDispatch } from './central-dispatch.server.ts'
import { GatewayRejected } from './gateway.server.ts'
import type { GatewayClient } from './gateway.server.ts'
import type { Database } from './db/local.server.ts'
import {
  acceptDelivery,
  markDeliveryAttempt,
  pendingRuns,
  queueRun,
  readRunAssignment,
  readRuns,
  transitionQueuedRun,
} from './db/coding-runs.server.ts'

export async function queueBuild(
  db: Database,
  workspaceId: string,
  taskId: string,
  isOnline?: (machineId: string) => boolean,
  targetId?: string,
): Promise<Run | undefined> {
  const assignment = await readRunAssignment(
    db,
    workspaceId,
    taskId,
    targetId,
    isOnline,
  )
  if (!assignment) return
  const id = crypto.randomUUID()
  const prompt = assignment.task.description
  const startedTask = await queueRun(db, {
    id,
    target: assignment.target,
    taskId,
    prompt,
  })
  if (startedTask)
    void centralDispatch.emit('tasks.all.update', { taskId, workspaceId })
  void centralDispatch.emit('codingRuns.all.create', {
    runId: id,
    machineId: assignment.target.machineId,
  })
  return {
    id,
    taskId,
    prompt,
    status: 'queued',
    deliveryStatus: 'pending',
    result: '',
    events: [],
  }
}

export async function deliverPendingRuns(
  db: Database,
  machineId: string,
  gateway: Pick<GatewayClient, 'snapshot' | 'project' | 'start'>,
) {
  const pending = await pendingRuns(db, machineId)
  if (!pending.length) return
  const registered = new Set((await gateway.snapshot()).worktreePaths)
  for (const { entry, target, workspaceId } of pending) {
    try {
      if (!registered.has(target.localPath)) {
        const project = await gateway.project(target.localPath)
        if (!project.worktreePaths.includes(target.localPath))
          throw new GatewayRejected(
            'The assigned worktree no longer matches the Satellite folder.',
          )
        for (const path of project.worktreePaths) registered.add(path)
      }
      const run = (await readRuns(db, workspaceId, undefined, entry.id)).at(0)
      if (!run || !(await markDeliveryAttempt(db, entry.id))) continue
      await gateway.start({
        id: entry.id,
        taskId: entry.taskId,
        prompt: entry.continuation ? 'Continue coding run' : run.prompt,
        localPath: target.localPath,
        ...(entry.continuation && { continuation: entry.continuation }),
      })
      await acceptDelivery(db, entry.id, machineId)
    } catch (error) {
      if (!(error instanceof GatewayRejected)) throw error
      await transitionQueuedRun(
        db,
        entry.id,
        machineId,
        'failed',
        error.message,
      )
    }
  }
}
