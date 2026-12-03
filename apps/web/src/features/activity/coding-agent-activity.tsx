import {
  AlertTriangleIcon,
  ChevronDownIcon,
  PaperclipIcon,
  TerminalIcon,
} from 'lucide-react'
import type { Control, Session } from '@mux/protocol'
import { Alert, AlertTitle } from '@/components/ui/alert'
import { buttonVariants } from '@/components/ui/button'
import { statusIcon } from './activity-status'
import { RunActivity } from './run-activity'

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

  const Status = statusIcon[entry.status]
  const startedAt = new Date(entry.updatedAt ?? entry.startedAt)

  return (
    <li className="group/run flex min-w-0 items-stretch gap-2.5 md:gap-4">
      <div
        className="flex w-7 shrink-0 flex-col items-center"
        aria-hidden="true"
      >
        <div className="flex h-2 w-px bg-border group-first/run:invisible" />
        <span className="grid size-7 shrink-0 place-items-center rounded-full border bg-muted">
          <TerminalIcon className="size-3.5 text-muted-foreground" />
        </span>
        <div className="w-px grow bg-border group-last/run:invisible" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 border-b border-border py-2 group-last/run:border-0">
        <div className="flex min-w-0 items-center gap-2">
          <span className="shrink-0">
            <span className="sr-only">Coding session, {entry.status}</span>
            <Status
              aria-hidden="true"
              className={
                entry.status === 'completed'
                  ? 'size-4 text-green-600 dark:text-green-400'
                  : entry.status === 'failed'
                    ? 'size-4 text-destructive'
                    : 'size-4 text-muted-foreground motion-reduce:animate-none'
              }
            />
          </span>
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={expanded}
            aria-controls={detailsId}
            aria-label={`CODING AGENT / ${entry.title}`}
            title={entry.title}
            className="group/title flex min-h-7 min-w-0 flex-1 items-center gap-1 rounded-sm text-left text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span className="shrink-0 text-muted-foreground/50">
              CODING AGENT /
            </span>
            <span className="min-w-0 truncate text-foreground/75 group-hover/title:text-foreground">
              {entry.title}
            </span>
            <ChevronDownIcon
              aria-hidden="true"
              className="size-3 shrink-0 text-muted-foreground group-aria-expanded/title:rotate-180"
            />
          </button>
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
