import type { ReactNode } from 'react'
import type { ChatMessage } from '@mux/protocol'
import { Bubble, BubbleContent } from '@mux/ui/bubble'
import { Message, MessageContent } from '@mux/ui/message'
import { cn } from '@mux/ui/utils'
import { ChatMarkdown } from './chat-markdown.tsx'

export function ChatMessageBubble({
  message: { role, content, attachments, authorName },
  showAuthorName,
  children,
  renderAttachment,
}: {
  message: ChatMessage
  showAuthorName: boolean
  children?: ReactNode
  renderAttachment?: (
    attachment: ChatMessage['attachments'][number],
  ) => ReactNode
}) {
  const isUser = role === 'user'
  const senderName = isUser ? undefined : authorName
  return (
    <Message align={isUser ? 'end' : 'start'}>
      <MessageContent>
        <Bubble
          variant={isUser ? 'secondary' : null}
          align={isUser ? 'end' : 'start'}
          className="max-w-[min(85%,270px)] data-[align=end]:max-w-[min(85%,219px)] md:max-w-[85%] md:data-[align=end]:max-w-[85%]"
        >
          {children}
          <BubbleContent
            className={cn(
              'relative rounded-3xl px-3 py-2.5 leading-5',
              !isUser && 'bg-card text-card-foreground',
            )}
          >
            {!(showAuthorName && senderName) && (
              <span className="sr-only">
                {isUser ? 'You' : (senderName ?? 'Assistant')}:{' '}
              </span>
            )}
            <ChatMarkdown className="min-w-0 wrap-break-word text-foreground/75">
              {content}
            </ChatMarkdown>
            {renderAttachment && attachments.length > 0 && (
              <div className="mt-2 flex min-w-0 flex-col gap-2">
                {attachments.map(renderAttachment)}
              </div>
            )}
            {showAuthorName && senderName && (
              <div className="mt-1 text-xs font-medium text-muted-foreground/50">
                {senderName}
              </div>
            )}
          </BubbleContent>
        </Bubble>
      </MessageContent>
    </Message>
  )
}
