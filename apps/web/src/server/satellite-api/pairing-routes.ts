import { Hono } from 'hono'
import {
  claimSatelliteInvite,
  isInvite,
  readBearer,
} from '../satellite-pairing.server.ts'
import { installerResponse } from '../satellite-install.server.ts'

export const pairingRoutes = new Hono()
  .post('/api/satellite/pair', async (c) => {
    const code = readBearer(c.req.header('authorization'))
    if (!code || !(await isInvite(code))) return c.body(null, 401)
    if (Number(c.req.header('content-length')) > 4096) return c.body(null, 413)
    const body = await c.req.json().catch(() => null)
    const name = typeof body?.name === 'string' ? body.name.trim() : ''
    if (!name || name.length > 120)
      return c.json({ error: 'Enter a machine name.' }, 400)
    const machine = await claimSatelliteInvite(code, name)
    return machine
      ? c.json(machine, 200, { 'Cache-Control': 'no-store' })
      : c.body(null, 401)
  })
  .get('/api/satellite/install/:file', (c) =>
    installerResponse(c.req.raw, c.req.param('file')),
  )
