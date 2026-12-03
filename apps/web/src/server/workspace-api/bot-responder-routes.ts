import { Hono } from 'hono'
import { noCache } from './context.ts'
import type { WorkspaceApi } from './context.ts'

const isId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-z0-9_-]{1,128}$/i.test(value)

export const botResponderRoutes = new Hono<WorkspaceApi>()
  .get('/chat/responders', async (c) =>
    c.json(await c.env.service.responders(), 200, noCache),
  )
  .patch('/chat/responders', async (c) => {
    const body = await c.req.json().catch(() => null)
    const botId: unknown = body?.botActorId
    if (botId !== null && !isId(botId))
      return c.json({ error: 'Choose a valid chat bot or no default.' }, 400)
    await c.env.service.setDefaultResponder(botId)
    return c.body(null, 204, noCache)
  })
  .post('/chat/ask', async (c) => {
    const body = await c.req.json().catch(() => null)
    const botId: unknown = body?.botActorId
    const messageId: unknown = body?.messageId
    if (!isId(botId) || !isId(messageId))
      return c.json({ error: 'Choose a saved message and chat bot.' }, 400)
    await c.env.service.askBot(botId, messageId)
    return c.json({ messageId }, 202, noCache)
  })
