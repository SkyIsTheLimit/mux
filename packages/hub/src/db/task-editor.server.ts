import { and, eq, inArray, isNull, or, sql } from 'drizzle-orm'
import type { NewTask, TaskEdit } from '@mux/protocol'
import { centralDispatch } from '../central-dispatch.server.ts'
import {
  projectTargets,
  readProject,
  selectProject,
} from './workspace.server.ts'
import { GatewayRejected } from '../gateway.server.ts'
import type { Database } from './local.server.ts'
import {
  codingRuns,
  projectTasks,
  projects,
  codingRunEvents,
  tasks,
} from './schema/schema.ts'

async function resolveProject(
  db: Database,
  workspaceId: string,
  input: Pick<NewTask, 'projectId' | 'worktreeId'>,
) {
  const project = input.worktreeId
    ? await readProject(
        db,
        workspaceId,
        input.worktreeId,
        input.projectId ?? undefined,
      )
    : input.projectId
      ? await selectProject(db, workspaceId, input.projectId)
      : undefined
  if (
    (input.worktreeId || input.projectId) &&
    (!project || project.id !== input.projectId)
  ) {
    throw new GatewayRejected('Choose a worktree registered to this project.')
  }
  return project
}

export async function createTask(
  db: Database,
  workspaceId: string,
  input: NewTask,
) {
  const project = await resolveProject(db, workspaceId, input)
  const taskId = crypto.randomUUID()
  const save = db.insert(tasks).values({
    id: taskId,
    workspaceId,
    title: input.title,
    description: input.description,
    status: 'todo',
    updatedAt: Date.now(),
  })
  if (project) {
    await db.batch([
      save,
      db.insert(projectTasks).values({
        id: crypto.randomUUID(),
        workspaceId,
        projectId: project.id,
        taskId,
      }),
    ])
  } else {
    await save
  }
  await centralDispatch.emit('tasks.all.create', { taskId, workspaceId })
  return taskId
}

const ownedTask = (workspaceId: string) => eq(tasks.workspaceId, workspaceId)

export async function readTaskStatus(
  db: Database,
  workspaceId: string,
  id: string,
) {
  return (
    await db
      .select({ status: tasks.status })
      .from(tasks)
      .where(and(eq(tasks.id, id), ownedTask(workspaceId)))
      .limit(1)
  ).at(0)?.status
}

export async function editTask(
  db: Database,
  workspaceId: string,
  id: string,
  input: TaskEdit,
) {
  const owned = and(eq(tasks.id, id), ownedTask(workspaceId))
  const previous = await readTaskStatus(db, workspaceId, id)
  if (!previous) return false
  const save = db
    .update(tasks)
    .set({
      title: input.title,
      description: input.description,
      ...(input.status ? { status: input.status } : {}),
      updatedAt: Date.now(),
    })
    .where(owned)
    .returning({ id: tasks.id })
  const priorPrompts = db
    .select({
      codingRunId: codingRuns.id,
      sequence: sql<number>`-2`.as('sequence'),
      kind: sql<string>`'prompt'`.as('kind'),
      payload: sql<string>`json_quote(${tasks.description})`.as('payload'),
      occurredAt: codingRuns.startedAt,
    })
    .from(codingRuns)
    .innerJoin(tasks, eq(tasks.id, codingRuns.taskId))
    .where(owned)

  const assignment = and(
    eq(projectTasks.taskId, id),
    eq(projectTasks.workspaceId, workspaceId),
  )
  const reassign =
    input.projectId !== undefined || input.worktreeId !== undefined
  const changes = []
  if (reassign) {
    const existing = await db
      .select()
      .from(projectTasks)
      .where(assignment)
      .get()
    const project = await resolveProject(db, workspaceId, input)
    const changed = existing?.projectId !== project?.id
    if (changed) {
      if (
        await db
          .select({ id: codingRuns.id })
          .from(codingRuns)
          .where(eq(codingRuns.taskId, id))
          .get()
      )
        throw new GatewayRejected(
          'A task with run history cannot change its project.',
        )
      if (existing) changes.push(db.delete(projectTasks).where(assignment))
      if (project)
        changes.push(
          db.insert(projectTasks).values({
            id: crypto.randomUUID(),
            workspaceId,
            projectId: project.id,
            taskId: id,
          }),
        )
    }
  }
  const [, updated] = await db.batch([
    db.insert(codingRunEvents).select(priorPrompts).onConflictDoNothing(),
    save,
    ...changes,
  ])
  if (updated.length)
    await centralDispatch.emit('tasks.all.update', { taskId: id, workspaceId })
  return Boolean(updated.length)
}

