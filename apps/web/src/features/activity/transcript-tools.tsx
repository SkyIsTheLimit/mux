import {
  ChainOfThought,
  ChainOfThoughtContent,
  ChainOfThoughtHeader,
  ChainOfThoughtStep,
} from '@/components/ai-elements/chain-of-thought'
import type { RunTranscriptEntry } from '@mux/protocol'

export type ToolEntry = Extract<RunTranscriptEntry, { tool: string }>

export function TranscriptTools({ entries }: { entries: ToolEntry[] }) {
  return (
    <ChainOfThought defaultOpen>
      <ChainOfThoughtHeader>Tool activity</ChainOfThoughtHeader>
      <ChainOfThoughtContent>
        {entries.map((entry) => {
          const label =
            entry.kind === 'tool-call'
              ? entry.tool
              : entry.tool + (entry.error ? ' failed' : ' result')
          return (
            <ChainOfThoughtStep
              key={entry.id}
              label={
                <details className="min-w-0">
                  <summary className="cursor-pointer">{label}</summary>
                  <pre className="mt-2 text-xs whitespace-pre-wrap wrap-anywhere">
                    {entry.text}
                  </pre>
                </details>
              }
            />
          )
        })}
      </ChainOfThoughtContent>
    </ChainOfThought>
  )
}
