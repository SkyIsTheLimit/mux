import type { Artifact } from '@mux/protocol'

export function artifactHref(file: Artifact) {
  return '/api/machine/artifacts/' + file.id
}
