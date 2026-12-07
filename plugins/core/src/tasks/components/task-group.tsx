import type { LucideIcon } from 'lucide-react'
import { TaskStatusLabel } from './task-status-label.tsx'
import { TaskItem } from './task-item.tsx'
import type { TaskViewProps } from './use-task-groups.ts'
import { cn } from '@mux/ui/utils'

export function TaskGroup({
  label,
  icon,
  tasks,
  now,
  className,
  listClassName,
  ...actions
}: TaskViewProps & {
  label: string
  icon: LucideIcon
  now: number
  className?: string
  listClassName?: string
}) {
  return (
    <section
      aria-label={label}
      className={cn('flex min-w-0 flex-col gap-2', className)}
    >
      <h3>
        <TaskStatusLabel icon={icon} label={label} count={tasks.length} />
      </h3>
      <ul className={cn('flex flex-col gap-2', listClassName)}>
        {tasks.map((task) => (
          <TaskItem key={task.id} task={task} now={now} {...actions} />
        ))}
      </ul>
    </section>
  )
}
