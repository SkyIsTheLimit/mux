import { createArtifactSchema } from '@mux/core/artifacts/db'
import {
  integer,
  sqliteTable,
  text,
  unique,
} from 'drizzle-orm/sqlite-core'
import type { AnySQLiteColumn } from 'drizzle-orm/sqlite-core'
import { hubs, machines } from './hub.ts'
import { gitWorktrees } from './git.ts'

export const workspaces = sqliteTable('workspaces', {
  id: text().primaryKey(),
  name: text().notNull(),
  description: text().notNull(),
  selectedWorktreeId: text().references((): AnySQLiteColumn => gitWorktrees.id),
  hubId: integer('hub_id')
    .notNull()
    .references(() => hubs.id),
})

export const projects = sqliteTable(
  'projects',
  {
    id: text('id').primaryKey(),
    workspaceId: text()
      .notNull()
      .references(() => workspaces.id),
    name: text('name').notNull(),
  },
  (t) => [unique().on(t.id, t.workspaceId)],
)

export const localFolders = sqliteTable(
  'local_folders',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id),
    machineId: text('machine_id')
      .notNull()
      .references(() => machines.id),
    localPath: text('local_path').notNull(),
  },
  (t) => [
    unique().on(t.projectId, t.machineId, t.localPath),
    unique().on(t.id, t.projectId, t.machineId),
  ],
)

export const artifacts = createArtifactSchema(
  () => workspaces.id,
)
