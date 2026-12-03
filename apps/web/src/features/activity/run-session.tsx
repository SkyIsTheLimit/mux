import { ChatMarkdown } from '@/features/chat/chat-markdown'
import type { Run } from '@mux/protocol'

export function RunSession({
  prompt,
  events,
  result,
  status,
}: Pick<Run, 'prompt' | 'events' | 'result' | 'status'>) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {prompt && (
        <p className="ml-auto max-w-[90%] rounded-2xl bg-muted px-3 py-2 text-sm whitespace-pre-wrap wrap-anywhere">
          <span className="sr-only">You: </span>
          {prompt}
        </p>
      )}
      {events.length > 0 && (
        <ol
          aria-label="Run events"
          className="flex min-w-0 flex-col gap-2 text-xs text-muted-foreground"
        >
          {events.map((event, index) => (
            <li key={index} className="whitespace-pre-wrap wrap-anywhere">
              {event}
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
