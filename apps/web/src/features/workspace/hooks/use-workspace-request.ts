import { getRouteApi } from '@tanstack/react-router'
import { hubClientForWorkspace } from '@/lib/hub-client-for-workspace'

export function useWorkspaceRequest() {
  const data = getRouteApi('/').useLoaderData()
  const workspaceKey = data.status === 200 ? data.workspaceKey : 'local'
  return hubClientForWorkspace(workspaceKey).request
}
