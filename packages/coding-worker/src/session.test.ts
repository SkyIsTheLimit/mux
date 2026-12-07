/// <reference lib="es2024.promise" />
import assert from 'node:assert/strict'
import {
  mkdtemp,
  mkdir,
  readFile,
  readdir,
  rm,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import type { Run } from '@mux/protocol'

test(
  'native Pi sessions persist run IDs, scoped bash, queued controls, and cancellation',
  { timeout: 30000 },
  async (t) => {
    const root = await mkdtemp(join(tmpdir(), 'mux-pi-'))
    const agent = join(root, 'agent')
    const folder = join(root, 'worktree')
    const state = join(root, 'state')
    await Promise.all([mkdir(agent), mkdir(folder)])
    t.after(() => rm(root, { recursive: true, force: true }))
    const previous = process.env
    process.env = {
      PATH: previous.PATH,
      HOME: root,
      PI_OFFLINE: '1',
      PI_CODING_AGENT_DIR: agent,
      MUX_STATE_DIR: state,
    }
    t.after(() => {
      process.env = previous
    })
    await writeFile(
      join(agent, 'models.json'),
      JSON.stringify({
        providers: {
          fixture: {
            baseUrl: 'http://fixture.invalid/v1',
            api: 'openai-completions',
            apiKey: 'fixture',
            models: [{ id: 'local' }, { id: 'alternate' }],
          },
        },
      }),
    )
    await writeFile(
      join(folder, 'AGENTS.md'),
      'must-not-enter-the-model-context',
    )
    const { startPi, readPiSession, listCodingModels } = await import('./index.ts')
    const catalog = await listCodingModels(folder, crypto.randomUUID(), 'fixture/local:high')
    assert.equal(catalog.defaultModel, 'fixture/local')
    assert.ok(catalog.models.some(({ id }) => id === 'fixture/alternate'))
    await writeFile(
      join(agent, 'settings.json'),
      JSON.stringify({ defaultProvider: 'fixture', defaultModel: 'alternate' }),
    )
    const withSettings = await listCodingModels(folder, crypto.randomUUID())
    assert.equal(withSettings.defaultModel, 'fixture/alternate')
    const first = Promise.withResolvers<void>()
    const release = Promise.withResolvers<void>()
    const cancelling = Promise.withResolvers<void>()
    let stopTest = false
    let searchUsed = false
    const searchQueries: string[] = []
    const requests: string[] = []
    t.mock.method(
      globalThis,
      'fetch',
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const req = new Request(input, init)
        assert.equal(new URL(req.url).hostname, 'fixture.invalid')
        const body = await req.text()
        requests.push(body)
        if (stopTest) {
          cancelling.resolve()
          await new Promise((_, reject) =>
            req.signal.addEventListener(
              'abort',
              () => reject(req.signal.reason),
              { once: true },
            ),
          )
        }
        const useTool = requests.length === 1
        if (useTool) {
          first.resolve()
          await release.promise
        }
        const useSearch = !searchUsed && body.includes('Continue the fixture')
        if (useSearch) {
          searchUsed = true
          assert.ok(JSON.parse(body).tools.some(({ function: tool }: { function: { name: string } }) => tool.name === 'searchWeb'))
        }
        const delta = useSearch
          ? {
              role: 'assistant',
              tool_calls: [{ index: 0, id: 'call_search', type: 'function', function: {
                name: 'searchWeb', arguments: JSON.stringify({ query: ' Node.js streams ' }),
              } }],
            }
          : useTool
          ? {
              role: 'assistant',
              tool_calls: [
                {
                  index: 0,
                  id: 'call_test',
                  type: 'function',
                  function: {
                    name: 'bash',
                    arguments: JSON.stringify({
                      command:
                        'printf %s "$MUX_ARTIFACT_URL" > publication-url.txt',
                    }),
                  },
                },
              ],
            }
          : { role: 'assistant', content: 'Finished fixture' }
        const chunk = (content: object, reason: string | null) =>
          'data: ' +
          JSON.stringify({
            id: 'chatcmpl-fixture',
            object: 'chat.completion.chunk',
            model: 'local',
            created: 1,
            choices: [{ index: 0, delta: content, finish_reason: reason }],
          }) +
          '\n\n'
        return new Response(
          chunk(delta, null) +
            chunk({}, useTool || useSearch ? 'tool_calls' : 'stop') +
            'data: [DONE]\n\n',
          { headers: { 'Content-Type': 'text/event-stream' } },
        )
      },
    )
    const newRun = (): Run => ({
      id: crypto.randomUUID(),
      prompt: 'Run the fixture',
      status: 'running',
      result: '',
      events: [],
    })
    const run = newRun()
    const done = Promise.withResolvers<void>()
    const artifactUrl = 'http://127.0.0.1:4040/runs/' + run.id + '/artifacts'
    const send = startPi({
      folder,
      model: 'fixture/local',
      run,
      artifactUrl,
      onFinish: () => done.resolve(),
    })
    await Promise.race([first.promise, done.promise])
    assert.equal(run.status, 'running', run.result)
    send({ action: 'steer', message: 'First steering message' })
    send({ action: 'followUp', message: 'Second queued message' })
    await delay(0)
    release.resolve()
    await done.promise
    assert.equal(run.status, 'completed', run.result)
    assert.equal(
      await readFile(join(folder, 'publication-url.txt'), 'utf8'),
      artifactUrl,
    )
    assert.ok(requests.length >= 2)
    assert.ok(!requests.join('').includes('must-not-enter-the-model-context'))
    assert.ok(requests.at(-1)?.includes('Second queued message'))
    const sessions = join(state, 'sessions')
    const [file] = await readdir(sessions)
    assert.ok(file.endsWith(run.id + '.jsonl'))
    const entries = (await readFile(join(sessions, file), 'utf8'))
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line))
    assert.equal(entries[0].type, 'session')
    assert.equal(entries[0].id, run.id)
    assert.equal(entries[0].cwd, folder)
    for (const text of [
      'Run the fixture',
      'First steering message',
      'Second queued message',
      'Finished fixture',
    ])
      assert.ok(JSON.stringify(entries).includes(text))
    const transcript = await readPiSession(folder, run.id, 0)
    assert.ok(transcript)
    assert.ok(
      transcript.entries.some(
        (entry) =>
          entry.kind === 'user' && entry.text.includes('Run the fixture'),
      ),
    )
    assert.ok(
      transcript.entries.some(
        (entry) =>
          entry.kind === 'assistant' && entry.text.includes('Finished fixture'),
      ),
    )
    assert.ok(transcript.entries.some((entry) => entry.kind === 'tool-call'))
    assert.ok(transcript.entries.some((entry) => entry.kind === 'tool-result'))
    assert.equal(await readPiSession(root, run.id, 0), undefined)
    const forContinuation = await listCodingModels(folder, run.id)
    assert.equal(forContinuation.defaultModel, 'fixture/local')
    const continued = { ...run, status: 'running' as const, result: '' }
    const continuedDone = Promise.withResolvers<void>()
    startPi({
      folder,
      run: continued,
      continuation: {
        id: crypto.randomUUID(),
        previousId: null,
        requestedAt: Date.now(),
        message: 'Resume using the default',
      },
      onFinish: () => continuedDone.resolve(),
    })
    await continuedDone.promise
    assert.equal(continued.status, 'completed', continued.result)
    assert.equal(JSON.parse(requests.at(-1) ?? '{}').model, 'local')
    const resumed = { ...run, status: 'running' as const, result: '' }
    const resumedDone = Promise.withResolvers<void>()
    startPi({
      folder,
      model: 'fixture/local',
      run: resumed,
      async searchWeb(query) {
        searchQueries.push(query)
        return [{ title: 'Node.js streams', url: 'https://nodejs.org/api/stream.html', snippet: 'Official API docs' }]
      },
      continuation: {
        id: crypto.randomUUID(),
        previousId: null,
        requestedAt: Date.now(),
        message: 'Continue the fixture',
        model: 'fixture/alternate',
      },
      onFinish: () => resumedDone.resolve(),
    })
    await resumedDone.promise
    assert.equal(resumed.status, 'completed', resumed.result)
    assert.deepEqual(searchQueries, ['Node.js streams'])
    assert.ok(requests.at(-1)?.includes('https://nodejs.org/api/stream.html'))
    assert.deepEqual(await readdir(sessions), [file])
    assert.ok(requests.at(-1)?.includes('Run the fixture'))
    assert.ok(requests.at(-1)?.includes('Continue the fixture'))
    assert.equal(JSON.parse(requests.at(-1) ?? '{}').model, 'alternate')
    const resumedTranscript = await readPiSession(folder, run.id, 0)
    assert.ok(
      resumedTranscript?.entries.some(
        (entry) =>
          entry.kind === 'user' && entry.text === 'Continue the fixture',
      ),
    )
    stopTest = true
    const second = newRun()
    const stopped = Promise.withResolvers<void>()
    const stop = startPi({
      folder,
      model: 'fixture/local',
      run: second,
      onFinish: () => stopped.resolve(),
    })
    await Promise.race([cancelling.promise, stopped.promise])
    stop({ action: 'stop' })
    await stopped.promise
    assert.equal(second.status, 'stopped', second.result)
    assert.equal((await readdir(sessions)).length, 2)
  },
)
