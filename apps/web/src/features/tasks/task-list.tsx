import { ChevronRightIcon } from 'lucide-react'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { Empty } from '@/components/ui/empty'
import { TaskItem } from './task-item'
import { TaskStatusLabel } from './task-status-label'
import { useTaskGroups } from './use-task-groups'
import type { TaskViewProps } from './use-task-groups'

export function TaskList(props: TaskViewProps) {
  const { tasks, ...actions } = props
  const { groups, now } = useTaskGroups(tasks)

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto pb-2">
      {groups.map(({ value, label, icon, tasks: items }) => (
        <Collapsible
          key={value}
          render={<section />}
          aria-label={label}
          defaultOpen={value !== 'completed'}
          className="flex flex-col items-start gap-3"
        >
          <h2>
            <CollapsibleTrigger className="group flex min-h-6 cursor-pointer items-center gap-2 rounded-sm px-1 text-xs text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
              <TaskStatusLabel icon={icon} label={label} />
              <ChevronRightIcon
                aria-hidden="true"
                className="size-3 group-aria-expanded:rotate-90"
              />
            </CollapsibleTrigger>
          </h2>
          <CollapsibleContent
            keepMounted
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
          </CollapsibleContent>
        </Collapsible>
      ))}
    </div>
  )
}
