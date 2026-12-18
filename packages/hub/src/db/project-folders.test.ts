import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { gatewayClient } from '../gateway.server.ts'
import { setupHub } from '../hub-config.server.ts'
import { createMachineProjects } from '../machine-projects.server.ts'
import { workspaceApi } from '../workspace-api/index.ts'
import type { WorkspaceApi } from '../workspace-api/context.ts'
import { getHubDatabase } from './local.server.ts'
import { machines, localFolders } from './schema/schema.ts'
import { listWorkspaces } from './workspace.server.ts'

test('folder actions require the chosen online Satellite and only Add persists', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'mux-projects-'))
  process.env.MUX_HUB_STATE = directory
  const db = await getHubDatabase()
  t.after(async () => {
    db.close()
    await rm(directory, { recursive: true, force: true })
  })
  await setupHub({
    username: 'owner',
    password: crypto.randomUUID(),
    name: 'Workspace',
    description: '',
    origin: 'http://127.0.0.1:3020',
    port: 3020,
  })
  const [workspace] = await listWorkspaces(db)
  const [a, b, offline] = ['A', 'B', 'Offline'].map((name) => ({
    id: crypto.randomUUID(),
    name,
  }))
  await db.insert(machines).values([a, b, offline])
  const path = '/same'
  const calls: unknown[] = []
  const clients = new Map<string, ReturnType<typeof gatewayClient>>(
    [a, b].map(({ id, name }) => [
      id,
      gatewayClient(async (route, body) => {
        calls.push([name, route, body])
        if (route.startsWith('/folders?'))
          return { path, parent: '/', folders: [] }
        if (route === '/folders') return { name: 'child', path: '/same/child' }
        assert.equal(route, '/projects')
        return {
          name,
          project: 'same',
          rootPath: path,
          worktreePaths: [path],
          runs: [],
        }
      }),
    ]),
  )
  const service = createMachineProjects(db, workspace.id, (id) =>
    clients.get(id),
  )
  const env = {
    service: service as unknown as WorkspaceApi['Bindings']['service'],
  }
  const send = (route: string, body?: object) =>
    workspaceApi.request(
      '/api/workspace/' + route,
      body
        ? {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          }
        : {},
      env,
    )
  for (const machineId of [undefined, offline.id, crypto.randomUUID()]) {
    const status = machineId ? 409 : 400
    assert.equal(
      (await send('folders' + (machineId ? '?machineId=' + machineId : '')))
        .status,
      status,
    )
    assert.equal(
      (await send('folders', { machineId, path, name: 'child' })).status,
      status,
    )
    assert.equal((await send('projects', { machineId, path })).status, status)
  }
  assert.equal(
    (await send('folders', { machineId: a.id, path, name: '../child' })).status,
    400,
  )
  assert.deepEqual(calls, [])
  for (const { id, name } of [a, b]) {
    assert.equal((await send('folders?path=/same&machineId=' + id)).status, 200)
    assert.equal(
      (await send('folders', { machineId: id, path, name: 'child' })).status,
      201,
    )
    assert.deepEqual(calls.splice(0), [
      [name, '/folders?path=%2Fsame', undefined],
      [name, '/folders', { path, name: 'child' }],
    ])
  }
  assert.deepEqual(await db.select().from(localFolders), [])
  for (const { id, name } of [a, b]) {
    assert.equal((await send('projects', { machineId: id, path })).status, 204)
    assert.deepEqual(calls.splice(0), [[name, '/projects', { path }]])
    assert.equal((await service.selected())?.machine.id, id)
  }
  const rows = await db.select().from(localFolders)
  assert.deepEqual(
    rows.map((row) => [row.machineId, row.localPath]),
    [
      [a.id, path],
      [b.id, path],
    ],
  )
  assert.notEqual(rows[0].projectId, rows[1].projectId)
})
