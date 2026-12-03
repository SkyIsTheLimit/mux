import { sql } from 'drizzle-orm'
import { check, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { authUsers } from './auth-schema.ts'

export const hubs = sqliteTable(
  'hubs',
  {
    id: integer().primaryKey(),
    ownerUserId: text()
      .notNull()
      .references(() => authUsers.id),
    origin: text().notNull(),
    port: integer().notNull(),
    secret: text().notNull(),
  },
  (t) => [check('one_hub', sql`${t.id} = 1`)],
)

export const machines = sqliteTable('machines', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
})

export const satellites = sqliteTable('satellites', {
  id: text('id').primaryKey(),
  hubId: integer('hub_id')
    .notNull()
    .references(() => hubs.id),
  machineId: text('machine_id')
    .notNull()
    .unique()
    .references(() => machines.id),
  tokenDigest: text('token_digest').notNull().unique(),
  lastSeenAt: integer('last_seen_at').notNull(),
})

export const satelliteInvites = sqliteTable('satellite_invites', {
  digest: text().primaryKey(),
  expiresAt: integer().notNull(),
  satelliteId: text('satellite_id')
    .unique()
    .references(() => satellites.id),
})
