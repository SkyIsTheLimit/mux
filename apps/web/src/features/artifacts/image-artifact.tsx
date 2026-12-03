import { Artifact } from './artifact'
import { artifactHref } from './artifact-data'
import type { ArtifactViewProps } from './artifact-data'

export function ImageArtifact({
  file,
  className,
  variant = 'gallery',
}: ArtifactViewProps) {
  const href = artifactHref(file)
  const preview = variant === 'preview'
  return (
    <Artifact href={href} className={className}>
      <figure
        className={
          preview
            ? 'flex w-full min-w-0 flex-col gap-1'
            : 'flex w-[175px] flex-col gap-2'
        }
      >
        <img
          src={href + '?thumbnail'}
          width={preview ? 320 : 175}
          height={preview ? 180 : 100}
          loading="lazy"
          alt=""
          className={
            preview
              ? 'max-h-[180px] w-full rounded-md border bg-muted object-cover'
              : 'h-[100px] w-full rounded-lg border bg-muted object-cover'
          }
        />
        <figcaption
          className={preview ? 'truncate text-xs' : 'truncate text-sm'}
        >
          {file.filename}
        </figcaption>
      </figure>
    </Artifact>
  )
}
