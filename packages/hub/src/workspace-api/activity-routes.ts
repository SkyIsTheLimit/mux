import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import {
  control,
  maxPromptRequestBytes,
  projectId,
  runSessionFormat,
  runTranscriptOffset,
} from '@mux/protocol'
import { noCache } from './context.ts'
import type { WorkspaceApi } from './context.ts'

export const activityRoutes = new Hono<WorkspaceApi>()
  .get('/activity', async (c) =>
    c.json(await c.env.service.activity(), 200, noCache),
  )
  .get('/bot-runs/:id/activity', async (c) => {
    const id = projectId.safeParse(c.req.param('id'))
    if (!id.success) return c.notFound()
    const activity = await c.env.service.botRunActivity(id.data)
    return activity ? c.json(activity, 200, noCache) : c.notFound()
  })
  .get('/artifacts', async (c) =>
    c.json(await c.env.service.artifacts(), 200, noCache),
  )
  .get('/artifacts/:id', (c) => {
    const id = projectId.safeParse(c.req.param('id'))
    return id.success
      ? c.env.service.download(id.data, c.req.query('thumbnail') !== undefined)
      : c.notFound()
  })
  .get('/runs/:id', async (c) => {
    const id = projectId.safeParse(c.req.param('id'))
    if (!id.success) return c.notFound()
    const run = await c.env.service.run(id.data)
    return run ? c.json(run, 200, noCache) : c.body(null, 404)
  })
  .get('/runs/:id/models', async (c) => {
    const id = projectId.safeParse(c.req.param('id'))
    if (!id.success) return c.notFound()
    return c.json(await c.env.service.codingModels(id.data), 200, noCache)
  })
  .get('/runs/:id/session', async (c) => {
    const id = projectId.safeParse(c.req.param('id'))
    const offset = runTranscriptOffset.safeParse(c.req.query('offset') ?? 0)
    const format = runSessionFormat.safeParse(
      c.req.query('format') ?? 'transcript',
    )
    if (!id.success || !offset.success || !format.success) return c.notFound()
    const transcript = await c.env.service.runTranscript(
      id.data,
      offset.data,
      format.data,
    )
    return c.json(transcript ?? null, 200, noCache)
  })
  .post(
    '/runs/:id/control',
    bodyLimit({ maxSize: maxPromptRequestBytes }),
    async (c) => {
      const id = projectId.safeParse(c.req.param('id'))
      if (!id.success) return c.notFound()
      const input = control.safeParse(await c.req.json().catch(() => null))
      if (!input.success) return c.json({ error: 'Invalid run control.' }, 400)
      await c.env.service.control(id.data, input.data)
      return c.body(null, 204)
    },
  )
