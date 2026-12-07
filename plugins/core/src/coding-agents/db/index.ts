import type { RunContinuation } from '@mux/protocol'
import {
  foreignKey,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core'
import type { AnySQLiteColumn } from 'drizzle-orm/sqlite-core'

type CodingRunReferences = {
  worktreeId: () => AnySQLiteColumn
  machineId: () => AnySQLiteColumn
  projectTask: () => [AnySQLiteColumn, AnySQLiteColumn]
  localFolder: () => [AnySQLiteColumn, AnySQLiteColumn, AnySQLiteColumn]
}

export function defineCodingRunTables(references: CodingRunReferences) {
  const codingRuns = sqliteTable(
    'coding_runs',
    {
      id: text('id').primaryKey(),
      projectId: text('project_id').notNull(),
      taskId: text('task_id').notNull(),
      localFolderId: text('local_folder_id').notNull(),
      worktreeId: text('worktree_id').references(references.worktreeId),
      targetMachineId: text('target_machine_id')
        .notNull()
        .references(references.machineId),
      targetLocalPath: text('target_local_path').notNull(),
      status: text('status', {
        enum: [
          'queued',
          'running',
          'completed',
          'stopped',
          'failed',
          'interrupted',
        ],
      }).notNull(),
      startedAt: integer('started_at').notNull(),
      dispatchedAt: integer(),
      deliveryStatus: text('delivery_status', { enum: ['pending', 'accepted'] })
        .notNull()
        .default('pending'),
      finishedAt: integer('finished_at'),
      continuation: text('continuation', {
        mode: 'json',
      }).$type<RunContinuation>(),
    },
    (t) => [
      foreignKey({
        columns: [t.projectId, t.taskId],
        foreignColumns: references.projectTask(),
      }),
      foreignKey({
        columns: [t.localFolderId, t.projectId, t.targetMachineId],
        foreignColumns: references.localFolder(),
      }),
      index('coding_runs_project_time').on(t.projectId, t.startedAt),
    ],
  )

  const codingRunEvents = sqliteTable(
    'coding_run_events',
    {
      codingRunId: text('coding_run_id')
        .notNull()
        .references(() => codingRuns.id),
      sequence: integer('sequence').notNull(),
      kind: text('kind').notNull(),
      payload: text('payload', { mode: 'json' }).$type<string>().notNull(),
      occurredAt: integer('occurred_at').notNull(),
    },
    (t) => [primaryKey({ columns: [t.codingRunId, t.sequence] })],
  )

  return { codingRuns, codingRunEvents }
}
