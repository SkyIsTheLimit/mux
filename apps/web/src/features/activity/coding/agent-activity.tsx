import { Alert, AlertTitle } from '@/components/ui/alert'
import {
  AlertTriangleIcon,
  ChevronDownIcon,
  PaperclipIcon,
  TerminalIcon,
} from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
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
  const detailsId = `activity-run-${entry.id}`

  const startedAt = new Date(entry.updatedAt ?? entry.startedAt)

  return (
    <li className="group/run flex min-w-0 items-stretch gap-2.5 md:gap-4">
      <div
        className="flex w-7 shrink-0 flex-col items-center"
        aria-hidden="true"
      >
        <div className="flex h-2 w-px bg-border group-first/run:invisible" />
        <span className="grid size-7 shrink-0 place-items-center rounded-full border border-border/25 bg-muted/25">
          <TerminalIcon className="size-4 text-muted-foreground" />
        </span>
        <div className="w-px grow bg-border group-last/run:invisible" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 border-b border-border py-2 group-last/run:border-0">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={onToggle}
              aria-expanded={expanded}
              aria-controls={detailsId}
              title={entry.title}
              className="group/title min-w-0 shrink justify-start text-left font-normal"
            >
              <span className="min-w-0 truncate text-foreground/75 group-hover/title:text-foreground">
                {entry.title}
              </span>
              <ChevronDownIcon
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground group-aria-expanded/title:rotate-180"
              />
            </Button>
            <RunStatusButton status={entry.status} />
          </div>
          <time
            dateTime={startedAt.toISOString()}
            className="shrink-0 text-xs text-muted-foreground tabular-nums"
          >
            {startedAt.toLocaleTimeString(undefined, {
              hour: 'numeric',
              minute: '2-digit',
            })}
          </time>
        </div>
        {entry.attachments.length > 0 && (
          <ul
            aria-label="Attachments"
            className="flex min-w-0 flex-wrap gap-1.5"
          >
            {entry.attachments.map((file) => (
              <li key={file.id} className="min-w-0 max-w-full">
                <a
                  download
                  href={`/api/machine/artifacts/${file.id}`}
                  title={file.filename}
                  className={buttonVariants({
                    variant: 'outline',
                    size: 'xs',
                    className: 'max-w-full',
                  })}
                >
                  <PaperclipIcon aria-hidden="true" />
                  <span className="min-w-0 truncate">{file.filename}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
        {entry.status === 'failed' && (
          <div className="max-w-sm">
            <Alert
              variant="destructive"
              role="group"
              aria-label="Session failure"
            >
              <AlertTriangleIcon aria-hidden="true" />
              <AlertTitle>Coding run failed.</AlertTitle>
            </Alert>
          </div>
        )}
        <div id={detailsId} hidden={!expanded}>
          {expanded && (
            <RunActivity id={entry.id} busy={busy} onControl={onControl} />
          )}
        </div>
      </div>
    </li>
  )
}
