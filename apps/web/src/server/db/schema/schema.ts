import { sqliteTable, text } from 'drizzle-orm/sqlite-core'

export const actors = sqliteTable('actors', {
  id: text('id').primaryKey(),
  kind: text('kind', { enum: ['human', 'bot'] }).notNull(),
  displayName: text('display_name').notNull(),
})

export * from './auth-schema.ts'
export * from './hub.ts'
export * from './workspace.ts'
export * from './project-tasks.ts'
export * from './tasks.ts'
export * from './chats.ts'
export * from './bots.ts'
export * from './git.ts'
export * from './coding-runs.ts'
