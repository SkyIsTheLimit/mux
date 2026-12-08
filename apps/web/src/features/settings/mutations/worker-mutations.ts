import { mutationOptions } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { customWorkerEntry } from '@mux/protocol'
import type { CustomWorkerTarget } from '@mux/protocol'
import { customWorkersQuery } from '../queries/worker-queries'
import type { hubClientForWorkspace } from '@/lib/hub-client-for-workspace'

type Request = ReturnType<typeof hubClientForWorkspace>['request']

export function createWorkerMutation(
  request: Request,
  client: QueryClient,
  workspaceKey: string,
  onCreated: () => void,
) {
  return mutationOptions({
    mutationFn: async (worker: CustomWorkerTarget) =>
      customWorkerEntry.parse(await request('workers/custom', worker)),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: customWorkersQuery(workspaceKey).queryKey })
      onCreated()
    },
  })
}
