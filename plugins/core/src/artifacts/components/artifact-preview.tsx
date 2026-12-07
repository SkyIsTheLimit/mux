import type { ArtifactViewProps } from './artifact-data.ts'
import { FileArtifact } from './file-artifact.tsx'
import { ImageArtifact } from './image-artifact.tsx'
import { MarkdownArtifact } from './markdown-artifact.tsx'

const views = {
  Markdown: MarkdownArtifact,
  Images: ImageArtifact,
  Others: FileArtifact,
} satisfies Record<ArtifactViewProps['file']['category'], typeof FileArtifact>

export function ArtifactPreview({
  file,
  href,
  className,
  variant = 'preview',
}: ArtifactViewProps) {
  const View = views[file.category]
  return <View file={file} href={href} className={className} variant={variant} />
}
