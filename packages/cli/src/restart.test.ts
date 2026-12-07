import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { test } from 'node:test'

test('restart reports a failed stop without attempting to start another service', async (t) => {
  const state = await mkdtemp(join(tmpdir(), 'mux-restart-'))
  const directory = join(state, 'hub')
  await mkdir(directory, { mode: 0o700 })
  const requests: Array<string | undefined> = []
  const control = createServer((req, res) => {
    requests.push(req.method)
    res.writeHead(500).end()
  })
  t.after(async () => {
    control.close()
    await once(control, 'close')
    await rm(state, { recursive: true, force: true })
  })
  control.listen(join(directory, 'control.sock'))
  await once(control, 'listening')

  const entry = fileURLToPath(new URL('./index.ts', import.meta.url))
  await assert.rejects(
    promisify(execFile)(process.execPath, [entry, 'hub', 'restart'], {
      env: { ...process.env, MUX_STATE_DIR: state },
      timeout: 3000,
    }),
    /Stop failed\. Check the Mux service log\./,
  )
  assert.deepEqual(requests, ['POST'])
})
