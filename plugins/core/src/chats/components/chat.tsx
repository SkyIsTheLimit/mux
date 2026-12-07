import { useChatViewport } from './use-chat-viewport.ts'
import { ArrowDownIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { ChatMessage } from '@mux/protocol'
import { cn } from '@mux/ui/utils'
import { ChatMessageBubble } from './chat-message-bubble.tsx'
import { Button } from '@mux/ui/button'
import { ChatReplyPreview } from './chat-reply-preview.tsx'

function timeline(messages: readonly ChatMessage[] = []) {
  const earlierPrompts = new Map<string, ChatMessage>()
  let latestPrompt: string | undefined
  return messages.map((message) => {
    if (message.role === 'user') {
      earlierPrompts.set(message.id, message)
      latestPrompt = message.id
    }
    const target = message.replyToMessageId
    return {
      message,
      quote:
        message.role === 'assistant' && target && target !== latestPrompt
          ? earlierPrompts.get(target)
          : undefined,
    }
  })
}

export function Chat({
  messages,
  showAuthorNames = false,
  sentMessageId,
  children,
  className,
  renderAttachment,
}: {
  messages?: readonly ChatMessage[]
  showAuthorNames?: boolean
  sentMessageId?: string
  children?: ReactNode
  className?: string
  renderAttachment?: (
    attachment: ChatMessage['attachments'][number],
  ) => ReactNode
}) {
  const {
    frameRef,
    viewportRef,
    contentRef,
    sentMessageRef,
    showJumpButton,
    recordScrollPosition,
    jumpToEnd,
  } = useChatViewport(messages, sentMessageId)
  function jumpToMessage(id: string) {
    const target = Array.from(contentRef.current?.children ?? []).find(
      (element): element is HTMLElement =>
        element instanceof HTMLElement && element.dataset.messageId === id,
    )
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'nearest' })
  }

  return (
    <section
      ref={frameRef}
      aria-label="Chat"
      className={cn(
        'relative flex h-full min-h-0 min-w-0 flex-1 flex-col',
        className,
      )}
    >
      <div className="relative isolate min-h-0 flex-1 overflow-hidden">
        <div
          ref={viewportRef}
          data-slot="message-scroller-viewport"
          role="region"
          aria-label="Messages"
          tabIndex={0}
          onScroll={(event) => recordScrollPosition(event.currentTarget)}
          className="size-full min-w-0 scroll-pt-[var(--chat-top,0px)] scroll-pb-[var(--chat-bottom,0px)] scrollbar-thin scrollbar-gutter-stable overflow-y-auto overscroll-contain"
        >
          <div
            ref={contentRef}
            role="log"
            aria-relevant="additions"
            className="flex min-h-full flex-col gap-2.5 pt-[var(--chat-top,0px)] pr-[max(1rem,env(safe-area-inset-right))] pb-[var(--chat-bottom,0px)] pl-[max(1rem,env(safe-area-inset-left))]"
          >
            {timeline(messages).map(({ message, quote }) => (
              <div
                key={message.id}
                ref={message.id === sentMessageId ? sentMessageRef : undefined}
                data-message-id={message.id}
                tabIndex={-1}
                className="min-w-0 shrink-0"
              >
                <ChatMessageBubble
                  message={message}
                  showAuthorName={showAuthorNames}
                  renderAttachment={renderAttachment}
                >
                  {quote && (
                    <ChatReplyPreview
                      content={quote.content}
                      onJump={() => jumpToMessage(quote.id)}
                    />
                  )}
                </ChatMessageBubble>
              </div>
            ))}
          </div>
        </div>
        {showJumpButton && (
          <Button
            type="button"
            aria-label="Scroll to end"
            variant="outline"
            size="icon-sm"
            className="absolute inset-s-1/2 bottom-[calc(var(--chat-bottom,0px)+0.5rem)] -translate-x-1/2 rtl:translate-x-1/2"
            onClick={jumpToEnd}
          >
            <ArrowDownIcon />
          </Button>
        )}
      </div>
      {children}
    </section>
  )
}
