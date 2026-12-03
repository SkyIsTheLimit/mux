import {
  CheckIcon,
  ChevronRightIcon,
  CircleDashedIcon,
  EllipsisIcon,
  XIcon,
} from 'lucide-react'
import { useId, useState } from 'react'
import { taskGroupStatus } from './use-task-groups'

import type { Task } from '@mux/protocol'
import { Empty } from '@/components/ui/empty'
import { TaskItem } from './task-item'
import { useTaskNow } from './task-time'
import type { TaskViewProps } from './use-task-groups'

const groups: {
  label: string
  icon: typeof CheckIcon
  statuses: Task['status'][]
}[] = [
  { label: 'Backlog', icon: EllipsisIcon, statuses: ['todo'] },
  {
    label: 'In Progress',
    icon: CircleDashedIcon,
    statuses: ['in_progress'],
  },
  {
    label: 'Blocked',
    icon: XIcon,
    statuses: ['failed', 'stopped', 'interrupted'],
  },
  { label: 'Completed', icon: CheckIcon, statuses: ['completed'] },
]

export function TaskList({ tasks, ...actions }: TaskViewProps) {
  const now = useTaskNow()
  const listId = useId()
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({
    Completed: true,
  })

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto pb-2">
      {groups.map(({ label, icon: Icon, statuses }, index) => {
        const expanded = !collapsed[label]
        const panelId = `${listId}-${index}`
        const items = tasks.filter((task) =>
          statuses.includes(taskGroupStatus(task)),
        )
        return (
          <section
            key={label}
            aria-label={label}
            className="flex flex-col items-start gap-3"
          >
            <h2 className="text-xs text-muted-foreground">
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={panelId}
                onClick={() => {
                  setCollapsed((current) => ({
                    ...current,
                    [label]: !current[label],
                  }))
                }}
                className="group flex min-h-6 cursor-pointer items-center gap-2 rounded-sm px-1 hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
              >
                <Icon aria-hidden="true" className="size-4" />
                {label}
                <ChevronRightIcon
                  aria-hidden="true"
                  className="size-3 group-aria-expanded:rotate-90"
                />
              </button>
            </h2>
            <div
              id={panelId}
              hidden={!expanded}
              className="flex w-full min-w-0 flex-col items-start gap-3"
            >
              {items.length ? (
                <ul className="w-full min-w-0 divide-y divide-border px-1">
                  {items.map((task) => (
                    <TaskItem
                      key={task.id}
                      task={task}
                      now={now}
                      layout="list"
                      {...actions}
                    />
                  ))}
                </ul>
              ) : (
                <Empty className="min-h-14 flex-none rounded-lg border p-2 text-base md:min-h-[72px] md:max-w-[316px]">
                  No tasks in this status
                </Empty>
              )}
            </div>
          </section>
        )
      })}
    </div>
  )
}
