import { useEffect, useMemo, useRef } from 'react'
import type { RefObject } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useVirtualizer } from '@tanstack/react-virtual'
import { rawRunSessionPage } from '@mux/protocol'
import type { Run } from '@mux/protocol'
import { Button } from '@/components/ui/button'
import { useWorkspaceRequest } from '@/features/shared/use-workspace-request'
import { CodingSessionRow } from './session-row'
import { groupCodingSession } from './group-session'
import { RunTraceGroup } from '../run-trace-group'
import { parseCodingSession } from './parse-session'
import { RunSession } from './run-session'

export function CodingAgentRunActivity({
  run,
  scrollRef,
}: {
  run: Run
  scrollRef: RefObject<HTMLDivElement | null>
}) {
  const request = useWorkspaceRequest()
  const live = run.status === 'running' || run.status === 'queued'
  const session = useInfiniteQuery({
    queryKey: ['run-transcript', run.id],
    initialPageParam: 0,
    queryFn: async ({ pageParam, signal }) =>
      rawRunSessionPage
        .nullable()
        .parse(
          await request(
            `runs/${run.id}/session?format=raw&offset=${pageParam}`,
            undefined,
            'GET',
            signal,
          ),
        ),
    getNextPageParam: (page) => page?.next ?? undefined,
    refetchInterval: live ? 1500 : false,
    retry: false,
  })
  const wasLive = useRef(live)
  const {
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchNextPageError,
    isRefetchError,
  } = session
  useEffect(() => {
    if (wasLive.current && !live) void refetch()
    wasLive.current = live
  }, [live, refetch])
  const rows = useMemo(() => {
    const pages = session.data?.pages ?? []
    return groupCodingSession(
      parseCodingSession(
        pages.map((page) => page?.text ?? '').join(''),
        !hasNextPage,
      ),
    )
  }, [session.data, hasNextPage])
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 64,
    gap: 12,
    overscan: 5,
  })
  const visibleRows = virtualizer.getVirtualItems()
  const lastVisibleIndex =
    visibleRows.at(-1)?.index ?? Math.min(rows.length, 12) - 1
  useEffect(() => {
    if (
      hasNextPage &&
      !isFetching &&
      !isFetchNextPageError &&
      lastVisibleIndex >= rows.length - 3
    )
      void fetchNextPage()
  }, [
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchNextPageError,
    lastVisibleIndex,
    rows.length,
  ])

  const transcriptError = session.isError
  const retryTranscript = transcriptError && (
    <Button
      type="button"
      variant="outline"
      className="self-start"
      onClick={() => void (isFetchNextPageError ? fetchNextPage() : refetch())}
    >
      {isRefetchError ? 'Retry refreshing session' : 'Retry loading session'}
    </Button>
  )
  if (!rows.length && !hasNextPage)
    return (
      <>
        {(transcriptError || (!live && !session.isPending)) && (
          <p className="mb-3 text-xs text-muted-foreground">
            The Satellite transcript is unavailable. Showing saved run details.
          </p>
        )}
        {retryTranscript}
        <RunSession {...run} />
      </>
    )

  function renderRow(index: number) {
    const row = rows[index]
    if (row.kind !== 'group') return <CodingSessionRow row={row} />
    return (
      <RunTraceGroup
        count={row.steps.length}
        running={live && index === rows.length - 1}
        failed={row.steps.some((step) => step.failed)}
      >
        {row.steps.map((step) => (
          <CodingSessionRow key={step.id} row={step} />
        ))}
      </RunTraceGroup>
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <ol
        aria-label="Coding agent messages"
        className="relative min-w-0"
        style={
          visibleRows.length
            ? { height: virtualizer.getTotalSize() }
            : undefined
        }
      >
        {visibleRows.length
          ? visibleRows.map((item) => (
              <li
                key={rows[item.index].id}
                data-index={item.index}
                ref={virtualizer.measureElement}
                className="absolute inset-x-0 top-0 min-w-0"
                style={{ transform: `translateY(${item.start}px)` }}
              >
                {renderRow(item.index)}
              </li>
            ))
          : rows
              .slice(0, 12)
              .map((row, index) => <li key={row.id}>{renderRow(index)}</li>)}
      </ol>
      {run.status === 'failed' && run.result && (
        <p
          role="alert"
          className="text-sm text-destructive whitespace-pre-wrap wrap-anywhere"
        >
          {run.result}
        </p>
      )}
      {retryTranscript}
    </div>
  )
}
