import { artifactsQuery } from '../../queries/workspace-queries'
import { Artifacts as Gallery } from '@mux/core/artifacts/components'
import { useQuery } from '@tanstack/react-query'
import { useWorkspaceRequest } from '@/features/workspace/hooks/use-workspace-request'
import { artifactHref } from './artifact-href'

export function Artifacts() {
  const request = useWorkspaceRequest()
  const { data, error } = useQuery(artifactsQuery(request))
  return <Gallery artifacts={data} error={error} artifactUrl={artifactHref} />
}
