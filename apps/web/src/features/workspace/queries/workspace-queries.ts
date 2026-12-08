import { queryOptions } from '@tanstack/react-query'
import { artifact, machine, session } from '@mux/protocol'
import type { Machine } from '@mux/protocol'
import type { hubClientForWorkspace } from '@/lib/hub-client-for-workspace'

type Request = ReturnType<typeof hubClientForWorkspace>['request']

export const machineQueryKey = ['machine'] as const

export function machineQuery(request: Request, initialConnection?: Machine) {
  return queryOptions({
    queryKey: machineQueryKey,
    queryFn: async ({ signal }) =>
      machine.parse(await request('', undefined, 'GET', signal)),
    initialData: initialConnection,
    retry: false,
    staleTime: 1500,
    refetchInterval: 1500,
  })
}

export function activityQuery(request: Request) {
  return queryOptions({
    queryKey: ['activity'],
    queryFn: async ({ signal }) =>
      session
        .array()
        .parse(await request('activity', undefined, 'GET', signal)),
    refetchInterval: 3000,
  })
}

export function artifactsQuery(request: Request) {
  return queryOptions({
    queryKey: ['artifacts'],
    queryFn: async ({ signal }) =>
      artifact
        .array()
        .parse(await request('artifacts', undefined, 'GET', signal)),
    refetchInterval: 3000,
  })
}
