import { artifactsQuery } from '@/features/workspace/queries/workspace-queries'
import { Artifacts as Gallery } from '@mux/core/artifacts/components'
import { useQuery } from '@tanstack/react-query'
import { useActiveWorkspace } from '@/features/workspace/hooks/use-workspace-request'
import { artifactHref } from './artifact-href'

export function Artifacts() {
  const { workspaceKey } = useActiveWorkspace()
  const { data, error } = useQuery(artifactsQuery(workspaceKey))
  return <Gallery artifacts={data} error={error} artifactUrl={artifactHref} />
}
