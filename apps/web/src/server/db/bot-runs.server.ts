import { and, desc, eq, sql } from 'drizzle-orm'
import type { Database } from './local.server.ts'
import {
  botConfigurations,
  botRuns,
  bots,
  chatMembers,
  chats,
  messages,
} from './schema/schema.ts'

type Trigger =
  | { kind: 'chat_message'; messageId: string }
  | { kind: 'event' | 'schedule' | 'manual' }

export function markAbandonedChatRuns(db: Database, chatId: string) {
  return db
    .update(botRuns)
    .set({ status: 'failed' })
    .where(
      and(
        sql`${botRuns.triggerMessageId} IN (SELECT id FROM messages WHERE chat_id = ${chatId})`,
        eq(botRuns.status, 'running'),
        eq(botRuns.triggerKind, 'chat_message'),
      ),
    )
}

export function readBotConfiguration(
  db: Database,
  workspaceId: string,
  botActorId: string,
) {
  return db
    .select({
      configuration: botConfigurations,
      presetKey: bots.presetKey,
      botName: bots.name,
    })
    .from(botConfigurations)
    .innerJoin(bots, eq(bots.actorId, botConfigurations.botActorId))
    .where(and(eq(bots.workspaceId, workspaceId), eq(bots.actorId, botActorId)))
    .orderBy(desc(botConfigurations.version))
    .get()
}

export async function startBotRun(
  db: Database,
  workspaceId: string,
  botActorId: string,
  id: string,
  trigger: Trigger,
) {
  const configuration = await readBotConfiguration(db, workspaceId, botActorId)
  if (!configuration) throw new Error('Bot configuration is unavailable.')

  const message =
    trigger.kind === 'chat_message'
      ? await db
          .select({ id: messages.id })
          .from(messages)
          .innerJoin(chats, eq(chats.id, messages.chatId))
          .innerJoin(
            chatMembers,
            and(
              eq(chatMembers.chatId, chats.id),
              eq(chatMembers.actorId, botActorId),
            ),
          )
          .where(
            and(
              eq(messages.id, trigger.messageId),
              eq(chats.workspaceId, workspaceId),
            ),
          )
          .get()
      : undefined
  if (trigger.kind === 'chat_message' && !message)
    throw new Error('The bot does not have access to the trigger message.')

  const { configuration: revision } = configuration
  await db.insert(botRuns).values({
    id,
    botActorId,
    configurationVersion: revision.version,
    triggerKind: trigger.kind,
    triggerMessageId:
      trigger.kind === 'chat_message' ? trigger.messageId : null,
    startedAt: Date.now(),
    status: 'running',
  })
  return {
    ...revision,
    presetKey: configuration.presetKey,
    botName: configuration.botName,
  }
}

export function removeChatRuns(db: Database, chatId: string) {
  return db
    .delete(botRuns)
    .where(
      sql`${botRuns.triggerMessageId} IN (SELECT id FROM messages WHERE chat_id = ${chatId})`,
    )
}
