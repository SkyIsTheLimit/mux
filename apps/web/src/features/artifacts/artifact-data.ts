import type { Artifact } from '@mux/protocol'

export type ArtifactViewProps = {
  file: Artifact
  variant?: 'gallery' | 'preview'
  className?: string
}

export function artifactHref(file: Artifact) {
  return '/api/machine/artifacts/' + file.id
}
