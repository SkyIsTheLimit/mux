import { Hono } from 'hono'
import { noCache } from './context.ts'
import type { WorkspaceApi } from './context.ts'

export const botSkillsRoutes = new Hono<WorkspaceApi>()
  .get('/bot/skills', async (c) =>
    c.json(
      { skills: await c.env.service.botSkills(c.req.query('botId')) },
      200,
      noCache,
    ),
  )
  .patch('/bot/skills', async (c) => {
    const payload: unknown = await c.req.json().catch(() => null)
    if (
      !payload ||
      typeof payload !== 'object' ||
      !('id' in payload) ||
      typeof payload.id !== 'string' ||
      !payload.id ||
      payload.id.length > 300 ||
      !('enabled' in payload) ||
      typeof payload.enabled !== 'boolean'
    )
      return c.json({ error: 'Choose a skill and whether it is enabled.' }, 400)
    await c.env.service.setBotSkill(
      payload.id,
      payload.enabled,
      c.req.query('botId'),
    )
    return c.body(null, 204, noCache)
  })
