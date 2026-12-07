import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { workspaceBot } from '@mux/protocol'
import { builtInBotSkillIds } from '@mux/bot-runtime'
import { setupHub } from '../hub-config.server.ts'
import { createWorkspaceService } from '../orchestrator.server.ts'
import { workspaceApi } from '../workspace-api/index.ts'
import { readBotConfiguration } from './bot-runs.server.ts'
import { getHubDatabase } from './local.server.ts'
import {
  listWorkspaces,
  readWorkspace,
  workspaceRows,
} from './workspace.server.ts'

test('creates workspace bots from the API and scopes their settings to the workspace and bot', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'mux-create-bot-'))
  process.env.MUX_HUB_STATE = directory
  const owner = await setupHub({
    username: 'owner',
    password: 'password-fixture',
    name: 'Personal',
    description: '',
    port: 3010,
    origin: 'http://127.0.0.1:3010',
  })
  const db = await getHubDatabase()
  t.after(async () => {
    db.close()
    await rm(directory, { recursive: true, force: true })
  })
  const [workspace] = await listWorkspaces(db)
  const identity = await readWorkspace(db, workspace.id, owner.ownerActorId)
  assert.ok(identity)
  const outside = workspaceRows(db, owner.ownerActorId, 'Outside', '')
  await db.batch(outside.statements)

  const service = await createWorkspaceService(db, identity)
  t.after(() => service.dispose())
  const request = (path: string, method = 'GET', body?: object) =>
    workspaceApi.request(
      '/api/machine/' + path,
      {
        method,
        ...(body && {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
      },
      { service },
    )
  const create = async () => {
    const response = await request('bots', 'POST', {})
    assert.equal(response.status, 201)
    return workspaceBot.parse(await response.json())
  }

  const bot = await create()
  assert.equal(bot.name, 'New bot')
  assert.equal(bot.presetKey, null)
  const active = await service.snapshot()
  assert.ok(active.bots.some(({ id }) => id === bot.id))
  assert.equal(active.chats.length, 3)
  const individual = active.chats.find(({ botId }) => botId === bot.id)
  assert.ok(individual)
  assert.equal(individual.title, null)
  assert.equal(active.workspaceChatId, identity.chatId)
  assert.equal(
    (await readWorkspace(db, workspace.id, owner.ownerActorId, individual.id))
      ?.chatId,
    individual.id,
  )
  assert.equal(
    await readWorkspace(
      db,
      outside.workspaceId,
      owner.ownerActorId,
      individual.id,
    ),
    undefined,
  )
  assert.ok(active.chat.responders.bots.some(({ id }) => id === bot.id))
  assert.equal(active.chat.responders.defaultBotActorId, identity.botId)
  const ownConfig = await readBotConfiguration(db, workspace.id, bot.id)
  const muxConfig = await readBotConfiguration(db, workspace.id, identity.botId)
  assert.ok(ownConfig && muxConfig)
  assert.equal(ownConfig.configuration.version, 1)
  assert.equal(ownConfig.configuration.model, muxConfig.configuration.model)
  assert.deepEqual(ownConfig.configuration.toolIds, [])
  assert.deepEqual(ownConfig.configuration.skillIds, builtInBotSkillIds)

  const scoped = '?botId=' + bot.id
  assert.deepEqual(await (await request('bot/instructions' + scoped)).json(), {
    text: '',
  })
  assert.equal(
    (
      await request('bot/instructions' + scoped, 'PATCH', {
        text: 'You organize notes.',
      })
    ).status,
    204,
  )
  assert.equal(
    await readFile(join(directory, 'bots', bot.id, 'INSTRUCTIONS.md'), 'utf8'),
    'You organize notes.',
  )
  assert.equal(
    (
      await request('bot/profile' + scoped, 'PATCH', {
        name: 'Helper',
        title: 'Notes assistant',
      })
    ).status,
    200,
  )
  assert.deepEqual(await (await request('bot/profile' + scoped)).json(), {
    name: 'Helper',
    title: 'Notes assistant',
  })
  assert.deepEqual(await (await request('bot/profile')).json(), {
    name: 'Mux',
    title: '',
  })
  const customCatalog = await request('bot/skills' + scoped)
  assert.equal(customCatalog.status, 200)
  const { skills } = (await customCatalog.json()) as {
    skills: { id: string; source: string; enabled: boolean }[]
  }
  assert.deepEqual(
    skills
      .filter(({ source, enabled }) => source === 'builtin' && enabled)
      .map(({ id }) => id),
    builtInBotSkillIds,
  )
  assert.equal(
    (await request('bot/profile?botId=' + outside.botId)).status,
    404,
  )
  assert.equal(
    (await request('bot/instructions?botId=' + outside.botId)).status,
    404,
  )
  assert.equal((await request('bot/skills?botId=' + outside.botId)).status, 404)

  await service.setDefaultResponder(bot.id)
  const directIdentity = await readWorkspace(
    db,
    workspace.id,
    owner.ownerActorId,
    individual.id,
  )
  assert.ok(directIdentity)
  const direct = await createWorkspaceService(db, directIdentity)
  t.after(() => direct.dispose())
  const concurrent = await Promise.all([create(), direct.createBot()])
  assert.deepEqual(concurrent.map(({ name }) => name).sort(), [
    'New bot',
    'New bot 2',
  ])
  assert.equal((await service.responders()).defaultBotActorId, bot.id)
  await service.setDefaultResponder(null)
  await create()
  assert.equal((await service.responders()).defaultBotActorId, undefined)
})
