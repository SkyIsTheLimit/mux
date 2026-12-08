import { CodingAgentActivity as CodingRunItem } from '@mux/core/coding-agents/components'
import type { Control, Session } from '@mux/protocol'

import { RunActivity } from './run-activity'
import { RunStatusButton } from '../run-status-button'

export function CodingAgentActivity({
  entry,
  expanded,
  onToggle,
  busy,
  onControl,
}: {
  entry: Omit<Session, 'kind'>
  expanded: boolean
  onToggle: () => void
  busy: boolean
  onControl: (id: string, command: Control) => Promise<boolean>
}) {
  return (
    <CodingRunItem
      entry={entry}
      expanded={expanded}
      onToggle={onToggle}
      statusControl={<RunStatusButton status={entry.status} />}
      artifactUrl={(id) => `/api/workspace/artifacts/${id}`}
    >
      <RunActivity id={entry.id} busy={busy} onControl={onControl} />
    </CodingRunItem>
  )
}
