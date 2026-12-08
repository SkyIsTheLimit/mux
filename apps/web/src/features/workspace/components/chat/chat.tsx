import type { ComponentProps } from 'react'
import { Chat as ChatView } from '@mux/core/chats/components'
import { ArtifactPreview } from '@/features/workspace/components/artifacts/artifact-preview'

export function Chat({
  botCount = 0,
  ...props
}: Omit<
  ComponentProps<typeof ChatView>,
  'renderAttachment' | 'showAuthorNames'
> & {
  botCount?: number
}) {
  return (
    <ChatView
      {...props}
      showAuthorNames={botCount > 1}
      renderAttachment={(file) => <ArtifactPreview key={file.id} file={file} />}
    />
  )
}
