import { useEffect, useRef } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { runTranscriptPage } from '@mux/protocol'
import type { Run, RunTranscriptEntry } from '@mux/protocol'
import { Button } from '@/components/ui/button'
import { useWorkspaceRequest } from '@/features/shared/use-workspace-request'
import { ChatMarkdown } from '@/features/chat/chat-markdown'
import { TranscriptTools } from './transcript-tools'
import type { ToolEntry } from './transcript-tools'
import { RunSession } from './run-session'

type TranscriptRow =
  | Extract<RunTranscriptEntry, { kind: 'user' | 'assistant' }>
  | { id: string; kind: 'tools'; entries: ToolEntry[] }

function groupEntries(entries: RunTranscriptEntry[]) {
  const messages: RunTranscriptEntry[] = []
  for (const entry of entries) {
    const id = entry.id.split('/')[0]
    const previous = messages.at(-1)
    if (previous?.id === id && previous.kind === entry.kind)
      previous.text += entry.text
    else messages.push({ ...entry, id })
  }
  const rows: TranscriptRow[] = []
  for (const entry of messages) {
    if (entry.kind === 'user' || entry.kind === 'assistant') {
      rows.push(entry)
      continue
    }
    const previous = rows.at(-1)
    if (previous?.kind === 'tools') previous.entries.push(entry)
    else rows.push({ id: entry.id, kind: 'tools', entries: [entry] })
  }
  return rows
}

export function RunTranscript({ run }: { run: Run }) {
  const request = useWorkspaceRequest()
  const live = run.status === 'running' || run.status === 'queued'
  const transcript = useInfiniteQuery({
    queryKey: ['run-transcript', run.id],
    initialPageParam: 0,
    queryFn: async ({ pageParam, signal }) => {
      const result: unknown = await request(
        `runs/${run.id}/session?offset=${pageParam}`,
        undefined,
        'GET',
        signal,
      )
      return runTranscriptPage.nullable().parse(result)
    },
    getNextPageParam: (page) => page?.next ?? undefined,
    refetchInterval: live ? 1500 : false,
    retry: false,
  })
  const wasLive = useRef(live)
  const { refetch } = transcript
  useEffect(() => {
    if (wasLive.current && !live) void refetch()
    wasLive.current = live
  }, [live, refetch])
  const entries = transcript.data?.pages.flatMap((page) => page?.entries ?? [])
  if (!entries?.length)
    return (
      <>
        {!live && !transcript.isPending && (
          <p className="mb-3 text-xs text-muted-foreground">
            The Satellite transcript is unavailable. Showing saved run details.
          </p>
        )}
        <RunSession {...run} />
      </>
    )

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <ol
        aria-label="Coding agent messages"
        className="flex min-w-0 flex-col gap-3"
      >
        {groupEntries(entries).map((entry) => (
          <li key={entry.id} className="min-w-0">
            {entry.kind === 'user' ? (
              <div className="ml-auto w-fit max-w-[90%] rounded-2xl bg-muted px-3 py-2">
                <span className="sr-only">You: </span>
                <p className="text-sm whitespace-pre-wrap wrap-anywhere">
                  {entry.text}
                </p>
              </div>
            ) : entry.kind === 'assistant' ? (
              <div className="w-full min-w-0">
                <span className="sr-only">Coding agent: </span>
                <ChatMarkdown className="min-w-0 wrap-anywhere">
                  {entry.text}
                </ChatMarkdown>
              </div>
            ) : (
              <TranscriptTools entries={entry.entries} />
            )}
          </li>
        ))}
      </ol>
      {run.status === 'failed' && run.result && (
        <p
          role="alert"
          className="text-sm text-destructive whitespace-pre-wrap wrap-anywhere"
        >
          {run.result}
        </p>
      )}
      {transcript.isFetchNextPageError && (
        <p role="alert" className="text-sm text-destructive">
          Couldn’t load the next messages.
        </p>
      )}
      {transcript.hasNextPage && (
        <Button
          type="button"
          variant="outline"
          className="self-start"
          size="sm"
          disabled={transcript.isFetching}
          onClick={() => void transcript.fetchNextPage()}
        >
          {transcript.isFetchingNextPage ? 'Loading…' : 'Load more messages'}
        </Button>
      )}
    </div>
  )
}
