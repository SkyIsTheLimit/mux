import type { RunContinuation } from '@mux/protocol'
import {
  foreignKey,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core'
import { artifacts, localFolders } from './workspace.ts'
import { machines } from './hub.ts'
import { projectTasks } from './project-tasks.ts'
import { gitWorktrees } from './git.ts'

export const codingRuns = sqliteTable(
  'coding_runs',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id').notNull(),
    taskId: text('task_id').notNull(),
    localFolderId: text('local_folder_id').notNull(),
    worktreeId: text('worktree_id').references(() => gitWorktrees.id),
    targetMachineId: text('target_machine_id')
      .notNull()
      .references(() => machines.id),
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
      foreignColumns: [projectTasks.projectId, projectTasks.taskId],
    }),
    foreignKey({
      columns: [t.localFolderId, t.projectId, t.targetMachineId],
      foreignColumns: [
        localFolders.id,
        localFolders.projectId,
        localFolders.machineId,
      ],
    }),
    index('coding_runs_project_time').on(t.projectId, t.startedAt),
  ],
)

export const codingRunEvents = sqliteTable(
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

export const codingRunArtifacts = sqliteTable(
  'coding_run_artifacts',
  {
    codingRunId: text('coding_run_id')
      .notNull()
      .references(() => codingRuns.id, { onDelete: 'cascade' }),
    artifactId: text('artifact_id')
      .notNull()
      .unique()
      .references(() => artifacts.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.codingRunId, t.artifactId] })],
)
