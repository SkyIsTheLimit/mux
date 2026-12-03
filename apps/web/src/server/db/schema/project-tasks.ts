import {
  foreignKey,
  primaryKey,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core'
import { projects, artifacts } from './workspace.ts'
import { tasks } from './tasks.ts'

export const projectTasks = sqliteTable(
  'project_tasks',
  {
    id: text('id').notNull().unique(),
    workspaceId: text().notNull(),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id),
    taskId: text('task_id')
      .notNull()
      .references(() => tasks.id),
  },
  (t) => [
    primaryKey({ columns: [t.projectId, t.taskId] }),
    foreignKey({
      columns: [t.projectId, t.workspaceId],
      foreignColumns: [projects.id, projects.workspaceId],
    }),
    foreignKey({
      columns: [t.taskId, t.workspaceId],
      foreignColumns: [tasks.id, tasks.workspaceId],
    }),
  ],
)

export const projectTaskArtifacts = sqliteTable(
  'project_task_artifacts',
  {
    projectTaskId: text('project_task_id')
      .notNull()
      .references(() => projectTasks.id, { onDelete: 'cascade' }),
    artifactId: text('artifact_id')
      .notNull()
      .unique()
      .references(() => artifacts.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.projectTaskId, t.artifactId] })],
)
