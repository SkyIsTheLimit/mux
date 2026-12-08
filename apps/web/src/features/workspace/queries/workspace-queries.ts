import { readWorkspaceResource } from '@/features/workspace/server/read-workspace-resource'
import { queryOptions } from '@tanstack/react-query'
import { artifact, machine, session } from '@mux/protocol'
import { loadWorkspace } from '../server/load-machine'
import type { hubClientForWorkspace } from '@/lib/hub-client-for-workspace'

export const machineKey = (workspaceKey: string) =>
  ['machine', workspaceKey] as const

export const workspaceQuery = queryOptions({
  queryKey: ['workspace'] as const,
  queryFn: async ({ client }) => {
    const { snapshot, ...workspace } = await loadWorkspace()
    client.setQueryData(machineKey(workspace.workspaceKey), snapshot)
    return workspace
  },
  staleTime: Infinity,
  retry: false,
})

export function machineQuery({ workspaceKey, request }: ReturnType<typeof hubClientForWorkspace>) {
  return queryOptions({
    queryKey: machineKey(workspaceKey),
    queryFn: async ({ signal }) =>
      machine.parse(await request('', undefined, 'GET', signal)),
    staleTime: 1500,
    retry: false,
  })
}

export function activityQuery(workspaceKey: string) {
  return queryOptions({
    queryKey: ['activity', workspaceKey],
    queryFn: async ({ signal }) =>
      session.array().parse(
        await readWorkspaceResource({
          data: { workspaceKey, resource: 'activity' },
          signal,
        }),
      ),
    staleTime: 3000,
    refetchInterval: 3000,
  })
}

export function artifactsQuery(workspaceKey: string) {
  return queryOptions({
    queryKey: ['artifacts', workspaceKey],
    queryFn: async ({ signal }) =>
      artifact.array().parse(
        await readWorkspaceResource({
          data: { workspaceKey, resource: 'artifacts' },
          signal,
        }),
      ),
    staleTime: 3000,
    refetchInterval: 3000,
  })
}
