import { queryOptions } from '@tanstack/react-query'
import { customWorkerCatalog } from '@mux/protocol'
import type { hubClientForWorkspace } from '@/lib/hub-client-for-workspace'

type Request = ReturnType<typeof hubClientForWorkspace>['request']

export const customWorkersKey = ['custom-workers'] as const

export function customWorkersQuery(request: Request) {
  return queryOptions({
    queryKey: customWorkersKey,
    queryFn: async ({ signal }) =>
      customWorkerCatalog.parse(
        await request('workers/custom', undefined, 'GET', signal),
      ),
    retry: false,
  })
}
