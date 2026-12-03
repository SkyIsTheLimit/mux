import { Fragment } from 'react'
import { CircleCheck, CircleX, Wrench } from 'lucide-react'
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from '@/components/ui/trace'
import type { RunTranscriptEntry } from '@mux/protocol'

export type ToolEntry = Extract<RunTranscriptEntry, { tool: string }>

export function TranscriptTools({ entries }: { entries: ToolEntry[] }) {
  const failed = entries.some(
    (entry) => entry.kind === 'tool-result' && entry.error,
  )

  return (
    <Trace>
      <TraceCollapsible defaultOpen>
        <TraceCollapsibleTrigger>
          <TraceLine status={failed ? 'error' : undefined}>
            <TraceIcon>{failed ? <CircleX /> : <CircleCheck />}</TraceIcon>
            <TraceTitle>
              Tool activity · {entries.length}{' '}
              {entries.length === 1 ? 'step' : 'steps'}
            </TraceTitle>
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent keepMounted>
          <Trace>
            {entries.map((entry) => {
              const isResult = entry.kind === 'tool-result'
              const error = isResult && entry.error
              const label = isResult
                ? `${entry.tool} ${error ? 'failed' : 'result'}`
                : entry.tool
              const line = (
                <TraceLine status={error ? 'error' : undefined}>
                  <TraceIcon>
                    {error ? (
                      <CircleX />
                    ) : isResult ? (
                      <CircleCheck />
                    ) : (
                      <Wrench />
                    )}
                  </TraceIcon>
                  <TraceTitle>{label}</TraceTitle>
                </TraceLine>
              )

              if (!entry.text) return <Fragment key={entry.id}>{line}</Fragment>

              return (
                <TraceCollapsible
                  key={entry.id}
                  defaultOpen={isResult && entry.text.length <= 240}
                >
                  <TraceCollapsibleTrigger>{line}</TraceCollapsibleTrigger>
                  <TraceCollapsibleContent>
                    <pre className="rounded-2xl bg-muted px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap wrap-anywhere text-foreground">
                      {entry.text}
                    </pre>
                  </TraceCollapsibleContent>
                </TraceCollapsible>
              )
            })}
          </Trace>
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  )
}
