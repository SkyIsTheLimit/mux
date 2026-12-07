import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { builtInBotSkillIds } from '@mux/bot-runtime'
import { setupHub } from '../hub-config.server.ts'
import { createWorkspaceService } from '../orchestrator.server.ts'
import { workspaceApi } from '../workspace-api/index.ts'
import { getHubDatabase } from './local.server.ts'
import { botConfigurations } from './schema/schema.ts'
import { listWorkspaces, readWorkspace } from './workspace.server.ts'

test('skill selections create new configuration revisions through the Workspace API', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'mux-workspace-skills-'))
  process.env.MUX_HUB_STATE = join(directory, 'hub')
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
  const shared = join(directory, 'skills', 'review')
  await mkdir(shared, { recursive: true })
  await writeFile(join(shared, 'SKILL.md'), '# Review carefully')
  const service = await createWorkspaceService(db, identity, async () => ({
    message: 'OK',
  }))
  t.after(() => service.dispose())
  const directChat = (await service.snapshot()).chats.find(
    ({ botId }) => botId === identity.botId,
  )
  assert.ok(directChat)
  const directIdentity = await readWorkspace(
    db,
    workspace.id,
    owner.ownerActorId,
    directChat.id,
  )
  assert.ok(directIdentity)
  const direct = await createWorkspaceService(db, directIdentity)
  t.after(() => direct.dispose())
  const research = join(directory, 'skills', 'research')
  await mkdir(research, { recursive: true })
  await writeFile(join(research, 'SKILL.md'), '# Research carefully')
  const request = (body?: { id: string; enabled: boolean }) =>
    workspaceApi.request(
      '/api/machine/bot/skills',
      body && {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
      { service },
    )

  const catalog = await request()
  assert.equal(catalog.status, 200)
  const { skills } = (await catalog.json()) as {
    skills: Array<{ id: string; enabled: boolean; source: string }>
  }
  assert.equal(
    skills.filter(({ source, enabled }) => source === 'builtin' && enabled)
      .length,
    3,
  )
  assert.equal(skills.find(({ id }) => id === 'shared:review')?.enabled, false)
  assert.equal(
    (await request({ id: 'builtin:mux/manage-tasks', enabled: false })).status,
    409,
  )
  assert.equal((await request({ id: 'bot:review', enabled: true })).status, 404)
  const toggle = { id: 'shared:review', enabled: true }
  assert.equal((await request(toggle)).status, 204)
  assert.equal((await request(toggle)).status, 204)
  const [disabled] = await Promise.all([
    request({ ...toggle, enabled: false }),
    direct.setBotSkill('shared:research', true),
  ])
  assert.equal(disabled.status, 204)
  const revisions = await db
    .select()
    .from(botConfigurations)
    .orderBy(botConfigurations.version)
  assert.deepEqual(
    revisions.map(({ version }) => version),
    [1, 2, 3, 4],
  )
  assert.deepEqual(revisions[1].skillIds, [
    ...builtInBotSkillIds,
    'shared:review',
  ])
  assert.deepEqual(revisions[3].skillIds, [
    ...builtInBotSkillIds,
    'shared:research',
  ])
})
