import { createMessageStore } from '@mux/core/chats/server'
import type { MessageMention } from '@mux/protocol'
import { desc, eq, inArray, sql } from 'drizzle-orm'
import { artifactMetadata } from './artifacts.server.ts'
import { removeChatRuns } from './bot-runs.server.ts'
import type { Database } from './local.server.ts'
import {
  actors,
  artifacts,
  botRunArtifacts,
  codingRunArtifacts,
  projectTaskArtifacts,
  botRuns,
  messageAttachments,
  messageMentions,
  messages,
} from './schema/schema.ts'
import type { WorkspaceIdentity } from './workspace.server.ts'

type ChatParticipants = Pick<WorkspaceIdentity, 'humanId' | 'botId' | 'chatId'>

export function createChatMessages(
  db: Database,
  { humanId, botId, chatId }: ChatParticipants,
) {
  const store = createMessageStore(
    db,
    { messages, messageMentions, messageAttachments },
    chatId,
  )
  return {
    sendHuman(
      body: string,
      mentions: MessageMention[] = [],
      artifactIds: string[] = [],
    ) {
      return store.send(humanId, body, { mentions, artifactIds })
    },
    sendBot(body: string, replyToMessageId?: string) {
      return store.send(botId, body, { replyToMessageId })
    },
    incoming(id: string) {
      return store.incoming(humanId, id)
    },
    async recent(limit: number) {
      const rows = await db
        .select({
          message: messages,
          authorKind: actors.kind,
          authorName: actors.displayName,
        })
        .from(messages)
        .innerJoin(actors, eq(messages.authorActorId, actors.id))
        .where(eq(messages.chatId, chatId))
        .orderBy(desc(messages.createdAt), sql`messages.rowid DESC`)
        .limit(limit)
      const files = rows.length
        ? await db
            .select({
              messageId: messageAttachments.messageId,
              ...artifactMetadata,
            })
            .from(messageAttachments)
            .innerJoin(
              artifacts,
              eq(artifacts.id, messageAttachments.artifactId),
            )
            .leftJoin(
              botRunArtifacts,
              eq(botRunArtifacts.artifactId, artifacts.id),
            )
            .leftJoin(
              codingRunArtifacts,
              eq(codingRunArtifacts.artifactId, artifacts.id),
            )
            .leftJoin(
              projectTaskArtifacts,
              eq(projectTaskArtifacts.artifactId, artifacts.id),
            )
            .where(
              inArray(
                messageAttachments.messageId,
                rows.map(({ message }) => message.id),
              ),
            )
            .orderBy(sql`message_attachments.rowid`)
        : []
      const byMessage = new Map<
        string,
        Omit<(typeof files)[number], 'messageId'>[]
      >()
      for (const { messageId, ...file } of files) {
        const group = byMessage.get(messageId) ?? []
        group.push(file)
        byMessage.set(messageId, group)
      }
      const mentioned = new Map<string, MessageMention[]>()
      if (rows.length)
        for (const { messageId, ...mention } of await store.findMentions(
          rows.map(({ message }) => message.id),
        )) {
          const group = mentioned.get(messageId) ?? []
          group.push(mention)
          mentioned.set(messageId, group)
        }
      return rows.reverse().map(({ message: row, authorKind, authorName }) => ({
        id: row.id,
        role: authorKind === 'bot' ? ('assistant' as const) : ('user' as const),
        content: row.body,
        authorActorId: row.authorActorId,
        authorName,
        mentions: mentioned.get(row.id) ?? [],
        replyToMessageId: row.replyToMessageId,
        attachments: byMessage.get(row.id) ?? [],
      }))
    },
    async failRun(id: string) {
      await db
        .update(botRuns)
        .set({ status: 'failed' })
        .where(eq(botRuns.id, id))
    },
    async finishRun(
      id: string,
      answer: string,
      lastSent?: { message: string; id: string },
      replyToMessageId?: string,
    ) {
      const files = await db
        .select({ id: botRunArtifacts.artifactId })
        .from(botRunArtifacts)
        .where(eq(botRunArtifacts.botRunId, id))
      const text = answer && answer !== lastSent?.message ? answer : ''
      const reply = text
        ? { ...store.messageValues(botId, text), replyToMessageId }
        : undefined
      const replyMessageId = reply?.id ?? lastSent?.id ?? null
      const finish = db
        .update(botRuns)
        .set({ status: 'completed', replyMessageId })
        .where(eq(botRuns.id, id))
      const attachments =
        files.length && replyMessageId
          ? [
              db
                .insert(messageAttachments)
                .values(
                  files.map((file) => ({
                    messageId: replyMessageId,
                    artifactId: file.id,
                  })),
                )
                .onConflictDoNothing(),
            ]
          : []
      if (reply)
        await db.batch([
          db.insert(messages).values(reply),
          finish,
          ...attachments,
        ])
      else await db.batch([finish, ...attachments])
    },
    async clear() {
      await db.batch([removeChatRuns(db, chatId), store.deleteMessages()])
    },
  }
}
