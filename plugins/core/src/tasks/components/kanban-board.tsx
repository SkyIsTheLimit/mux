import { TaskGroup } from './task-group.tsx'
import { TaskStatusLabel } from './task-status-label.tsx'
import type { TaskViewProps } from './use-task-groups.ts'
import { useTaskGroups } from './use-task-groups.ts'

export function KanbanBoard({ tasks, ...actions }: TaskViewProps) {
  const { groups, now } = useTaskGroups(tasks)
  const populated = groups.filter((group) => group.tasks.length > 0)
  const empty = groups.filter((group) => group.tasks.length === 0)

  return (
    <div
      role="region"
      aria-label="Scrollable task board"
      tabIndex={0}
      className="flex min-h-0 flex-1 snap-x snap-proximity items-stretch gap-3 overflow-auto rounded-lg pb-2 focus-visible:outline-ring"
    >
      {populated.map(({ value, ...group }) => (
        <TaskGroup
          key={value}
          {...group}
          {...actions}
          now={now}
          className="w-72 shrink-0 snap-start rounded-xl bg-muted dark:bg-muted/20 p-3 border dark:border-border/25"
          listClassName="min-h-0 overflow-y-auto p-1"
        />
      ))}
      {empty.length > 0 && (
        <ul
          aria-label="Empty statuses"
          className="flex w-72 shrink-0 snap-start flex-col gap-2 self-start"
        >
          {empty.map(({ value, label, icon, tasks: items }) => (
            <li
              key={value}
              className="rounded-xl border bg-muted p-3 dark:border-border/25 dark:bg-muted/20"
            >
              <TaskStatusLabel icon={icon} label={label} count={items.length} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
