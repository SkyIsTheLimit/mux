import { Hono } from 'hono'
import { GatewayRejected } from '../gateway.server.ts'
import { botResponderRoutes } from './bot-responder-routes.ts'
import { createBotRoute } from './create-bot-route.ts'
import { botProfileRoutes } from './bot-profile-routes.ts'
import { botSkillsRoutes } from './bot-skills-routes.ts'
import { botInstructionsRoutes } from './bot-instructions-routes.ts'
import { activityRoutes } from './activity-routes.ts'
import { customWorkerRoutes } from './custom-worker-routes.ts'
import { chatRoutes } from './chat-routes.ts'
import { noCache } from './context.ts'
import type { WorkspaceApi } from './context.ts'
import { projectRoutes } from './project-routes.ts'
import { taskRoutes } from './task-routes.ts'

export function workspaceFailure(cause: unknown) {
  if (cause instanceof GatewayRejected)
    return Response.json({ error: cause.message }, { status: cause.status })
  console.error('Workspace request failed', cause)
  return Response.json(
    { error: 'The Hub could not complete that request.' },
    { status: 503 },
  )
}

export const workspaceApi = new Hono<WorkspaceApi>({ strict: false })
  .basePath('/api/machine')
  .onError(workspaceFailure)
  .notFound((c) => c.json({ error: 'Not found.' }, 404))
  .use('*', async (c, next) => {
    if (
      ['POST', 'PATCH'].includes(c.req.method) &&
      c.req.header('Content-Type')?.split(';')[0]?.trim() !== 'application/json'
    )
      return c.json({ error: 'Send a JSON request.' }, 415)
    await next()
  })
  .get('/', async (c) => c.json(await c.env.service.snapshot(), 200, noCache))
  .route('/', chatRoutes)
  .route('/', customWorkerRoutes)
  .route('/', botResponderRoutes)
  .route('/', createBotRoute)
  .route('/', botInstructionsRoutes)
  .route('/', botSkillsRoutes)
  .route('/', botProfileRoutes)
  .route('/', taskRoutes)
  .route('/', projectRoutes)
  .route('/', activityRoutes)
