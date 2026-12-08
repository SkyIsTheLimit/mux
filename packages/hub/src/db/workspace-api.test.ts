import assert from 'node:assert/strict'
import { test } from 'node:test'
import { workspaceApi } from '../workspace-api/index.ts'
import type { WorkspaceApi } from '../workspace-api/context.ts'

test('workspace API routes keep request validation and delegate to scoped services', async () => {
  const methods: string[] = []
  const mock = {
    snapshot: async () => ({ project: 'Fixture' }),
    submit: async (message: string) => {
      methods.push(message)
      return 'fixture-message'
    },
    folders: async () => {
      methods.push('list folders')
      return { path: '/tmp', parent: null, folders: [] }
    },
  }
  const env = {
    service: mock as unknown as WorkspaceApi['Bindings']['service'],
  }
  for (const path of ['/api/workspace', '/api/workspace/']) {
    const response = await workspaceApi.request(path, {}, env)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('Cache-Control'), 'no-store')
    assert.deepEqual(await response.json(), { project: 'Fixture' })
  }
  const untyped = await workspaceApi.request(
    '/api/workspace/chat',
    { method: 'POST' },
    env,
  )
  assert.equal(untyped.status, 415)
  const invalidFolder = await workspaceApi.request(
    '/api/workspace/folders?machineId=not-a-uuid',
    {},
    env,
  )
  assert.equal(invalidFolder.status, 400)
  const sent = await workspaceApi.request(
    '/api/workspace/chat',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Plan a release' }),
    },
    env,
  )
  assert.equal(sent.status, 202)
  assert.deepEqual(await sent.json(), { messageId: 'fixture-message' })
  assert.deepEqual(methods, ['Plan a release'])
})

test('the workspace API reads and saves Markdown instructions for its bot', async () => {
  let text = '# Original'
  const mock = {
    botInstructions: async () => text,
    saveBotInstructions: async (next: string) => {
      text = next
    },
  }
  const env = {
    service: mock as unknown as WorkspaceApi['Bindings']['service'],
  }
  const path = '/api/workspace/bot/instructions'
  const original = await workspaceApi.request(path, {}, env)
  assert.equal(original.headers.get('Cache-Control'), 'no-store')
  assert.deepEqual(await original.json(), { text })
  const save = (value: unknown) =>
    workspaceApi.request(
      path,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: value }),
      },
      env,
    )
  assert.equal((await save(null)).status, 400)
  assert.equal((await save('é'.repeat(32769))).status, 400)
  assert.equal(text, '# Original')
  assert.equal((await save('# Updated\n\nBe concise.\n')).status, 204)
  const updated = await workspaceApi.request(path, {}, env)
  assert.deepEqual(await updated.json(), { text: '# Updated\n\nBe concise.\n' })
})

test('workspace plugin calls only execute published Web task bindings', async () => {
  const id = '3c9558b8-3d3f-4562-b747-003811721235'
  const task = {
    title: 'Fixture task',
    description: 'A task for this workspace.',
  }
  const calls: unknown[] = []
  const service = {
    createTask: async (value: unknown) => {
      calls.push(['create', value])
      return id
    },
    edit: async (taskId: string, changes: unknown) => {
      calls.push(['edit', taskId, changes])
      return true
    },
    remove: async (taskId: string) => {
      calls.push(['delete', taskId])
      return 'deleted'
    },
  } as unknown as WorkspaceApi['Bindings']['service']
  const execute = (tool: string, value: unknown, plugin = 'core') =>
    workspaceApi.request(
      `/api/workspace/plugins/${plugin}/tools/${tool}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(value),
      },
      { service },
    )
  assert.equal((await execute('task_create', {})).status, 400)
  assert.equal((await execute('task_create', task, 'unknown')).status, 404)
  assert.equal(
    (await execute('sendMessage', { message: 'Not a Web binding' })).status,
    404,
  )
  assert.deepEqual(calls, [])
  const created = await execute('task_create', task)
  assert.equal(created.status, 201)
  assert.deepEqual(await created.json(), { id })
  assert.equal(
    (await execute('task_update', { taskId: id, changes: task })).status,
    204,
  )
  assert.equal((await execute('task_delete', { taskId: id })).status, 204)
  assert.deepEqual(calls, [
    ['create', task],
    ['edit', id, task],
    ['delete', id],
  ])
})
