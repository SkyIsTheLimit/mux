import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { setTimeout } from 'node:timers/promises'
import { eq } from 'drizzle-orm'
import { machine } from '@mux/protocol'
import type { MessageMention } from '@mux/protocol'
import { chooseBotResponder } from '../bot-coordinator.server.ts'
import { centralDispatch } from '../central-dispatch.server.ts'
import { setupHub } from '../hub-config.server.ts'
import { createWorkspaceService } from '../orchestrator.server.ts'
import { workspaceApi } from '../workspace-api/index.ts'
import { getHubDatabase } from './local.server.ts'
import {
  actors,
  botConfigurations,
  botRuns,
  bots,
  chatMembers,
  messageMentions,
  messages,
} from './schema/schema.ts'
import {
  listWorkspaces,
  readWorkspace,
  workspaceRows,
} from './workspace.server.ts'

test('bot responder selection never falls back from a stale explicit address', () => {
  const one = { id: 'a', name: 'A', isDefault: true }
  const two = { id: 'b', name: 'B', isDefault: false }
  assert.equal(chooseBotResponder([one, two], 'b'), two)
  assert.equal(chooseBotResponder([one, two], 'removed'), undefined)
  assert.equal(chooseBotResponder([one, two]), one)
  assert.equal(chooseBotResponder([two]), two)
  assert.equal(
    chooseBotResponder([{ ...one, isDefault: false }, two]),
    undefined,
  )
  assert.equal(chooseBotResponder([]), undefined)
})

