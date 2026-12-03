import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { run } from '@mux/protocol'
import { reportSatelliteRun } from '../run-status.server.ts'
import {
  authenticateSatellite,
  readBearer,
} from '../satellite-pairing.server.ts'

export const runStatusRoutes = new Hono().patch(
  '/api/coding-runs/:runId',
  bodyLimit({ maxSize: 1024 * 1024 }),
  async (c) => {
    const machine = await authenticateSatellite(
      readBearer(c.req.header('authorization')),
    )
    if (!machine) return c.body(null, 401)
    const update = run.safeParse(await c.req.json().catch(() => null))
    if (
      !update.success ||
      update.data.id !== c.req.param('runId') ||
      update.data.status === 'queued'
    )
      return c.body(null, 400)
    return (await reportSatelliteRun(machine.id, update.data))
      ? c.body(null, 204)
      : c.body(null, 404)
  },
)
