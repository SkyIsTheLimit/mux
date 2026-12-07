import type { BotRunSpan } from '@mux/protocol'
import { TraceIcon, TraceLine, TraceTitle } from '@/components/ui/trace'
import { ActivityIcon } from 'lucide-react'
import { RunTraceGroup } from '../run-trace-group'
import { RunTraceStep } from '../run-trace-step'

export function BotRunTrace({
  trace,
  trigger,
}: {
  trace: BotRunSpan[] | null
  trigger: string
}) {
  if (trace === null)
    return (
      <p className="text-sm text-muted-foreground">
        {trigger}. Couldn’t load the execution trace.
      </p>
    )
  if (trace.length === 0)
    return (
      <p className="text-sm text-muted-foreground">
        {trigger}. No trace steps were recorded yet.
      </p>
    )

  const startedAt = Date.parse(trace[0].startedAt)
  return (
    <RunTraceGroup
      count={trace.length}
      failed={trace.some((step) => Boolean(step.error))}
      running={trace.some((step) => !step.endedAt && !step.error)}
    >
      <TraceLine>
        <TraceIcon>
          <ActivityIcon />
        </TraceIcon>
        <TraceTitle>{trigger}</TraceTitle>
      </TraceLine>
      {trace.map((step) => {
        const started = Date.parse(step.startedAt)
        const duration = step.endedAt ? Date.parse(step.endedAt) - started : NaN
        const offset = Math.max(0, started - startedAt)
        return (
          <RunTraceStep
            key={step.id}
            label={step.tool ?? step.name}
            status={step.error ? 'error' : step.endedAt ? undefined : 'running'}
          >
            <div className="flex min-w-0 flex-col gap-1 rounded-xl bg-muted p-3 text-sm">
              <p>
                {step.type.replaceAll('_', ' ')}
                {Number.isFinite(offset) ? ` · +${offset} ms` : ''}
                {Number.isFinite(duration)
                  ? ` · ${Math.max(0, duration)} ms`
                  : ''}
              </p>
              {step.model && (
                <p>{[step.provider, step.model].filter(Boolean).join(' / ')}</p>
              )}
              {step.error && <p className="text-destructive">{step.error}</p>}
            </div>
          </RunTraceStep>
        )
      })}
    </RunTraceGroup>
  )
}
