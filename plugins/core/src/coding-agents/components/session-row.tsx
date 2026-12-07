import { Message, MessageContent } from '@mux/ui/message'
import { CodeBlock, CodeBlockContent } from '@mux/ui/code-block'
import { Trace } from '@mux/ui/trace'
import type { CodingSessionRow as SessionRow } from './parse-session.ts'
import type { RunRenderers } from './run-renderers.ts'

export function CodingSessionRow({
  row,
  renderers: { Markdown, Prompt, TraceStep },
}: {
  row: SessionRow
  renderers: RunRenderers
}) {
  const details =
    row.record && row.record !== row.text ? (
      <TraceStep label="Record details">
        <CodeBlock size="sm" className="rounded-2xl bg-muted dark:bg-muted">
          <CodeBlockContent wrap>{row.record}</CodeBlockContent>
        </CodeBlock>
      </TraceStep>
    ) : null

  if (row.kind === 'step')
    return (
      <TraceStep
        label={row.label ?? 'Session step'}
        status={row.failed ? 'error' : undefined}
      >
        <CodeBlock size="sm" className="rounded-2xl bg-muted dark:bg-muted">
          <CodeBlockContent wrap>{row.text}</CodeBlockContent>
        </CodeBlock>
        {details && <Trace className="mt-2">{details}</Trace>}
      </TraceStep>
    )

  return (
    <div className="flex min-w-0 flex-col gap-1">
      {row.kind === 'user' ? (
        <Prompt text={row.text} />
      ) : (
        <Message>
          <MessageContent>
            <span className="sr-only">Coding agent: </span>
            <Markdown className="min-w-0 wrap-anywhere">{row.text}</Markdown>
          </MessageContent>
        </Message>
      )}
      {details && <Trace>{details}</Trace>}
    </div>
  )
}
