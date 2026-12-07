import { Bubble, BubbleContent } from '@mux/ui/bubble'
import { Message, MessageContent } from '@mux/ui/message'

export function UserMessageActivity({ text }: { text: string }) {
  return (
    <Message align="end">
      <MessageContent>
        <Bubble variant="muted">
          <BubbleContent className="whitespace-pre-wrap">
            <span className="sr-only">You: </span>
            {text}
          </BubbleContent>
        </Bubble>
      </MessageContent>
    </Message>
  )
}
