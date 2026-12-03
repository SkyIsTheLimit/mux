import { TaskItem } from './task-item'
import type { TaskViewProps } from './use-task-groups'
import { cn } from '@/lib/utils'

export function TaskGroup({
  label,
  tasks,
  now,
  className,
  listClassName,
  ...actions
}: TaskViewProps & {
  label: string
  now: number
  className?: string
  listClassName?: string
}) {
  return (
    <section
      aria-label={label}
      className={cn('flex min-w-0 flex-col gap-2', className)}
    >
      <h3 className="flex items-baseline gap-2 text-sm font-medium">
        {label}
        <span className="text-xs text-muted-foreground tabular-nums">
          {tasks.length}
        </span>
      </h3>
      <ul className={cn('flex flex-col gap-2', listClassName)}>
        {tasks.map((task) => (
          <TaskItem key={task.id} task={task} now={now} {...actions} />
        ))}
      </ul>
    </section>
  )
}