export async function removeTask(
  db: Database,
  workspaceId: string,
  id: string,
) {
  const status = await readTaskStatus(db, workspaceId, id)
  if (!status) return 'missing'
  if (
    await db
      .select({ id: codingRuns.id })
      .from(codingRuns)
      .where(
        and(
          eq(codingRuns.taskId, id),
          inArray(codingRuns.status, ['running', 'queued']),
        ),
      )
      .get()
  )
    return 'running'
  const priorRuns = await db
    .select({ runId: codingRuns.id, machineId: codingRuns.targetMachineId })
    .from(codingRuns)
    .innerJoin(
      projectTasks,
      and(
        eq(projectTasks.projectId, codingRuns.projectId),
        eq(projectTasks.taskId, codingRuns.taskId),
      ),
    )
    .where(eq(codingRuns.taskId, id))
  await db.batch([
    db
      .delete(codingRunEvents)
      .where(
        sql`${codingRunEvents.codingRunId} IN (SELECT id FROM coding_runs WHERE task_id = ${id})`,
      ),
    db.delete(codingRuns).where(eq(codingRuns.taskId, id)),
    db.delete(projectTasks).where(eq(projectTasks.taskId, id)),
    db.delete(tasks).where(eq(tasks.id, id)),
  ])
  for (const event of priorRuns)
    await centralDispatch.emit('codingRuns.all.delete', event)
  await centralDispatch.emit('tasks.all.delete', { taskId: id, workspaceId })
  return 'deleted'
}

export async function readProjectTasks(
  db: Database,
  workspaceId: string,
  projectId?: string,
  filters?: { taskId?: string; status?: typeof tasks.$inferSelect.status },
) {
  const rows = await db
    .select({
      id: tasks.id,
      content: tasks.description,
      status: tasks.status,
      title: tasks.title,
      updatedAt: tasks.updatedAt,
      projectId: projectTasks.projectId,
      worktreeId: sql<
        string | null
      >`(SELECT coalesce(worktree_id, local_folder_id) FROM coding_runs WHERE task_id = ${tasks.id} ORDER BY started_at DESC, rowid DESC LIMIT 1)`,
      hasRunHistory: sql<number>`EXISTS (SELECT 1 FROM coding_runs WHERE task_id = ${tasks.id})`,
      runStatus: sql<
        'queued' | 'running' | null
      >`(SELECT status FROM coding_runs WHERE task_id = ${tasks.id} AND status IN ('queued','running') ORDER BY started_at DESC LIMIT 1)`,
      projectName: sql<string>`coalesce(${projects.name}, '')`,
    })
    .from(tasks)
    .leftJoin(projectTasks, eq(tasks.id, projectTasks.taskId))
    .leftJoin(projects, eq(projects.id, projectTasks.projectId))
    .where(
      and(
        filters?.taskId ? eq(tasks.id, filters.taskId) : undefined,
        filters?.status ? eq(tasks.status, filters.status) : undefined,
        or(
          and(isNull(projectTasks.taskId), eq(tasks.workspaceId, workspaceId)),
          and(
            eq(projects.workspaceId, workspaceId),
            eq(tasks.workspaceId, workspaceId),
            projectId ? eq(projectTasks.projectId, projectId) : undefined,
          ),
        ),
      ),
    )
    .orderBy(sql`tasks.rowid DESC`)
    .limit(100)
  const targets = await projectTargets(db, workspaceId, projectId)
  return rows.map(
    ({
      projectId: savedProjectId,
      worktreeId,
      runStatus,
      hasRunHistory,
      ...task
    }) => ({
      ...task,
      ...(runStatus ? { runStatus } : {}),
      hasRunHistory: Boolean(hasRunHistory),
      projectId: savedProjectId ?? undefined,
      worktreeId: worktreeId ?? undefined,
      machineIds: [
        ...new Set(
          targets
            .filter(({ project }) => project.id === savedProjectId)
            .map(({ machine }) => machine.id),
        ),
      ],
    }),
  )
}
