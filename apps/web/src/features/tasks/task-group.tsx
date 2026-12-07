import type { LucideIcon } from 'lucide-react'
import { TaskStatusLabel } from './task-status-label'
import { TaskItem } from './task-item'
import type { TaskViewProps } from './use-task-groups'
import { cn } from '@/lib/utils'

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
