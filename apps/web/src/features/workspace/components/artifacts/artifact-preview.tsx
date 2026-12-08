import { ArtifactPreview as Preview } from '@mux/core/artifacts/components'
import type { ArtifactViewProps } from '@mux/core/artifacts/components'
import { artifactHref } from './artifact-href'

export function ArtifactPreview(props: Omit<ArtifactViewProps, 'href'>) {
  return <Preview {...props} href={artifactHref(props.file)} />
}
