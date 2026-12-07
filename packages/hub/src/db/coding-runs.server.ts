import { createCodingRunStore } from '@mux/core/coding-agents/server'
import { and, asc, desc, eq, sql } from 'drizzle-orm'
import type { Run, RunContinuation } from '@mux/protocol'
import { centralDispatch } from '../central-dispatch.server.ts'
import type { Database } from './local.server.ts'
import { projectTargets, readSelectedProject } from './workspace.server.ts'
import type { ProjectTarget } from './workspace.server.ts'
import {
  codingRuns,
  projectTasks,
  projects,
  codingRunEvents,
  tasks,
} from './schema/schema.ts'

function runStore(db: Database) {
  return createCodingRunStore(db, { codingRuns, codingRunEvents })
}

export async function readRunAssignment(
  db: Database,
  workspaceId: string,
  taskId: string,
  targetId?: string,
  isOnline?: (machineId: string) => boolean,
) {
  const entry = await db
    .select({ task: tasks, projectId: projectTasks.projectId })
    .from(projectTasks)
    .innerJoin(tasks, eq(tasks.id, projectTasks.taskId))
    .where(
      and(
        eq(projectTasks.workspaceId, workspaceId),
        eq(projectTasks.taskId, taskId),
        sql`NOT EXISTS (SELECT 1 FROM coding_runs WHERE task_id = ${taskId} AND status IN ('queued', 'running'))`,
      ),
    )
    .get()
  if (!entry) return
  const targets = (
    await projectTargets(db, workspaceId, entry.projectId)
  ).flatMap(({ paths }) => paths)
  const available = targets.filter(
    (target) => !isOnline || isOnline(target.machineId),
  )
  const selected =
    targetId ?? (await readSelectedProject(db, workspaceId))?.primary.id
  const target =
    available.find(
      ({ id, localFolderId }) => id === selected || localFolderId === selected,
    ) ?? (targetId ? undefined : available[0])
  return target ? { task: entry.task, target } : undefined
}

export async function queueRun(
  db: Database,
  {
    id,
    target,
    taskId,
    prompt,
  }: {
    id: string
    target: ProjectTarget
    taskId: string
    prompt: string
  },
) {
  const now = Date.now()
  const [, , started] = await db.batch([
    ...runStore(db).queueStatements({ id, target, taskId, prompt }, now),
    db
      .update(tasks)
      .set({ status: 'in_progress', updatedAt: now })
      .where(and(eq(tasks.id, taskId), eq(tasks.status, 'todo')))
      .returning({ id: tasks.id }),
  ])
  return started.length > 0
}

export function queueContinuation(
  db: Database,
  entry: typeof codingRuns.$inferSelect,
  continuation: RunContinuation,
) {
  return runStore(db).queueContinuation(entry, continuation)
}

function assignedRuns(db: Database) {
  return db
    .select({
      entry: codingRuns,
      target: {
        machineId: codingRuns.targetMachineId,
        localPath: codingRuns.targetLocalPath,
      },
      workspaceId: projects.workspaceId,
    })
    .from(codingRuns)
    .innerJoin(
      projectTasks,
      and(
        eq(codingRuns.projectId, projectTasks.projectId),
        eq(codingRuns.taskId, projectTasks.taskId),
      ),
    )
    .innerJoin(projects, eq(projects.id, codingRuns.projectId))
}

export function pendingRuns(db: Database, machineId: string) {
  return assignedRuns(db)
    .where(
      and(
        eq(codingRuns.targetMachineId, machineId),
        eq(codingRuns.status, 'queued'),
        eq(codingRuns.deliveryStatus, 'pending'),
      ),
    )
    .orderBy(asc(codingRuns.startedAt), sql`coding_runs.rowid`)
}

export async function assignedRun(
  db: Database,
  id: string,
  scope: { machineId?: string; workspaceId?: string },
) {
  return assignedRuns(db)
    .where(
      and(
        eq(codingRuns.id, id),
        scope.machineId
          ? eq(codingRuns.targetMachineId, scope.machineId)
          : undefined,
        scope.workspaceId
          ? eq(projects.workspaceId, scope.workspaceId)
          : undefined,
      ),
    )
    .get()
}

export function markDeliveryAttempt(db: Database, id: string) {
  return runStore(db).markDeliveryAttempt(id)
}

export async function acceptDelivery(
  db: Database,
  id: string,
  machineId: string,
) {
  if (await runStore(db).acceptDelivery(id))
    await centralDispatch.emit('codingRuns.all.update', {
      runId: id,
      machineId,
    })
}

export async function transitionQueuedRun(
  db: Database,
  id: string,
  machineId: string,
  status: 'stopped' | 'failed',
  reason?: string,
) {
  if (!(await runStore(db).transitionQueuedRun(id, status, reason)))
    return false
  await centralDispatch.emit('codingRuns.all.update', { runId: id, machineId })
  return true
}

export function syncRun(
  db: Database,
  entry: typeof codingRuns.$inferSelect,
  remote: Run,
) {
  return runStore(db).syncRun(entry, remote)
}

export async function readRuns(
  db: Database,
  workspaceId: string,
  projectId?: string,
  runId?: string,
  filters?: { taskId: string; status?: Run['status'] },
): Promise<Run[]> {
  const rows = await db
    .select({
      id: codingRuns.id,
      taskId: codingRuns.taskId,
      status: codingRuns.status,
      prompt: tasks.description,
      deliveryStatus: codingRuns.deliveryStatus,
      continuationId: sql<
        string | null
      >`json_extract(${codingRuns.continuation}, '$.id')`,
      model: sql<
        string | null
      >`json_extract(${codingRuns.continuation}, '$.model')`,
    })
    .from(codingRuns)
    .innerJoin(tasks, eq(tasks.id, codingRuns.taskId))
    .innerJoin(projects, eq(projects.id, codingRuns.projectId))
    .where(
      and(
        eq(projects.workspaceId, workspaceId),
        eq(tasks.workspaceId, workspaceId),
        projectId ? eq(codingRuns.projectId, projectId) : undefined,
        runId ? eq(codingRuns.id, runId) : undefined,
        filters ? eq(codingRuns.taskId, filters.taskId) : undefined,
        filters?.status ? eq(codingRuns.status, filters.status) : undefined,
      ),
    )
    .orderBy(
      desc(
        sql`coalesce(json_extract(${codingRuns.continuation}, '$.requestedAt'), ${codingRuns.startedAt})`,
      ),
    )
    .limit(30)
  return runStore(db).readRunDetails(rows)
}
