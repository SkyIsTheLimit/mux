import type { MessageMention } from '@mux/protocol'
import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import type { SqliteRemoteDatabase } from 'drizzle-orm/sqlite-proxy'
import type { defineChatTables } from '../schema/index.ts'

type ChatDatabase = Pick<
  SqliteRemoteDatabase,
  'select' | 'insert' | 'delete' | 'batch'
>
type MessageTables = Pick<
  ReturnType<typeof defineChatTables>,
  'messages' | 'messageMentions' | 'messageAttachments'
>

export function createMessageStore(
  db: ChatDatabase,
  { messages, messageMentions, messageAttachments }: MessageTables,
  chatId: string,
) {
  function messageValues(authorActorId: string, body: string) {
    return {
      id: crypto.randomUUID(),
      chatId,
      authorActorId,
      createdAt: Date.now(),
      body,
    }
  }
  function findMentions(ids: string[]) {
    return db
      .select({
        messageId: messageMentions.messageId,
        startOffset: messageMentions.startOffset,
        endOffset: messageMentions.endOffset,
        mentionedActorId: messageMentions.mentionedActorId,
      })
      .from(messageMentions)
      .where(inArray(messageMentions.messageId, ids))
      .orderBy(asc(messageMentions.startOffset))
  }

  return {
    messageValues,
    findMentions,
    async send(
      authorId: string,
      body: string,
      {
        mentions = [],
        artifactIds = [],
        replyToMessageId,
      }: {
        mentions?: MessageMention[]
        artifactIds?: string[]
        replyToMessageId?: string
      } = {},
    ) {
      const message = { ...messageValues(authorId, body), replyToMessageId }
      if (!artifactIds.length && !mentions.length) {
        await db.insert(messages).values(message)
        return message.id
      }
      await db.batch([
        db.insert(messages).values(message),
        ...(artifactIds.length
          ? [
              db.insert(messageAttachments).values(
                artifactIds.map((artifactId) => ({
                  messageId: message.id,
                  artifactId,
                })),
              ),
            ]
          : []),
        ...(mentions.length
          ? [
              db.insert(messageMentions).values(
                mentions.map((mention) => ({
                  ...mention,
                  messageId: message.id,
                })),
              ),
            ]
          : []),
      ])
      return message.id
    },
    async incoming(authorId: string, id: string) {
      const rows = await db
        .select({
          body: messages.body,
          artifactId: messageAttachments.artifactId,
        })
        .from(messages)
        .leftJoin(
          messageAttachments,
          eq(messageAttachments.messageId, messages.id),
        )
        .where(
          and(
            eq(messages.id, id),
            eq(messages.chatId, chatId),
            eq(messages.authorActorId, authorId),
          ),
        )
        .orderBy(sql`message_attachments.rowid`)
      if (rows.length)
        return {
          body: rows[0].body,
          mentions: await findMentions([id]),
          artifactIds: rows.flatMap(({ artifactId }) =>
            artifactId ? [artifactId] : [],
          ),
        }
    },
    deleteMessages() {
      return db.delete(messages).where(eq(messages.chatId, chatId))
    },
  }
}
