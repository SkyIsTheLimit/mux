import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { setupHub } from '../hub-config.server.ts'
import {
  claimSatelliteInvite,
  createInvite,
} from '../satellite-pairing.server.ts'
import { satelliteApi } from '../satellite-api/index.ts'
import { getHubDatabase } from './local.server.ts'

test('the paired Satellite route searches SearXNG with bounded public results', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'mux-search-'))
  process.env.MUX_HUB_STATE = directory
  const db = await getHubDatabase()
  t.after(async () => {
    db.close()
    await rm(directory, { recursive: true, force: true })
  })
  await setupHub({
    username: 'owner',
    password: 'password-fixture',
    name: 'Search test',
    description: '',
    port: 3010,
    origin: 'http://127.0.0.1:3010',
  })
  const satellite = await claimSatelliteInvite(await createInvite(), 'Fixture')
  assert.ok(satellite)
  const request = (query: string, token?: string) =>
    satelliteApi.request('/api/satellite/search/web', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token && { Authorization: 'Bearer ' + token }),
      },
      body: JSON.stringify({ query }),
    })

  delete process.env.MUX_SEARXNG_URL
  assert.equal((await request('node streams')).status, 401)
  assert.equal((await request(' ', satellite.token)).status, 400)
  assert.equal((await request('node streams', satellite.token)).status, 503)

  process.env.MUX_SEARXNG_URL = 'http://127.0.0.1:8888/searx/'
  const fetch = t.mock.method(globalThis, 'fetch', (url: URL) => {
    assert.equal(
      url.toString(),
      'http://127.0.0.1:8888/searx/search?q=node+streams&format=json',
    )
    const valid = [
      {
        title: '  Node streams ',
        url: 'https://nodejs.org/api/stream.html',
        content: 'Streams',
      },
    ]
    return Promise.resolve(
      Response.json({
        results: [
          { title: 'Unsafe', url: 'javascript:alert(1)' },
          ...valid,
          ...valid,
          ...Array.from({ length: 6 }, (_, i) => ({
            title: 'More',
            url: 'https://example.com/' + i,
          })),
        ],
      }),
    )
  })
  assert.equal((await request('node streams', '0'.repeat(43))).status, 401)
  assert.equal(fetch.mock.callCount(), 0)
  const response = await request(' node streams ', satellite.token)
  assert.equal(response.status, 200)
  const { results } = await response.json()
  assert.equal(results.length, 5)
  assert.deepEqual(results[0], {
    title: 'Node streams',
    url: 'https://nodejs.org/api/stream.html',
    snippet: 'Streams',
  })
  assert.equal(
    results.filter((r: { title: string }) => r.title === 'Node streams').length,
    1,
  )

  fetch.mock.mockImplementation(() =>
    Promise.resolve(new Response(null, { status: 429 })),
  )
  assert.equal((await request('node streams', satellite.token)).status, 502)
})
