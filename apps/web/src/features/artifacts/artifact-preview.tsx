import type { ArtifactViewProps } from './artifact-data'
import { FileArtifact } from './file-artifact'
import { ImageArtifact } from './image-artifact'
import { MarkdownArtifact } from './markdown-artifact'

const views = {
  Markdown: MarkdownArtifact,
  Images: ImageArtifact,
  Others: FileArtifact,
} satisfies Record<ArtifactViewProps['file']['category'], typeof FileArtifact>

export function ArtifactPreview({
  file,
  className,
  variant = 'preview',
}: ArtifactViewProps) {
  const View = views[file.category]
  return <View file={file} className={className} variant={variant} />
}
