import { ChatMarkdown } from '@/features/chat/chat-markdown'
import type { Run } from '@mux/protocol'
import { EventActivity } from '../event-activity'
import { UserMessageActivity } from '../user-message-activity'

export function RunSession({
  prompt,
  events,
  result,
  status,
}: Pick<Run, 'prompt' | 'events' | 'result' | 'status'>) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {prompt && <UserMessageActivity text={prompt} />}
      {events.length > 0 && (
        <ol
          aria-label="Run events"
          className="flex min-w-0 flex-col gap-2 text-xs text-muted-foreground"
        >
          {events.map((event, index) => (
            <li key={index}>
              <EventActivity text={event} />
            </li>
          ))}
        </ol>
      )}
      {result && (
        <div className="w-full min-w-0">
          <span className="sr-only">Coding agent: </span>
          <ChatMarkdown className="min-w-0 wrap-anywhere">
            {result}
          </ChatMarkdown>
        </div>
      )}
      {!prompt && events.length === 0 && !result && status !== 'running' && (
        <p className="text-sm text-muted-foreground">No session details yet.</p>
      )}
    </div>
  )
}
