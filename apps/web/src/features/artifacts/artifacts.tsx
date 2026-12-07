import { Artifacts as Gallery } from '@mux/core/artifacts/components'
import { artifact } from '@mux/protocol'
import { useQuery } from '@tanstack/react-query'
import { useWorkspaceRequest } from '@/features/shared/use-workspace-request'
import { artifactHref } from './artifact-href'

export function Artifacts() {
  const request = useWorkspaceRequest()
  const { data, error } = useQuery({
    queryKey: ['artifacts'],
    queryFn: async ({ signal }) =>
      artifact
        .array()
        .parse(await request('artifacts', undefined, 'GET', signal)),
    refetchInterval: 3000,
  })
  return <Gallery artifacts={data} error={error} artifactUrl={artifactHref} />
}
