import { customWorkerTarget } from '@mux/protocol'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { noCache } from './context.ts'
import type { WorkspaceApi } from './context.ts'

export const customWorkerRoutes = new Hono<WorkspaceApi>()
  .get('/workers/custom', async (c) =>
    c.json(await c.env.service.customWorkers.list(), 200, noCache),
  )
  .post('/workers/custom', bodyLimit({ maxSize: 100_000 }), async (c) => {
    const input = customWorkerTarget.safeParse(
      await c.req.json().catch(() => null),
    )
    if (!input.success)
      return c.json({ error: 'Enter a name and choose a Satellite.' }, 400)
    return c.json(
      await c.env.service.customWorkers.create(input.data),
      201,
      noCache,
    )
  })
