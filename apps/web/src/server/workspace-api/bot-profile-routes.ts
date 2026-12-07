import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { noCache } from './context.ts'
import type { WorkspaceApi } from './context.ts'

export const botProfileRoutes = new Hono<WorkspaceApi>()
  .get('/bot/profile', async (c) => {
    const profile = await c.env.service.botProfile(c.req.query('botId'))
    return profile ? c.json(profile, 200, noCache) : c.notFound()
  })
  .patch('/bot/profile', bodyLimit({ maxSize: 4096 }), async (c) => {
    const input: unknown = await c.req.json().catch(() => null)
    if (
      !input ||
      typeof input !== 'object' ||
      !('name' in input) ||
      typeof input.name !== 'string' ||
      !('title' in input) ||
      typeof input.title !== 'string'
    )
      return c.json({ error: 'Enter a name and title.' }, 400)
    const name = input.name.trim()
    const title = input.title.trim()
    if (!name || name.length > 80 || title.length > 240)
      return c.json(
        {
          error:
            'Use a name of 1–80 characters and a title of up to 240 characters.',
        },
        400,
      )
    if (
      !(await c.env.service.saveBotProfile(
        { name, title },
        c.req.query('botId'),
      ))
    )
      return c.notFound()
    return c.json({ name, title }, 200, noCache)
  })
