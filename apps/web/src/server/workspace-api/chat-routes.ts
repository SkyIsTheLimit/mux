import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import {
  maxPromptRequestBytes,
  messageMentions,
  projectLink,
  prompt,
} from '@mux/protocol'
import type { WorkspaceApi } from './context.ts'

export const chatRoutes = new Hono<WorkspaceApi>()
  .post('/chat', bodyLimit({ maxSize: maxPromptRequestBytes }), async (c) => {
    const body = await c.req.json().catch(() => null)
    const input = prompt.safeParse(body)
    if (!input.success)
      return c.json(
        {
          error:
            'Enter up to 8,000 characters or attach up to 8 images totaling 4 MiB.',
        },
        400,
      )
    const project = projectLink.optional().safeParse(body?.project)
    if (!project.success)
      return c.json({ error: 'Choose a valid project and worktree.' }, 400)
    const mentions = messageMentions.optional().safeParse(body?.mentions)
    if (!mentions.success)
      return c.json({ error: 'Choose valid chat mentions.' }, 400)
    const messageId = await c.env.service.submit(
      input.data.message,
      project.data,
      mentions.data,
      input.data.attachments,
    )
    return c.json({ messageId }, 202)
  })
  .delete('/chat', async (c) => {
    await c.env.service.clearChat()
    return c.body(null, 204)
  })
