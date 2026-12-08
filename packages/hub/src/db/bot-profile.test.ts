import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { eq } from 'drizzle-orm'
import { setupHub } from '../hub-config.server.ts'
import { createWorkspaceService } from '../orchestrator.server.ts'
import { workspaceApi } from '../workspace-api/index.ts'
import { getHubDatabase } from './local.server.ts'
import { actors } from './schema/schema.ts'
import { listWorkspaces, readWorkspace } from './workspace.server.ts'

test('bot profile saves its name and title and keeps the chat display name in sync', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'mux-bot-profile-'))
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
  const service = await createWorkspaceService(db, identity)
  t.after(() => service.dispose())
  const request = (profile?: { name: string; title: string }) =>
    workspaceApi.request(
      '/api/workspace/bot/profile',
      profile && {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profile),
      },
      { service },
    )

  assert.deepEqual(await (await request()).json(), { name: 'Mux', title: '' })
  assert.equal((await request({ name: ' ', title: '' })).status, 400)
  const saved = await request({ name: '  Scout ', title: 'Project assistant' })
  assert.equal(saved.status, 200)
  assert.deepEqual(await saved.json(), {
    name: 'Scout',
    title: 'Project assistant',
  })
  assert.deepEqual(await (await request()).json(), {
    name: 'Scout',
    title: 'Project assistant',
  })
  assert.equal(
    (await db.select().from(actors).where(eq(actors.id, identity.botId)).get())
      ?.displayName,
    'Scout',
  )
})
