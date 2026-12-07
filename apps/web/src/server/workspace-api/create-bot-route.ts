import { Hono } from 'hono'
import { noCache } from './context.ts'
import type { WorkspaceApi } from './context.ts'

export const createBotRoute = new Hono<WorkspaceApi>().post(
  '/bots',
  async (c) => c.json(await c.env.service.createBot(), 201, noCache),
)