test('workspace API routes, steers, and asks bots within the chat', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'mux-coordinator-'))
  process.env.MUX_HUB_STATE = directory
  const db = await getHubDatabase()
  t.after(async () => {
    db.close()
    await rm(directory, { recursive: true, force: true })
  })
  const owner = await setupHub({
    username: 'owner',
    password: 'password-fixture',
    name: 'Personal',
    description: '',
    port: 3010,
    origin: 'http://127.0.0.1:3010',
  })
  const [workspace] = await listWorkspaces(db)
  const identity = await readWorkspace(db, workspace.id, owner.ownerActorId)
  assert.ok(identity)
  const { chatId, workspaceId, botId } = identity
  const otherBot = crypto.randomUUID()
  const outside = workspaceRows(db, owner.ownerActorId, 'Other', '')
  await db.batch(outside.statements)
  await db.batch([
    db
      .insert(actors)
      .values({ id: otherBot, kind: 'bot', displayName: 'Specialist' }),
    db.insert(bots).values({
      actorId: otherBot,
      workspaceId,
      source: 'user',
      name: 'Specialist',
    }),
    db.insert(botConfigurations).values({
      botActorId: otherBot,
      version: 1,
      model: 'openai/test',
      toolIds: [],
      skillIds: [],
    }),
    db.insert(chatMembers).values({ actorId: otherBot, chatId }),
  ])

  const releases: Array<() => void> = []
  const prompts: Array<string | undefined> = []
  const steers: Array<{ runId: string; chat: string; body: string }> = []
  const failureBody = '@Mux help. @Specialist fail.'
  const specialistOffset = failureBody.indexOf('@Specialist')
  const specialistRange = JSON.stringify([
    [specialistOffset, specialistOffset + '@Specialist'.length],
  ])
  const service = await createWorkspaceService(
    db,
    identity,
    Object.assign(
      async ({ prompt }: { prompt?: string }) => {
        if (
          prompt?.endsWith(failureBody) &&
          prompt.includes('ranges [start, end): ' + specialistRange)
        )
          throw new Error('Provider rejected credentials')
        prompts.push(prompt)
        await new Promise<void>((resolve) => releases.push(resolve))
        return { message: 'Finished.' }
      },
      {
        steer: async (runId: string, chat: string, body: string) => {
          steers.push({ runId, chat, body })
          return true
        },
      },
    ),
    directory,
  )
  t.after(() => service.dispose())

  const request = (path: string, method = 'GET', data?: object) =>
    workspaceApi.request(
      '/api/machine/' + path,
      {
        method,
        ...(data && {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }),
      },
      { service },
    )

  const send = async (message: string, mentions?: MessageMention[]) => {
    const response = await request('chat', 'POST', {
      message,
      mentions,
    })
    assert.equal(response.status, 202, await response.clone().text())
    return ((await response.json()) as { messageId: string }).messageId
  }
  const responders = (await (await request('chat/responders')).json()) as {
    bots: Array<{ id: string }>
  }
  assert.deepEqual(
    responders.bots.map(({ id }) => id),
    [botId, otherBot],
  )
  const initialSnapshot = await service.snapshot()
  assert.equal(initialSnapshot.chat.id, chatId)
  assert.equal(initialSnapshot.workspaceChatId, chatId)
  assert.ok(
    initialSnapshot.chats.some(
      (item) =>
        item.id === chatId &&
        item.title === 'Workspace Chat' &&
        item.botId === null,
    ),
  )
  assert.ok(
    initialSnapshot.chats.some(
      (item) =>
        item.id !== chatId && item.title === null && item.botId === botId,
    ),
  )
  assert.equal(initialSnapshot.chats.length, 2)
  assert.deepEqual(
    initialSnapshot.bots.map(({ id, presetKey }) => [id, presetKey]),
    [
      [botId, 'mux'],
      [otherBot, null],
    ],
  )
  assert.equal(
    (await request('chat/responders', 'PATCH', { botActorId: outside.botId }))
      .status,
    409,
  )
  assert.equal(
    (
      await request('chat/responders', 'PATCH', {
        botActorId: owner.ownerActorId,
      })
    ).status,
    409,
  )
  assert.equal(
    (
      await request('chat', 'POST', {
        message: '@Mux',
        mentions: [
          { startOffset: 0, endOffset: 4, mentionedActorId: outside.botId },
        ],
      })
    ).status,
    409,
  )

  const unanswered = await send('No clear responder')
  assert.equal(
    (await service.snapshot()).chat.needsResponderMessageId,
    unanswered,
  )
  assert.deepEqual((await service.snapshot()).chat.typingBotIds, [])
  assert.equal((await db.select().from(botRuns)).length, 0)
  assert.equal(
    (
      await request('chat/ask', 'POST', {
        botActorId: botId,
        messageId: unanswered,
      })
    ).status,
    202,
  )
  assert.equal(
    (await service.snapshot()).chat.needsResponderMessageId,
    undefined,
  )
  assert.equal(
    (
      await request('chat/ask', 'POST', {
        botActorId: botId,
        messageId: unanswered,
      })
    ).status,
    409,
  )
  assert.deepEqual(await db.select().from(messageMentions), [])
  releases.shift()?.()
  for (let i = 0; (await service.snapshot()).chat.pending && i < 20; i += 1)
    await setTimeout(5)
  assert.equal((await service.snapshot()).chat.pending, false)

  assert.equal(
    (await request('chat/responders', 'PATCH', { botActorId: botId })).status,
    204,
  )
  assert.equal(
    (await service.snapshot()).chat.responders.defaultBotActorId,
    botId,
  )
  await assert.rejects(
    async () => {
      await db
        .update(chatMembers)
        .set({ isDefaultResponder: true })
        .where(eq(chatMembers.actorId, otherBot))
    },
    (error: Error) => String(error.cause).includes('UNIQUE constraint failed'),
  )
  const body = '🛰️ @Mux check tests. @Specialist review. @Mux thanks.'
  const mention = (start: number, text: string, mentionedActorId: string) => ({
    startOffset: start,
    endOffset: start + text.length,
    mentionedActorId,
  })
  const mentions = [
    mention(body.indexOf('@Mux'), '@Mux', botId),
    mention(body.indexOf('@Specialist'), '@Specialist', otherBot),
    mention(body.lastIndexOf('@Mux'), '@Mux', botId),
  ]
  const count = (await db.select().from(messages)).length
  assert.equal(
    (
      await request('chat', 'POST', {
        message: body,
        mentions: [{ ...mentions[0], endOffset: mentions[0].endOffset + 1 }],
      })
    ).status,
    400,
  )
  assert.equal((await db.select().from(messages)).length, count)
  const explicit = await send(body, mentions)
  const wireSnapshot = machine.parse(await (await request('')).json())
  assert.deepEqual(
    new Set(wireSnapshot.chat?.typingBotIds),
    new Set([botId, otherBot]),
  )
  const currentRuns = await db.select().from(botRuns)
  const explicitRuns = currentRuns.filter(
    (run) => run.triggerMessageId === explicit,
  )
  assert.equal(explicitRuns.length, 2)
  const muxRun = explicitRuns.find((run) => run.botActorId === botId)
  assert.ok(muxRun)
  assert.ok(explicitRuns.some((run) => run.botActorId === otherBot))
  const steerId = await send('Steer Mux')
  assert.deepEqual(steers, [
    { chat: chatId, runId: muxRun.id, body: 'Steer Mux' },
  ])
  assert.equal(prompts.length, 3)
  assert.ok(prompts.slice(1).every((prompt) => prompt?.endsWith(body)))
  assert.notEqual(prompts[1], prompts[2])
  const persisted = await db
    .select()
    .from(messageMentions)
    .where(eq(messageMentions.messageId, explicit))
  assert.deepEqual(
    persisted.map(({ messageId, ...value }) => value),
    mentions,
  )
  releases.shift()?.()
  for (
    let i = 0;
    (await service.snapshot()).chat.typingBotIds.length === 2 && i < 20;
    i += 1
  )
    await setTimeout(5)
  assert.equal((await service.snapshot()).chat.typingBotIds.length, 1)
  releases.shift()?.()
  for (let i = 0; (await service.snapshot()).chat.pending && i < 20; i += 1)
    await setTimeout(5)
  const snapshot = await service.snapshot()
  assert.equal(snapshot.chat.pending, false)
  assert.deepEqual(snapshot.chat.typingBotIds, [])
  const replies = snapshot.chat.messages.filter(
    ({ role, replyToMessageId }) =>
      role === 'assistant' && replyToMessageId === explicit,
  )
  assert.equal(replies.length, 2)
  assert.deepEqual(
    new Set(replies.map((reply) => reply.authorActorId)),
    new Set([botId, otherBot]),
  )
  assert.equal(snapshot.chat.messages.at(-3)?.id, steerId)
  await centralDispatch.emit('chats.all.messageReceived', {
    chatId,
    messageId: replies[0].id,
  })
  assert.equal((await db.select().from(botRuns)).length, 3)

  const failureId = await send(failureBody, [
    mention(0, '@Mux', botId),
    mention(specialistOffset, '@Specialist', otherBot),
  ])
  const finishMux = releases.shift()
  assert.ok(finishMux)
  finishMux()
  for (let i = 0; (await service.snapshot()).chat.pending && i < 20; i += 1)
    await setTimeout(5)
  const results = await db
    .select()
    .from(botRuns)
    .where(eq(botRuns.triggerMessageId, failureId))
  const failed = results.find((run) => run.botActorId === otherBot)
  const finished = results.find((run) => run.botActorId === botId)
  assert.ok(failed)
  assert.ok(finished)
  assert.equal(failed.status, 'failed')
  assert.equal(failed.replyMessageId, null)
  assert.equal(finished.status, 'completed')
  assert.ok(finished.replyMessageId)
  const final = (await service.snapshot()).chat
  assert.equal(final.pending, false)
  assert.deepEqual(final.typingBotIds, [])
  assert.match(
    final.error,
    /^Specialist couldn’t reach its model.*check the model configuration/i,
  )
})
