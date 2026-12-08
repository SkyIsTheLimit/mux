import type { Artifact } from '@mux/protocol'

export function artifactHref(file: Artifact) {
  return '/api/workspace/artifacts/' + file.id
}
