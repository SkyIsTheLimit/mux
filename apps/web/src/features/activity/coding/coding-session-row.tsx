import { ChatMarkdown } from '@/features/chat/chat-markdown'
import { Message, MessageContent } from '@/components/ui/message'
import { CodeBlock, CodeBlockContent } from '@/components/ui/code-block'
import { Trace } from '@/components/ui/trace'
import { RunTraceStep } from '../run-trace-step'
import { UserMessageActivity } from '../user-message-activity'
import type { CodingSessionRow as SessionRow } from './parse-coding-session'

export function CodingSessionRow({ row }: { row: SessionRow }) {
  const details =
    row.record && row.record !== row.text ? (
      <RunTraceStep label="Record details">
        <CodeBlock size="sm" className="rounded-2xl bg-muted dark:bg-muted">
          <CodeBlockContent wrap>{row.record}</CodeBlockContent>
        </CodeBlock>
      </RunTraceStep>
    ) : null

  if (row.kind === 'step')
    return (
      <RunTraceStep
        label={row.label ?? 'Session step'}
        status={row.failed ? 'error' : undefined}
      >
        <CodeBlock size="sm" className="rounded-2xl bg-muted dark:bg-muted">
          <CodeBlockContent wrap>{row.text}</CodeBlockContent>
        </CodeBlock>
        {details && <Trace className="mt-2">{details}</Trace>}
      </RunTraceStep>
    )

  return (
    <div className="flex min-w-0 flex-col gap-1">
      {row.kind === 'user' ? (
        <UserMessageActivity text={row.text} />
      ) : (
        <Message>
          <MessageContent>
            <span className="sr-only">Coding agent: </span>
            <ChatMarkdown className="min-w-0 wrap-anywhere">
              {row.text}
            </ChatMarkdown>
          </MessageContent>
        </Message>
      )}
      {details && <Trace>{details}</Trace>}
    </div>
  )
}
