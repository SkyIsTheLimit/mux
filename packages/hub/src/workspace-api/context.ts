import type { createWorkspaceService } from '../orchestrator.server.ts'

export type WorkspaceApi = {
  Bindings: { service: Awaited<ReturnType<typeof createWorkspaceService>> }
}

export const noCache = { 'Cache-Control': 'no-store' }
