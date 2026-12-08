import { getRouteApi } from '@tanstack/react-router'
import { hubClientForWorkspace } from '@/lib/hub-client-for-workspace'

const route = getRouteApi('/_authenticated/')

export function useWorkspaceRequest() {
  return hubClientForWorkspace(route.useLoaderData().workspaceKey).request
}
