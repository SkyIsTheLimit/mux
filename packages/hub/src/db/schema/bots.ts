import { sql } from 'drizzle-orm'
import {
  check,
  foreignKey,
  integer,
  primaryKey,
  sqliteTable,
  text,
  unique,
} from 'drizzle-orm/sqlite-core'
import type { AnySQLiteColumn } from 'drizzle-orm/sqlite-core'
import { actors } from './schema.ts'
import { messages } from './chats.ts'
import { artifacts, workspaces } from './workspace.ts'

export const bots = sqliteTable(
  'bots',
  {
    workspaceId: text()
      .notNull()
      .references(() => workspaces.id),
    actorId: text('actor_id')
      .primaryKey()
      .references(() => actors.id),
    source: text({ enum: ['built_in', 'user'] }).notNull(),
    presetKey: text('preset_key'),
    name: text().notNull().default(''),
    title: text().notNull().default(''),
  },
  (t) => [
    unique().on(t.workspaceId, t.presetKey),
    check(
      'bot_preset_matches_source',
      sql`(${t.source} = 'built_in' AND ${t.presetKey} IS NOT NULL)
        OR (${t.source} = 'user' AND ${t.presetKey} IS NULL)`,
    ),
  ],
)

export const botConfigurations = sqliteTable(
  'bot_configurations',
  {
    botActorId: text('bot_actor_id')
      .notNull()
      .references(() => bots.actorId),
    version: integer().notNull(),
    model: text().notNull(),
    reasoning: text({ enum: ['minimal', 'low', 'medium', 'high', 'xhigh'] }),
    toolIds: text('tool_ids', { mode: 'json' }).$type<string[]>().notNull(),
    skillIds: text('skill_ids', { mode: 'json' }).$type<string[]>().notNull(),
  },
  (t) => [primaryKey({ columns: [t.botActorId, t.version] })],
)

export const botRuns = sqliteTable(
  'bot_runs',
  {
    id: text('id').primaryKey(),
    botActorId: text('bot_actor_id').notNull(),
    configurationVersion: integer('configuration_version').notNull(),
    triggerKind: text('trigger_kind', {
      enum: ['chat_message', 'event', 'schedule', 'manual'],
    }).notNull(),
    triggerMessageId: text('trigger_message_id').references(() => messages.id),
    supersedesRunId: text('supersedes_run_id').references(
      (): AnySQLiteColumn => botRuns.id,
      { onDelete: 'set null' },
    ),
    replyMessageId: text('reply_message_id').references(() => messages.id, {
      onDelete: 'set null',
    }),
    status: text({
      enum: ['running', 'completed', 'superseded', 'failed'],
    }).notNull(),
    startedAt: integer('started_at').notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.botActorId, t.configurationVersion],
      foreignColumns: [botConfigurations.botActorId, botConfigurations.version],
    }),
    check(
      'bot_run_trigger',
      sql`(${t.triggerKind} = 'chat_message' AND ${t.triggerMessageId} IS NOT NULL)
        OR (${t.triggerKind} IN ('event', 'schedule', 'manual') AND ${t.triggerMessageId} IS NULL)`,
    ),
  ],
)

export const botRunArtifacts = sqliteTable(
  'bot_run_artifacts',
  {
    botRunId: text('bot_run_id')
      .notNull()
      .references(() => botRuns.id, { onDelete: 'cascade' }),
    artifactId: text('artifact_id')
      .notNull()
      .unique()
      .references(() => artifacts.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.botRunId, t.artifactId] })],
)
