import { PaperclipIcon } from 'lucide-react'
import { Artifact } from './artifact'
import { artifactHref } from './artifact-data'
import type { ArtifactViewProps } from './artifact-data'

export function FileArtifact({
  file,
  className,
  variant = 'gallery',
}: ArtifactViewProps) {
  return (
    <Artifact href={artifactHref(file)} className={className}>
      <span
        className={
          variant === 'preview'
            ? 'flex w-full min-w-0 items-center gap-2 rounded-md border bg-card px-2 py-1.5 text-sm text-muted-foreground'
            : 'flex max-w-60 items-center gap-2 rounded-md text-sm text-muted-foreground hover:underline'
        }
      >
        <PaperclipIcon className="size-4 shrink-0" />
        <span className="truncate">{file.filename}</span>
      </span>
    </Artifact>
  )
}
