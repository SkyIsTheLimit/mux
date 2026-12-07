import type { Artifact } from '@mux/protocol'

export type ArtifactViewProps = {
  file: Artifact
  href: string
  variant?: 'gallery' | 'preview'
  className?: string
}
