import type { ComponentProps } from 'react'
import { ClearChat as ClearChatDialog } from '@mux/core/chats/components'

export function ClearChat(
  props: Omit<ComponentProps<typeof ClearChatDialog>, 'description'>,
) {
  return (
    <ClearChatDialog
      {...props}
      description="Deletes all messages in this Mux chat. Tasks and Pi runs stay."
    />
  )
}
