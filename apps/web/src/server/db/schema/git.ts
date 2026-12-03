import {
  check,
  integer,
  sqliteTable,
  text,
  unique,
} from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'
import { machines } from './hub.ts'
import { localFolders } from './workspace.ts'

export const gitLocalRepositories = sqliteTable(
  'git_local_repositories',
  {
    id: text().primaryKey(),
    machineId: text('machine_id')
      .notNull()
      .references(() => machines.id),
    gitCommonDir: text('git_common_dir').notNull(),
  },
  (t) => [unique().on(t.machineId, t.gitCommonDir)],
)

export const gitWorktrees = sqliteTable(
  'git_worktrees',
  {
    id: text().primaryKey(),
    gitLocalRepositoryId: text('git_local_repository_id')
      .notNull()
      .references(() => gitLocalRepositories.id),
    rootPath: text('root_path').notNull(),
    isMain: integer('is_main', { mode: 'boolean' }).notNull(),
    localFolderId: text('local_folder_id')
      .unique()
      .references(() => localFolders.id),
  },
  (t) => [unique().on(t.gitLocalRepositoryId, t.rootPath)],
)

export const gitRemotes = sqliteTable(
  'git_remotes',
  {
    id: text().primaryKey(),
    gitLocalRepositoryId: text('git_local_repository_id')
      .notNull()
      .references(() => gitLocalRepositories.id),
    name: text().notNull(),
  },
  (t) => [unique().on(t.gitLocalRepositoryId, t.name)],
)

export const gitRemoteRepositories = sqliteTable(
  'git_remote_repositories',
  {
    id: text().primaryKey(),
    provider: text().notNull(),
    providerHost: text('provider_host').notNull(),
    providerRepositoryId: text('provider_repository_id').notNull(),
  },
  (t) => [unique().on(t.provider, t.providerHost, t.providerRepositoryId)],
)

export const gitRemoteUrls = sqliteTable(
  'git_remote_urls',
  {
    id: text().primaryKey(),
    gitRemoteId: text('git_remote_id')
      .notNull()
      .references(() => gitRemotes.id, { onDelete: 'cascade' }),
    kind: text({ enum: ['url', 'pushurl'] }).notNull(),
    ordinal: integer().notNull(),
    url: text().notNull(),
    gitRemoteRepositoryId: text('git_remote_repository_id').references(
      () => gitRemoteRepositories.id,
    ),
  },
  (t) => [
    unique().on(t.gitRemoteId, t.kind, t.ordinal),
    check('git_remote_url_kind', sql`${t.kind} IN ('url', 'pushurl')`),
    check('git_remote_url_ordinal', sql`${t.ordinal} >= 0`),
  ],
)
