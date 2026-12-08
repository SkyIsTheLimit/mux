import { CodingAgentRunActivity as CodingRunTranscript } from '@mux/core/coding-agents/components'
import type { RunRenderers } from '@mux/core/coding-agents/components'
import { rawRunSessionPage } from '@mux/protocol'
import type { Run } from '@mux/protocol'
import type { RefObject } from 'react'
import { ChatMarkdown } from '@mux/core/chats/components'
import { useWorkspaceClient } from '@/features/workspace/hooks/use-workspace-request'
import { EventActivity } from '../event-activity'
import { RunTraceGroup } from '../run-trace-group'
import { RunTraceStep } from '../run-trace-step'
import { UserMessageActivity } from '../user-message-activity'

const renderers = {
  Markdown: ChatMarkdown,
  Prompt: UserMessageActivity,
  Event: EventActivity,
  TraceStep: RunTraceStep,
  TraceGroup: RunTraceGroup,
} satisfies RunRenderers

export function CodingAgentRunActivity({
  run,
  scrollRef,
}: {
  run: Run
  scrollRef: RefObject<HTMLDivElement | null>
}) {
  const { request, workspaceKey } = useWorkspaceClient()
  return (
    <CodingRunTranscript
      queryKey={['run-transcript', run.id, workspaceKey]}
      run={run}
      scrollRef={scrollRef}
      renderers={renderers}
      loadPage={async (id, offset, signal) =>
        rawRunSessionPage
          .nullable()
          .parse(
            await request(
              `runs/${id}/session?format=raw&offset=${offset}`,
              undefined,
              'GET',
              signal,
            ),
          )
      }
    />
  )
}
