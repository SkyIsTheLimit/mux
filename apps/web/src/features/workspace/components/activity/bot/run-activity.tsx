import { Alert, AlertTitle } from '@mux/ui/alert'
import {
  AlertTriangleIcon,
  BotIcon,
  ChevronDownIcon,
  PaperclipIcon,
  UserIcon,
} from 'lucide-react'
import { Button, buttonVariants } from '@mux/ui/button'

import { ActivityWindow } from '../activity-window'
import { BotRunTrace } from './run-trace'
import { ChatMarkdown } from '@mux/core/chats/components'
import { EventActivity } from '../event-activity'
import type { Session } from '@mux/protocol'
import { Spinner } from '@mux/ui/spinner'
import { UserMessageActivity } from '../user-message-activity'
import { botRunActivity } from '@mux/protocol'
import { RunStatusButton } from '../run-status-button'
import { useQuery } from '@tanstack/react-query'
import { useWorkspaceClient } from '@/features/workspace/hooks/use-workspace-request'

const triggerLabel = {
  chat_message: 'Started by a chat message',
  event: 'Started by a system event',
  schedule: 'Started by a schedule',
  manual: 'Started manually',
}

export function BotRunActivity({
  entry,
  expanded,
  onToggle,
}: {
  entry: Omit<Session, 'kind'>
  expanded: boolean
  onToggle: () => void
}) {
  const { request, workspaceKey } = useWorkspaceClient()
  const detailsId = `activity-bot-run-${entry.id}`
  const detail = useQuery({
    queryKey: ['bot-run-activity', entry.id, entry.status, workspaceKey],
    queryFn: async ({ signal }) =>
      botRunActivity.parse(
        await request(
          `bot-runs/${entry.id}/activity`,
          undefined,
          'GET',
          signal,
        ),
      ),
    enabled: expanded,
    refetchInterval: entry.status === 'running' ? 2000 : false,
    retry: false,
  })

  const Icon = entry.titleFromUserMessage ? UserIcon : BotIcon
  const startedAt = new Date(entry.startedAt)

  return (
    <li className="group/run flex min-w-0 items-stretch gap-2.5 md:gap-4">
      <div
        className="flex w-7 shrink-0 flex-col items-center"
        aria-hidden="true"
      >
        <div className="flex h-2 w-px bg-border group-first/run:invisible" />
        <span className="grid size-7 shrink-0 place-items-center rounded-full border border-border/25 bg-muted/25">
          <Icon className="size-4 text-muted-foreground" />
        </span>
        <div className="w-px grow bg-border group-last/run:invisible" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 border-b border-border py-2 group-last/run:border-0">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              title={entry.title}
              aria-expanded={expanded}
              aria-controls={detailsId}
              onClick={onToggle}
              className="group/title min-w-0 shrink justify-start text-left font-normal"
            >
              <span className="truncate text-foreground/75 group-hover/run:text-foreground">
                {entry.title}
              </span>
              <ChevronDownIcon
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground group-aria-expanded/title:rotate-180"
              />
            </Button>
            {entry.titleFromUserMessage && entry.status === 'completed' ? (
              <span className="sr-only">Bot session completed</span>
            ) : (
              <RunStatusButton status={entry.status} />
            )}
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
                  href={`/api/workspace/artifacts/${file.id}`}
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
              <AlertTitle>Bot session failed.</AlertTitle>
            </Alert>
          </div>
        )}
        <div id={detailsId} hidden={!expanded}>
          {expanded && (
            <ActivityWindow label="Bot run activity">
              {detail.isError && !detail.data ? (
                <p role="alert" className="text-sm text-destructive">
                  Couldn’t load this bot run.
                </p>
              ) : detail.data ? (
                <div className="flex min-w-0 flex-col gap-3">
                  {detail.data.input &&
                    (detail.data.inputFromUser ? (
                      <UserMessageActivity text={detail.data.input} />
                    ) : (
                      <EventActivity text={detail.data.input} />
                    ))}
                  <BotRunTrace
                    trace={detail.data.trace}
                    status={entry.status}
                    trigger={triggerLabel[detail.data.trigger]}
                  />
                  {detail.data.reply ? (
                    <ChatMarkdown className="min-w-0 wrap-anywhere">
                      {detail.data.reply}
                    </ChatMarkdown>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      {entry.status === 'running'
                        ? 'Waiting for a reply…'
                        : 'No reply was recorded.'}
                    </p>
                  )}
                </div>
              ) : (
                <Spinner aria-label="Loading bot run" />
              )}
            </ActivityWindow>
          )}
        </div>
      </div>
    </li>
  )
}
