import { Hono } from 'hono'
import { GatewayRejected } from '../gateway.server.ts'
import { plugins } from '../plugins/registry.ts'
import { executeCoreTool } from './execute-core-tool.ts'
import type { WorkspaceApi } from './context.ts'

export const pluginRoutes = new Hono<WorkspaceApi>().post(
  '/plugins/:pluginId/tools/:tool',
  async (c) => {
    // Only tools with a Web binding are exposed to the workspace UI.
    if (c.req.param('pluginId') !== 'core') return c.notFound()
    const plugin = plugins.getPlugin('mux-core')
    if (!plugin) return c.notFound()
    const args = await c.req.json().catch(() => null)
    const result = await executeCoreTool(
      plugin,
      c.req.param('tool'),
      args,
      c.env.service,
    )
    if (!result) throw new GatewayRejected('Tool not found.', 404)
    return result
  },
)
