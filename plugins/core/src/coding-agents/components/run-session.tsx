import type { Run } from '@mux/protocol'
import type { RunRenderers } from './run-renderers.ts'

export function RunSession({
  prompt,
  events,
  result,
  status,
  renderers: { Markdown, Prompt, Event },
}: Pick<Run, 'prompt' | 'events' | 'result' | 'status'> & {
  renderers: Pick<RunRenderers, 'Markdown' | 'Prompt' | 'Event'>
}) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {prompt && <Prompt text={prompt} />}
      {events.length > 0 && (
        <ol
          aria-label="Run events"
          className="flex min-w-0 flex-col gap-2 text-xs text-muted-foreground"
        >
          {events.map((event, index) => (
            <li key={index}>
              <Event text={event} />
            </li>
          ))}
        </ol>
      )}
      {result && (
        <div className="w-full min-w-0">
          <span className="sr-only">Coding agent: </span>
          <Markdown className="min-w-0 wrap-anywhere">{result}</Markdown>
        </div>
      )}
      {!prompt && events.length === 0 && !result && status !== 'running' && (
        <p className="text-sm text-muted-foreground">No session details yet.</p>
      )}
    </div>
  )
}
