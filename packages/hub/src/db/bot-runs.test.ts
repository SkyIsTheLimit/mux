import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { eq } from 'drizzle-orm'
import { setupHub } from '../hub-config.server.ts'
import { readActivity, readBotRunActivity } from './activity.server.ts'
import { startBotRun } from './bot-runs.server.ts'
import { createChatMessages } from './chat-messages.server.ts'
import { getHubDatabase } from './local.server.ts'
import { botConfigurations, botRuns } from './schema/schema.ts'
import { listWorkspaces, readWorkspace } from './workspace.server.ts'

test('bot runs pin configurations and non-chat runs survive clearing chat', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'mux-bot-runs-'))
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
  const chat = createChatMessages(db, identity)
  const messageId = await chat.sendHuman('Hello')

  const chatRun = await startBotRun(
    db,
    identity.workspaceId,
    identity.botId,
    'chat-run',
    {
      kind: 'chat_message',
      messageId,
    },
  )
  await db.insert(botConfigurations).values({
    ...chatRun,
    version: 2,
    toolIds: [] as string[],
  })
  const manualRun = await startBotRun(
    db,
    identity.workspaceId,
    identity.botId,
    'manual-run',
    {
      kind: 'manual',
    },
  )
  assert.equal(manualRun.version, 2)
  const persistedChat = await db
    .select()
    .from(botRuns)
    .where(eq(botRuns.id, 'chat-run'))
    .get()
  assert.equal(persistedChat?.configurationVersion, 1)

  const activity = await readActivity(db, identity)
  assert.equal(
    activity.find(({ id }) => id === 'chat-run')?.titleFromUserMessage,
    true,
  )
  assert.equal(
    activity.find(({ id }) => id === 'manual-run')?.titleFromUserMessage,
    false,
  )

  assert.deepEqual(
    await readBotRunActivity(db, identity.workspaceId, 'chat-run'),
    {
      trigger: 'chat_message',
      input: 'Hello',
      inputFromUser: true,
      reply: null,
    },
  )
  assert.equal(
    await readBotRunActivity(db, crypto.randomUUID(), 'chat-run'),
    undefined,
  )

  await db
    .update(botRuns)
    .set({ replyMessageId: await chat.sendBot('An optional chat reply') })
    .where(eq(botRuns.id, 'manual-run'))
  assert.deepEqual(
    await readBotRunActivity(db, identity.workspaceId, 'manual-run'),
    {
      trigger: 'manual',
      input: null,
      inputFromUser: false,
      reply: 'An optional chat reply',
    },
  )
  await chat.clear()
  const [persistedManual] = await db.select().from(botRuns)
  assert.equal(persistedManual.id, 'manual-run')
  assert.equal(persistedManual.triggerMessageId, null)
  assert.equal(persistedManual.replyMessageId, null)
  assert.deepEqual(
    (await readActivity(db, identity)).map(({ id, title }) => ({ id, title })),
    [{ id: 'manual-run', title: 'Bot run · manual' }],
  )
})
