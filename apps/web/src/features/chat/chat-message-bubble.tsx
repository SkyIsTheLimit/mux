import type { ReactNode } from 'react'
import type { ChatMessage } from '@mux/protocol'
import { ArtifactPreview } from '@/features/artifacts'
import { Bubble, BubbleContent } from '@/components/ui/bubble'
import { Message, MessageContent } from '@/components/ui/message'
import { cn } from '@/lib/utils'
import { ChatMarkdown } from './chat-markdown'

export function ChatMessageBubble({
  message: { role, content, attachments, authorName },
  showBotName,
  children,
}: {
  message: ChatMessage
  showBotName: boolean
  children?: ReactNode
}) {
  const isUser = role === 'user'
  const botName = isUser ? undefined : authorName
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
            {!(showBotName && botName) && (
              <span className="sr-only">
                {isUser ? 'You' : (botName ?? 'Mux')}:{' '}
              </span>
            )}
            <ChatMarkdown className="min-w-0 wrap-break-word text-foreground/75">
              {content}
            </ChatMarkdown>
            {attachments.length > 0 && (
              <div className="mt-2 flex min-w-0 flex-col gap-2">
                {attachments.map((file) => (
                  <ArtifactPreview key={file.id} file={file} />
                ))}
              </div>
            )}
            {showBotName && botName && (
              <div className="mt-1 text-xs font-medium text-muted-foreground/50">
                {botName}
              </div>
            )}
          </BubbleContent>
        </Bubble>
      </MessageContent>
    </Message>
  )
}
