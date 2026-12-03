import { FileTextIcon } from 'lucide-react'
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Artifact } from './artifact'
import { artifactHref } from './artifact-data'
import type { ArtifactViewProps } from './artifact-data'

export function MarkdownArtifact({
  file,
  className,
  variant = 'gallery',
}: ArtifactViewProps) {
  const heading = /^#{1,6}\s+([^\n]+)\n?/.exec(file.preview)
  const excerpt = heading
    ? file.preview.slice(heading[0].length).trim()
    : file.preview
  const preview = variant === 'preview'
  return (
    <Artifact href={artifactHref(file)} className={className}>
      <Card
        size="sm"
        className={
          preview
            ? 'h-[300px] w-full min-w-0 gap-1 rounded-md py-2 ring-border'
            : 'h-[115px] w-[220px] rounded-md ring-border'
        }
      >
        <CardHeader
          className={
            preview ? 'min-h-0 min-w-0 gap-1 overflow-y-auto' : undefined
          }
        >
          <div className="flex min-w-0 items-center gap-2 text-sm">
            <FileTextIcon
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground"
            />
            <span className="truncate">{file.filename}</span>
          </div>
          {heading && (
            <CardTitle
              className={preview ? 'truncate text-sm' : 'mt-1 truncate'}
            >
              {heading[1]}
            </CardTitle>
          )}
          {excerpt && (
            <CardDescription
              className={
                preview
                  ? 'text-xs break-words'
                  : 'line-clamp-3 break-words text-xs'
              }
            >
              {excerpt}
            </CardDescription>
          )}
        </CardHeader>
      </Card>
    </Artifact>
  )
}
