import {
  index,
  integer,
  sqliteTable,
  text,
  unique,
} from 'drizzle-orm/sqlite-core'
import type { AnySQLiteColumn } from 'drizzle-orm/sqlite-core'
import { hubs, machines } from './hub.ts'
import { gitWorktrees } from './git.ts'
import { chats } from './chats.ts'
import { bots } from './bots.ts'

export const workspaces = sqliteTable('workspaces', {
  id: text().primaryKey(),
  name: text().notNull(),
  description: text().notNull(),
  selectedWorktreeId: text().references((): AnySQLiteColumn => gitWorktrees.id),
  workspaceChatId: text('workspace_chat_id').references(
    (): AnySQLiteColumn => chats.id,
  ),
  muxBotActorId: text('mux_bot_actor_id').references(
    (): AnySQLiteColumn => bots.actorId,
  ),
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

export const artifacts = sqliteTable(
  'artifacts',
  {
    id: text('id').primaryKey(),
    workspaceId: text()
      .notNull()
      .references(() => workspaces.id),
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
