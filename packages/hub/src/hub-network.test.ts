import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  readHubNetwork,
  resolveHubNetwork,
  saveHubNetwork,
} from './hub-network.ts'

test('installed and development defaults keep Web and Hub separate', () => {
  assert.deepEqual(resolveHubNetwork({}), {
    webUrl: 'http://127.0.0.1:3000',
    webPort: 3000,
    hubUrl: 'http://127.0.0.1:3001',
    hubPort: 3001,
  })
  assert.equal(resolveHubNetwork({}, undefined, 5173).hubPort, 5174)
  assert.throws(
    () => resolveHubNetwork({ webPort: 4000, hubPort: 4000 }),
    /different ports/,
  )
})

test('advertised HTTPS URLs can differ from their local listeners', () => {
  const directory = mkdtempSync(join(tmpdir(), 'mux-network-'))
  try {
    const legacy = { origin: 'http://127.0.0.1:3000', port: 3000 }
    const original = readHubNetwork(directory, legacy)
    assert.equal(original.hubUrl, 'http://127.0.0.1:3001')
    const updated = resolveHubNetwork(
      {
        webUrl: 'https://mux.example',
        hubUrl: 'https://satellites.example',
        hubPort: 5001,
      },
      original,
    )
    saveHubNetwork(directory, updated)
    assert.deepEqual(readHubNetwork(directory, legacy), updated)
    assert.equal(
      resolveHubNetwork({ hubPort: 6001 }, updated).hubUrl,
      updated.hubUrl,
    )
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
