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

type ChatReferences = {
  workspaceId: () => AnySQLiteColumn
  actorId: () => AnySQLiteColumn
  artifactId: () => AnySQLiteColumn
}

export function defineChatTables(references: ChatReferences) {
  const chats = sqliteTable('chats', {
    workspaceId: text().notNull().references(references.workspaceId).unique(),
    id: text('id').primaryKey(),
    createdAt: integer('created_at').notNull(),
  })

  const chatMembers = sqliteTable(
    'chat_members',
    {
      chatId: text('chat_id')
        .notNull()
        .references(() => chats.id),
      actorId: text('actor_id').notNull().references(references.actorId),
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

  const messages = sqliteTable(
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

  const messageMentions = sqliteTable(
    'message_mentions',
    {
      messageId: text('message_id')
        .notNull()
        .references(() => messages.id, { onDelete: 'cascade' }),
      startOffset: integer('start_offset').notNull(),
      endOffset: integer('end_offset').notNull(),
      mentionedActorId: text('mentioned_actor_id')
        .notNull()
        .references(references.actorId),
    },
    (t) => [primaryKey({ columns: [t.messageId, t.startOffset] })],
  )

  const messageAttachments = sqliteTable(
    'message_attachments',
    {
      messageId: text('message_id')
        .notNull()
        .references(() => messages.id, { onDelete: 'cascade' }),
      artifactId: text('artifact_id')
        .notNull()
        .references(references.artifactId, { onDelete: 'cascade' }),
    },
    (t) => [
      primaryKey({ columns: [t.messageId, t.artifactId] }),
      index('message_attachments_artifact').on(t.artifactId),
    ],
  )

  return { chats, chatMembers, messages, messageMentions, messageAttachments }
}
