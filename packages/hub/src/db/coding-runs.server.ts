import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm'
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
    db.insert(codingRuns).values({
      id,
      projectId: target.projectId,
      localFolderId: target.localFolderId,
      worktreeId: target.worktreeId,
      targetMachineId: target.machineId,
      targetLocalPath: target.localPath,
      taskId,
      status: 'queued',
      startedAt: now,
    }),
    db.insert(codingRunEvents).values({
      codingRunId: id,
      sequence: -2,
      kind: 'prompt',
      payload: prompt,
      occurredAt: now,
    }),
    db
      .update(tasks)
      .set({ status: 'in_progress', updatedAt: now })
      .where(and(eq(tasks.id, taskId), eq(tasks.status, 'todo')))
      .returning({ id: tasks.id }),
  ])
  return started.length > 0
}

export async function queueContinuation(
  db: Database,
  entry: typeof codingRuns.$inferSelect,
  continuation: RunContinuation,
) {
  const [changed] = await db.batch([
    db
      .update(codingRuns)
      .set({
        status: 'queued',
        deliveryStatus: 'pending',
        dispatchedAt: null,
        finishedAt: null,
        continuation,
      })
      .where(
        and(
          eq(codingRuns.id, entry.id),
          eq(codingRuns.status, 'completed'),
          sql`json_extract(${codingRuns.continuation}, '$.id') IS ${continuation.previousId}`,
          sql`NOT EXISTS (SELECT 1 FROM coding_runs WHERE task_id = ${entry.taskId} AND status IN ('queued', 'running'))`,
        ),
      )
      .returning({ id: codingRuns.id }),
    db
      .delete(codingRunEvents)
      .where(
        and(
          eq(codingRunEvents.codingRunId, entry.id),
          eq(codingRunEvents.sequence, -1),
          sql`EXISTS (SELECT 1 FROM coding_runs WHERE id = ${entry.id} AND json_extract(continuation, '$.id') = ${continuation.id})`,
        ),
      ),
  ])
  return Boolean(changed.length)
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

export async function markDeliveryAttempt(db: Database, id: string) {
  const matches = await db
    .update(codingRuns)
    .set({ dispatchedAt: Date.now() })
    .where(
      and(
        eq(codingRuns.id, id),
        eq(codingRuns.status, 'queued'),
        eq(codingRuns.deliveryStatus, 'pending'),
      ),
    )
    .returning({ id: codingRuns.id })
  return Boolean(matches.length)
}

export async function acceptDelivery(
  db: Database,
  id: string,
  machineId: string,
) {
  const matches = await db
    .update(codingRuns)
    .set({ deliveryStatus: 'accepted' })
    .where(and(eq(codingRuns.id, id), eq(codingRuns.deliveryStatus, 'pending')))
    .returning({ id: codingRuns.id })
  if (matches.length)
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
  const changed = await db
    .update(codingRuns)
    .set({ status, finishedAt: Date.now() })
    .where(
      and(
        eq(codingRuns.id, id),
        eq(codingRuns.status, 'queued'),
        eq(codingRuns.deliveryStatus, 'pending'),
        status === 'stopped'
          ? sql`${codingRuns.dispatchedAt} IS NULL`
          : undefined,
      ),
    )
    .returning({ id: codingRuns.id })
  if (!changed.length) return false
  if (reason) await saveResult(db, id, reason)
  await centralDispatch.emit('codingRuns.all.update', { runId: id, machineId })
  return true
}

async function saveResult(db: Database, id: string, result: string) {
  await db
    .insert(codingRunEvents)
    .values({
      codingRunId: id,
      sequence: -1,
      kind: 'result',
      payload: result,
      occurredAt: Date.now(),
    })
    .onConflictDoNothing()
}

export async function syncRun(
  db: Database,
  entry: typeof codingRuns.$inferSelect,
  remote: Run,
) {
  if (remote.status === 'queued') return false
  const generationMatches = and(
    eq(codingRuns.id, entry.id),
    sql`json_extract(${codingRuns.continuation}, '$.id') IS ${remote.continuationId ?? null}`,
  )
  const allEvents = remote.events.map((payload, sequence) => ({
    codingRunId: entry.id,
    sequence,
    kind: 'activity',
    payload,
    occurredAt: Date.now(),
  }))
  if (remote.result) {
    allEvents.push({
      codingRunId: entry.id,
      sequence: -1,
      kind: 'result',
      payload: remote.result,
      occurredAt: Date.now(),
    })
  }
  const saveEvents = db
    .insert(codingRunEvents)
    .select(sql`
      SELECT json_extract(value, '$.codingRunId'),
        json_extract(value, '$.sequence'),
        json_extract(value, '$.kind'),
        json_quote(json_extract(value, '$.payload')),
        json_extract(value, '$.occurredAt')
      FROM json_each(${JSON.stringify(allEvents)})
      WHERE EXISTS (
        SELECT 1 FROM ${codingRuns}
        WHERE ${generationMatches} AND ${inArray(codingRuns.status, ['queued', 'running'])}
      )
    `)
    .onConflictDoUpdate({
      target: [codingRunEvents.codingRunId, codingRunEvents.sequence],
      set: { payload: remote.result },
      setWhere: and(
        eq(codingRunEvents.sequence, -1),
        eq(codingRunEvents.kind, 'result'),
      ),
    })
  const updateStatus = db
    .update(codingRuns)
    .set({
      status: remote.status,
      deliveryStatus: 'accepted',
      ...(remote.status !== 'running' && { finishedAt: Date.now() }),
    })
    .where(
      and(
        generationMatches,
        inArray(
          codingRuns.status,
          remote.status === 'running' ? ['queued'] : ['queued', 'running'],
        ),
      ),
    )
    .returning({ id: codingRuns.id })
  // Keep event ingestion and the status transition together so a prior report
  // cannot write into the run after another report completes it and it resumes.
  const [, changed] = await db.batch([saveEvents, updateStatus])
  return changed.length > 0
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
  if (!rows.length) return []
  const events = await db
    .select()
    .from(codingRunEvents)
    .where(
      inArray(
        codingRunEvents.codingRunId,
        rows.map((row) => row.id),
      ),
    )
    .orderBy(asc(codingRunEvents.sequence))
  return rows.map((row) => {
    const related = events.filter((event) => event.codingRunId === row.id)
    return {
      ...row,
      continuationId: row.continuationId ?? undefined,
      model: row.model ?? undefined,
      prompt:
        related.find((event) => event.kind === 'prompt')?.payload ?? row.prompt,
      result: related.find((event) => event.kind === 'result')?.payload ?? '',
      events: related
        .filter((event) => event.kind === 'activity')
        .map((event) => event.payload),
    }
  })
}
