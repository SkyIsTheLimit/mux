import { and, desc, eq, sql } from 'drizzle-orm'
import type { BotToolActions } from '@mux/bot-runtime'
import type { Control, Run } from '@mux/protocol'
import { searchWeb } from './web-search.server.ts'
import { fuzzyChatSearch } from './chat-search.server.ts'
import { readRuns } from './db/coding-runs.server.ts'
import type { ArtifactStore } from './db/artifacts.server.ts'
import type { Database } from './db/local.server.ts'
import { messages, tasks, workspaces } from './db/schema/schema.ts'
import {
  createTask,
  editTask,
  readProjectTasks,
  removeTask,
} from './db/task-editor.server.ts'
import { listProjects, selectProject } from './db/workspace.server.ts'
import type {
  RegisteredProject,
  WorkspaceIdentity,
} from './db/workspace.server.ts'

export function botTools({
  db,
  identity,
  store,
  turn,
  submitRun,
  control,
  send,
  guard,
}: {
  db: Database
  identity: WorkspaceIdentity
  store?: ArtifactStore
  turn: { id: string; project?: RegisteredProject }
  submitRun: (taskId: string, targetId?: string) => Promise<Run | undefined>
  control: (runId: string, command: Control) => Promise<void>
  send: (message: string) => Promise<string>
  guard: <T>(operation: () => Promise<T>) => Promise<T>
}): BotToolActions {
  const { workspaceId, chatId } = identity
  const ownsTask = (id: string) =>
    and(eq(tasks.workspaceId, workspaceId), eq(tasks.id, id))
  const encoder = new TextEncoder()

  return {
    ...(process.env.MUX_SEARXNG_URL && {
      searchWeb: ({ query }: { query: string }) =>
        guard(async () => {
          const result = await searchWeb(query)
          return 'error' in result ? { error: result.error } : result
        }),
    }),
    createTask: (input) =>
      guard(async () => ({
        id: await createTask(db, workspaceId, {
          ...input,
          projectId: input.projectId ?? turn.project?.id,
          worktreeId:
            input.worktreeId ??
            (!input.projectId ? turn.project?.primary.id : undefined),
        }),
      })),
    getTask: ({ taskId }) =>
      guard(
        async () =>
          (await readProjectTasks(db, workspaceId, undefined, { taskId })).at(
            0,
          ) ?? null,
      ),
    updateTask: ({ taskId, ...changes }) =>
      guard(async () => {
        const previous = await db
          .select()
          .from(tasks)
          .where(ownsTask(taskId))
          .get()
        if (!previous) return null
        const updated = await editTask(db, workspaceId, taskId, {
          title: previous.title,
          description: previous.description,
          ...changes,
        })
        return updated
          ? ((
              await readProjectTasks(db, workspaceId, undefined, { taskId })
            ).at(0) ?? null)
          : null
      }),
    deleteTask: ({ taskId }) =>
      guard(() => removeTask(db, workspaceId, taskId)),
    searchTasks: ({ query, status }) =>
      guard(async () => {
        const rows = await readProjectTasks(db, workspaceId, undefined, {
          status,
        })
        return query
          ? fuzzyChatSearch(
              query,
              rows,
              (task) => task.title + ' ' + task.content,
            )
          : rows.slice(0, 20)
      }),
    createArtifact: ({ filename, text }) =>
      guard(async () => {
        if (!store) return { error: 'Artifact storage is unavailable.' }
        const id = crypto.randomUUID()
        await store.publish(
          { botRunId: turn.id },
          id,
          filename,
          encoder.encode(text),
        )
        return { id }
      }),
    getArtifact: ({ artifactId }) =>
      guard(async () => (await store?.get(artifactId)) ?? null),
    updateArtifact: ({ artifactId, filename, text }) =>
      guard(async () => ({
        updated:
          (await store?.save(
            {},
            artifactId,
            filename,
            encoder.encode(text),
            true,
          )) ?? false,
      })),
    deleteArtifact: ({ artifactId }) =>
      guard(async () => ({
        deleted: (await store?.remove(artifactId)) ?? false,
      })),
    getWorkspace: () =>
      guard(
        async () =>
          (await db
            .select({
              id: workspaces.id,
              name: workspaces.name,
              description: workspaces.description,
            })
            .from(workspaces)
            .where(eq(workspaces.id, workspaceId))
            .get()) ?? null,
      ),
    listProjects: () => guard(() => listProjects(db, workspaceId)),
    getProject: ({ projectId }) =>
      guard(
        async () => (await selectProject(db, workspaceId, projectId)) ?? null,
      ),
    sendMessage: ({ message }) =>
      guard(async () => ({ id: await send(message) })),
    searchChat: ({ query }) =>
      guard(async () => {
        const history = await db
          .select({
            id: messages.id,
            content: messages.body,
            createdAt: messages.createdAt,
          })
          .from(messages)
          .where(eq(messages.chatId, chatId))
          .orderBy(desc(messages.createdAt), sql`rowid DESC`)
          .limit(2020)
          .offset(20)
        return fuzzyChatSearch(query, history, (item) => item.content)
      }),
    submitCodingRun: ({ taskId }) =>
      guard(async () => {
        const target = turn.project
          ? (
              await readProjectTasks(db, workspaceId, turn.project.id, {
                taskId,
              })
            ).find((task) => task.projectId === turn.project?.id)
          : undefined
        const run = await submitRun(
          taskId,
          target ? turn.project?.primary.id : undefined,
        )
        return run
          ? {
              id: run.id,
              status: run.status,
              deliveryStatus: run.deliveryStatus,
            }
          : {
              error:
                'The task needs a workspace worktree and cannot already have an active run.',
            }
      }),
    getCodingRuns: ({ taskId, status }) =>
      guard(async () =>
        (
          await readRuns(db, workspaceId, undefined, undefined, {
            taskId,
            status,
          })
        ).map(({ id, status: state, deliveryStatus }) => ({
          id,
          status: state,
          deliveryStatus,
        })),
      ),
    steerCodingRun: ({ runId, message }) =>
      guard(async () => {
        await control(runId, { action: 'steer', message })
        return { accepted: true }
      }),
    followUpCodingRun: ({ runId, message }) =>
      guard(async () => {
        await control(runId, { action: 'followUp', message })
        return { accepted: true }
      }),
    abortCodingRun: ({ runId }) =>
      guard(async () => {
        await control(runId, { action: 'stop' })
        return { accepted: true }
      }),
  }
}
