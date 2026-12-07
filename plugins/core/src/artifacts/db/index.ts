import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core'
import type { AnySQLiteColumn } from 'drizzle-orm/sqlite-core'

export const createArtifactSchema = (
  workspaceId: () => AnySQLiteColumn,
) =>
  sqliteTable(
    'artifacts',
    {
      id: text('id').primaryKey(),
      workspaceId: text()
        .notNull()
        .references(workspaceId),
      objectKey: text('object_key').notNull().unique(),
      filename: text('filename').notNull(),
      category: text('category', {
        enum: ['Markdown', 'Images', 'Others'],
      }).notNull(),
      mediaType: text('media_type').notNull(),
      preview: text('preview').notNull(),
      createdAt: integer('created_at').notNull(),
    },
    (t) => [index('artifacts_workspace_time').on(t.workspaceId, t.createdAt)],
  )

export const createBotRunArtifactSchema = (
  botRunId: () => AnySQLiteColumn,
  artifactId: () => AnySQLiteColumn,
) =>
  sqliteTable(
    'bot_run_artifacts',
    {
      botRunId: text('bot_run_id')
        .notNull()
        .references(botRunId, { onDelete: 'cascade' }),
      artifactId: text('artifact_id')
        .notNull()
        .unique()
        .references(artifactId, { onDelete: 'cascade' }),
    },
    (t) => [primaryKey({ columns: [t.botRunId, t.artifactId] })],
  )

export const createCodingRunArtifactSchema = (
  codingRunId: () => AnySQLiteColumn,
  artifactId: () => AnySQLiteColumn,
) =>
  sqliteTable(
    'coding_run_artifacts',
    {
      codingRunId: text('coding_run_id')
        .notNull()
        .references(codingRunId, { onDelete: 'cascade' }),
      artifactId: text('artifact_id')
        .notNull()
        .unique()
        .references(artifactId, { onDelete: 'cascade' }),
    },
    (t) => [primaryKey({ columns: [t.codingRunId, t.artifactId] })],
  )

export const createProjectTaskArtifactSchema = (
  projectTaskId: () => AnySQLiteColumn,
  artifactId: () => AnySQLiteColumn,
) =>
  sqliteTable(
    'project_task_artifacts',
    {
      projectTaskId: text('project_task_id')
        .notNull()
        .references(projectTaskId, { onDelete: 'cascade' }),
      artifactId: text('artifact_id')
        .notNull()
        .unique()
        .references(artifactId, { onDelete: 'cascade' }),
    },
    (t) => [primaryKey({ columns: [t.projectTaskId, t.artifactId] })],
  )
