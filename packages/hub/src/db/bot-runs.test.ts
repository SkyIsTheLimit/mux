import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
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

  const botDirectory = join(directory, 'bots', identity.botId)
  await mkdir(botDirectory, { recursive: true })
  const traceDb = new DatabaseSync(join(botDirectory, 'bot.db'))
  traceDb.exec(`
    CREATE TABLE mastra_ai_spans (
      traceId TEXT, runId TEXT, spanId TEXT, spanType TEXT, name TEXT,
      parentSpanId TEXT, startedAt TEXT, endedAt TEXT, entityName TEXT,
      attributes BLOB, error BLOB, model TEXT, provider TEXT
    );
    INSERT INTO mastra_ai_spans VALUES
      ('chatrun', 'chat-run', 'parent', 'model_generation', 'Model', NULL,
       '2026-12-04T17:36:12.000Z', '2026-12-04T17:36:12.500Z', 'Mux',
       jsonb('{"model":"gpt-6.2-sol","provider":"openai","instructions":"private instructions"}'),
       jsonb('{"message":"Your API key has expired. Create a new API key to continue.","details":{"headers":"private header"}}'), 'gpt-6.2-sol', 'openai'),
      ('chatrun', 'chat-run', 'child', 'tool_call', 'Call tool', 'parent',
       '2026-12-04T17:36:12.300Z', '2026-12-04T17:36:12.400Z', 'readTasks',
       jsonb('{"success":true,"arguments":{"private":"private argument"}}'), NULL, NULL, NULL),
      ('chatrun', 'other-run', 'unrelated', 'tool_call', 'Wrong run', 'parent',
       '2026-12-04T17:36:12.300Z', NULL, 'privateTool', NULL, NULL, NULL, NULL);
  `)
  traceDb.close()
  assert.deepEqual(
    await readBotRunActivity(db, identity.workspaceId, 'chat-run'),
    {
      trigger: 'chat_message',
      input: 'Hello',
      inputFromUser: true,
      reply: null,
      trace: [
        {
          id: 'parent',
          parentId: null,
          type: 'model_generation',
          name: 'Model',
          startedAt: '2026-12-04T17:36:12.000Z',
          endedAt: '2026-12-04T17:36:12.500Z',
          model: 'gpt-6.2-sol',
          provider: 'openai',
          tool: null,
          error: 'The model provider API key expired.',
        },
        {
          id: 'child',
          parentId: 'parent',
          type: 'tool_call',
          name: 'Call tool',
          startedAt: '2026-12-04T17:36:12.300Z',
          endedAt: '2026-12-04T17:36:12.400Z',
          model: null,
          provider: null,
          tool: 'readTasks',
          error: null,
        },
      ],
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
      trace: [],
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
