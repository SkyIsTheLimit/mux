import { integer, sqliteTable, text, unique } from 'drizzle-orm/sqlite-core'
import type { AnySQLiteColumn } from 'drizzle-orm/sqlite-core'

export const createTaskSchema = (workspaceId: () => AnySQLiteColumn) =>
  sqliteTable(
    'tasks',
    {
      workspaceId: text().notNull().references(workspaceId),
      id: text('id').primaryKey(),
      title: text('title').notNull(),
      description: text('description').notNull(),
      updatedAt: integer('updated_at').notNull().default(0),
      status: text('status', {
        enum: [
          'todo',
          'in_progress',
          'queued',
          'running',
          'completed',
          'stopped',
          'failed',
          'interrupted',
        ],
      }).notNull(),
    },
    (t) => [unique().on(t.id, t.workspaceId)],
  )
