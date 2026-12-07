import { and, eq } from 'drizzle-orm'
import type { SqliteRemoteDatabase } from 'drizzle-orm/sqlite-proxy'
import type { createTaskSchema } from '../db/index.ts'

type TaskTable = ReturnType<typeof createTaskSchema>
type Task = TaskTable['$inferSelect']
type TaskDatabase = Pick<
  SqliteRemoteDatabase,
  'insert' | 'select' | 'update' | 'delete'
>

export function createTaskStore(db: TaskDatabase, tasks: TaskTable) {
  const owned = (workspaceId: string, id: string) =>
    and(eq(tasks.id, id), eq(tasks.workspaceId, workspaceId))

  return {
    owned,
    insert: (
      input: Pick<
        Task,
        'id' | 'workspaceId' | 'title' | 'description' | 'updatedAt'
      >,
    ) => db.insert(tasks).values({ ...input, status: 'todo' }),
    readStatus: async (workspaceId: string, id: string) =>
      (
        await db
          .select({ status: tasks.status })
          .from(tasks)
          .where(owned(workspaceId, id))
          .get()
      )?.status,
    update: (
      workspaceId: string,
      id: string,
      input: Pick<Task, 'title' | 'description' | 'updatedAt'> &
        Partial<Pick<Task, 'status'>>,
    ) =>
      db
        .update(tasks)
        .set(input)
        .where(owned(workspaceId, id))
        .returning({ id: tasks.id }),
    remove: (workspaceId: string, id: string) =>
      db.delete(tasks).where(owned(workspaceId, id)),
  }
}
