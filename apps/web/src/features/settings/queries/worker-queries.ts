import { queryOptions } from '@tanstack/react-query'
import { customWorkerCatalog } from '@mux/protocol'
import { readWorkspaceResource } from '@/features/workspace/server/read-workspace-resource'

export function customWorkersQuery(workspaceKey: string) {
  return queryOptions({
    queryKey: ['custom-workers', workspaceKey],
    queryFn: async ({ signal }) =>
      customWorkerCatalog.parse(
        await readWorkspaceResource({
          data: { workspaceKey, resource: 'workers/custom' },
          signal,
        }),
      ),
    staleTime: 30_000,
    retry: false,
  })
}
