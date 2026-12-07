import { channel } from 'node:diagnostics_channel'
import { EventEmitter } from 'node:events'
import { and, eq } from 'drizzle-orm'
import { hubEventsChannel } from '@mux/protocol'
import type { Database } from './db/local.server.ts'
import { chatMembers } from './db/schema/schema.ts'

const definitions = [
  ['tasks.all.create', 'Task created', 'A task was saved.'],
  ['tasks.all.update', 'Task updated', 'A task changed.'],
  ['tasks.all.delete', 'Task deleted', 'A task was deleted.'],
  ['tasks.<taskId>.update', 'Specific task updated', 'The named task changed.'],
  [
    'tasks.<taskId>.delete',
    'Specific task deleted',
    'The named task was deleted.',
  ],
  ['chats.all.create', 'Chat created', 'A chat was saved.'],
  ['chats.all.update', 'Chat updated', 'A chat changed.'],
  ['chats.all.delete', 'Chat deleted', 'A chat was deleted.'],
  [
    'chats.all.messageReceived',
    'Message received',
    'An incoming message was saved.',
  ],
  ['chats.<chatId>.update', 'Specific chat updated', 'The named chat changed.'],
  [
    'chats.<chatId>.delete',
    'Specific chat deleted',
    'The named chat was deleted.',
  ],
  [
    'chats.<chatId>.messageReceived',
    'Specific chat message received',
    'An incoming message was saved in the named chat.',
  ],
  [
    'codingRuns.all.create',
    'Coding run created',
    'A new run was saved as queued.',
  ],
  ['codingRuns.all.update', 'Coding run updated', 'A run changed.'],
  [
    'codingRuns.all.complete',
    'Coding run completed',
    'A successful terminal result was saved.',
  ],
  [
    'codingRuns.<codingRunId>.complete',
    'Specific coding run completed',
    'The named run completed successfully.',
  ],
  ['codingRuns.all.delete', 'Coding run deleted', 'A run was deleted.'],
  [
    'codingRuns.<codingRunId>.update',
    'Specific coding run updated',
    'The named run changed.',
  ],
  [
    'codingRuns.<codingRunId>.delete',
    'Specific coding run deleted',
    'The named run was deleted.',
  ],
  [
    'satellite.connected',
    'Satellite connected',
    'The Satellite established its Hub connection.',
  ],
  [
    'satellite.disconnected',
    'Satellite disconnected',
    'The Hub lost its Satellite connection.',
  ],
] as const

export const eventRegistry = definitions.map(([id, name, description]) => ({
  id,
  name,
  description,
}))
type Template = (typeof definitions)[number][0]
type Topic<T extends string = Template> =
  T extends `${infer Head}.<${string}>.${infer Tail}`
    ? `${Head}.${string}.${Tail}`
    : T

type Payload<T extends Topic> = T extends `tasks.${string}`
  ? { taskId: string; workspaceId: string }
  : T extends `chats.${string}.messageReceived`
    ? { chatId: string; messageId: string }
    : T extends `chats.${string}`
      ? { chatId: string; workspaceId: string }
      : T extends `codingRuns.${string}.complete`
        ? { runId: string; machineId: string; workspaceId: string }
        : T extends `codingRuns.${string}`
          ? { runId: string; machineId: string }
          : { machineId: string }

const deliveries = new WeakMap<object, Map<string, Set<unknown>>>()
const liveEvents = channel(hubEventsChannel)
const events = new EventEmitter()
events.setMaxListeners(0)

function on<T extends Topic>(
  topic: T,
  handler: (event: Payload<T>) => unknown,
) {
  events.on(topic, handler)
  return () => events.off(topic, handler)
}

async function emit<T extends Topic>(topic: T, event: Payload<T>) {
  const scopedId =
    'taskId' in event
      ? event.taskId
      : 'chatId' in event
        ? event.chatId
        : 'runId' in event
          ? event.runId
          : undefined
  const scoped =
    topic.includes('.all.') &&
    !topic.endsWith('.create') &&
    scopedId &&
    topic.replace('.all.', '.' + scopedId + '.')
  if (liveEvents.hasSubscribers)
    liveEvents.publish({
      timestamp: new Date().toISOString(),
      topic,
      ...(scoped && { scopedTopic: scoped }),
      payload: { ...event },
    })
  const listeners = new Set([
    ...events.listeners(topic),
    ...(scoped ? events.listeners(scoped) : []),
  ])
  const delivery = { ...event }
  deliveries.set(delivery, new Map())
  for (const result of await Promise.allSettled(
    [...listeners].map(async (handler) => handler(delivery)),
  )) {
    if (result.status === 'rejected')
      console.error('Central Dispatch listener failed:', topic, result.reason)
  }
}

export async function botBelongsToChat(
  db: Database,
  botId: string,
  chatId: string,
) {
  return Boolean(
    await db
      .select({ actorId: chatMembers.actorId })
      .from(chatMembers)
      .where(
        and(eq(chatMembers.actorId, botId), eq(chatMembers.chatId, chatId)),
      )
      .get(),
  )
}

export const centralDispatch = {
  on,
  emit,
  async onBotChat<
    T extends `chats.${string}.${'update' | 'delete' | 'messageReceived'}`,
  >(
    db: Database,
    botId: string,
    topic: T,
    handler: (event: Payload<T>) => unknown,
  ) {
    const chatId = topic.split('.')[1]
    if (chatId !== 'all' && !(await botBelongsToChat(db, botId, chatId)))
      throw new Error('The bot is not a participant in this chat.')
    return on(topic, async (event) => {
      if (!(await botBelongsToChat(db, botId, event.chatId))) return
      const delivered = deliveries.get(event)
      const handlers = delivered?.get(botId) ?? new Set<unknown>()
      if (handlers.has(handler)) return
      handlers.add(handler)
      delivered?.set(botId, handlers)
      return handler(event)
    })
  },
}
