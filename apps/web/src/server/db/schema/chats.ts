import { sql } from 'drizzle-orm'
import {
  foreignKey,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core'
import type { AnySQLiteColumn } from 'drizzle-orm/sqlite-core'
import { actors } from './schema.ts'
import { artifacts, workspaces } from './workspace.ts'

export const chats = sqliteTable(
  'chats',
  {
    workspaceId: text()
      .notNull()
      .references(() => workspaces.id),
    id: text('id').primaryKey(),
    createdAt: integer('created_at').notNull(),
    title: text('title'),
  },
  (t) => [index('chats_workspace_time').on(t.workspaceId, t.createdAt)],
)

export const chatMembers = sqliteTable(
  'chat_members',
  {
    chatId: text('chat_id')
      .notNull()
      .references(() => chats.id),
    actorId: text('actor_id')
      .notNull()
      .references(() => actors.id),
    isDefaultResponder: integer('is_default_responder', { mode: 'boolean' })
      .notNull()
      .default(false),
  },
  (t) => [
    primaryKey({ columns: [t.chatId, t.actorId] }),
    uniqueIndex('chat_members_one_default_responder')
      .on(t.chatId)
      .where(sql`${t.isDefaultResponder} = 1`),
  ],
)

export const messages = sqliteTable(
  'messages',
  {
    id: text('id').primaryKey(),
    chatId: text('chat_id')
      .notNull()
      .references(() => chats.id),
    authorActorId: text('author_actor_id').notNull(),
    replyToMessageId: text('reply_to_message_id').references(
      (): AnySQLiteColumn => messages.id,
      { onDelete: 'set null' },
    ),
    body: text('body').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.chatId, t.authorActorId],
      foreignColumns: [chatMembers.chatId, chatMembers.actorId],
    }),
    index('messages_chat_time').on(t.chatId, t.createdAt),
  ],
)

export const messageMentions = sqliteTable(
  'message_mentions',
  {
    messageId: text('message_id')
      .notNull()
      .references(() => messages.id, { onDelete: 'cascade' }),
    startOffset: integer('start_offset').notNull(),
    endOffset: integer('end_offset').notNull(),
    mentionedActorId: text('mentioned_actor_id')
      .notNull()
      .references(() => actors.id),
  },
  (t) => [primaryKey({ columns: [t.messageId, t.startOffset] })],
)

export const messageAttachments = sqliteTable(
  'message_attachments',
  {
    messageId: text('message_id')
      .notNull()
      .references(() => messages.id, { onDelete: 'cascade' }),
    artifactId: text('artifact_id')
      .notNull()
      .references(() => artifacts.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.messageId, t.artifactId] }),
    index('message_attachments_artifact').on(t.artifactId),
  ],
)
