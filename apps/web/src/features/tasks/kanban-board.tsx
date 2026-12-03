import { TaskGroup } from './task-group'
import type { TaskViewProps } from './use-task-groups'
import { useTaskGroups } from './use-task-groups'

export function KanbanBoard({ tasks, ...actions }: TaskViewProps) {
  const { groups, now } = useTaskGroups(tasks)
  return (
    <div
      role="region"
      aria-label="Scrollable task board"
      tabIndex={0}
      className="flex min-h-0 flex-1 snap-x snap-proximity items-stretch gap-3 overflow-auto rounded-lg pb-2 focus-visible:outline-ring"
    >
      {groups.map(({ value, ...group }) => (
        <TaskGroup
          key={value}
          {...group}
          {...actions}
          now={now}
          className="w-72 shrink-0 snap-start rounded-xl bg-muted dark:bg-muted/20 p-3 border dark:border-border/25"
          listClassName="min-h-0 overflow-y-auto p-1"
        />
      ))}
    </div>
  )
}
