import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { session } from '@mux/protocol'
import type { Control, Session } from '@mux/protocol'
import { AlertCircleIcon } from 'lucide-react'
import { Alert, AlertTitle } from '@/components/ui/alert'
import { Spinner } from '@/components/ui/spinner'
import { Empty, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useWorkspaceRequest } from '@/features/shared/use-workspace-request'
import { BotRunActivity } from './bot/bot-run-activity'
import { CodingAgentActivity } from './coding/coding-agent-activity'

const activityFilters = {
  all: 'All',
  coding: 'Coding Agents',
  bot: 'Bot Runs',
  other: 'Others',
}

function activityType(kind: string) {
  return kind === 'coding' || kind === 'bot' ? kind : 'other'
}

function localDay(date: Date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
}

function dayLabel(startedAt: number, today: Date) {
  const date = new Date(startedAt)
  const days = (localDay(today) - localDay(date)) / 86400000
  if (days === 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days > 1 && days < 7) return days + ' days ago'
  if (days >= 7 && days < 14) return 'Last week'
  return date.toLocaleDateString(undefined, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

export function Activity({
  busy,
  onControl,
}: {
  busy: boolean
  onControl: (id: string, command: Control) => Promise<boolean>
}) {
  const [expanded, setExpanded] = useState<string>()
  const [filter, setFilter] = useState('all')
  const request = useWorkspaceRequest()
  const { data, error } = useQuery({
    queryKey: ['activity'],
    queryFn: async ({ signal }) =>
      session
        .array()
        .parse(await request('activity', undefined, 'GET', signal)),
    refetchInterval: 3000,
  })
  if (!data && error)
    return (
      <div className="p-4">
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertTitle>{error.message}</AlertTitle>
        </Alert>
      </div>
    )
  if (!data)
    return (
      <div className="flex justify-center p-6">
        <Spinner aria-label="Loading activity" />
      </div>
    )
  const groups = new Map<string, Session[]>()
  const today = new Date()
  for (const entry of data) {
    if (filter !== 'all' && filter !== activityType(entry.kind)) continue
    const label = dayLabel(entry.updatedAt ?? entry.startedAt, today)
    const group = groups.get(label) ?? []
    group.push(entry)
    groups.set(label, group)
  }
  return (
    <section
      aria-label="Activity timeline"
      className="relative min-h-0 flex-1 overflow-hidden"
    >
      <div className="flex h-full flex-col gap-6 overflow-y-auto px-4 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] has-[[data-activity-maximized=true]]:invisible md:px-6">
        <div className="mx-auto w-full max-w-2xl">
          <ToggleGroup
            aria-label="Filter activity"
            className="flex-wrap"
            variant="outline"
            size="sm"
            value={[filter]}
            onValueChange={([next]) => {
              if (next) setFilter(next)
            }}
          >
            {Object.entries(activityFilters).map(([value, label]) => (
              <ToggleGroupItem key={value} value={value}>
                {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        {groups.size === 0 && (
          <Empty role="status">
            <EmptyHeader>
              <EmptyTitle>
                {data.length
                  ? 'No activity matches this filter'
                  : 'No activity yet'}
              </EmptyTitle>
            </EmptyHeader>
          </Empty>
        )}
        {Array.from(groups, ([label, sessions]) => (
          <section key={label} className="mx-auto w-full max-w-2xl">
            <h2 className="mb-3 text-sm font-normal text-muted-foreground/50">
              {label}
            </h2>
            <ol>
              {sessions.map((entry) => {
                const key = entry.kind + entry.id
                const controls = {
                  entry,
                  expanded: expanded === key,
                  onToggle: () =>
                    setExpanded((current) =>
                      current === key ? undefined : key,
                    ),
                }
                return entry.kind === 'bot' ? (
                  <BotRunActivity key={key} {...controls} />
                ) : (
                  <CodingAgentActivity
                    key={key}
                    {...controls}
                    busy={busy}
                    onControl={onControl}
                  />
                )
              })}
            </ol>
          </section>
        ))}
      </div>
    </section>
  )
}
