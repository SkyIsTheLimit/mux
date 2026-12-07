import { Hono } from 'hono'
import { noCache } from './context.ts'
import type { WorkspaceApi } from './context.ts'

export const botInstructionsRoutes = new Hono<WorkspaceApi>()
  .get('/bot/instructions', async (c) =>
    c.json(
      { text: await c.env.service.botInstructions(c.req.query('botId')) },
      200,
      noCache,
    ),
  )
  .patch('/bot/instructions', async (c) => {
    const payload: unknown = await c.req.json().catch(() => null)
    const text =
      payload && typeof payload === 'object' && 'text' in payload
        ? payload.text
        : undefined
    if (typeof text !== 'string' || Buffer.byteLength(text, 'utf8') > 65536)
      return c.json({ error: 'Use a Markdown file no larger than 64 KB.' }, 400)
    await c.env.service.saveBotInstructions(text, c.req.query('botId'))
    return c.body(null, 204, noCache)
  })
