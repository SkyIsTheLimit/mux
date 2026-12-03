import type { Machine, Task } from '@mux/protocol'
import { useTaskNow } from './task-time'

export type TaskViewProps = {
  tasks: Task[]
  projects: NonNullable<Machine['projects']>
  busy: boolean
  onOpen: (task: Task) => void
  onBuild: (id: string, targetId?: string) => Promise<boolean>
}

const statuses: { value: Task['status']; label: string }[] = [
  { value: 'todo', label: 'To do' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'stopped', label: 'Stopped' },
  { value: 'failed', label: 'Failed' },
  { value: 'interrupted', label: 'Interrupted' },
]

export function taskGroupStatus(task: Task): Task['status'] {
  const status = task.runStatus ?? task.status
  return status === 'queued' || status === 'running' ? 'in_progress' : status
}

export function useTaskGroups(tasks: Task[]) {
  const now = useTaskNow()
  const groups = statuses.map(({ value, label }) => ({
    value,
    label,
    tasks: tasks.filter((task) => taskGroupStatus(task) === value),
  }))
  return { groups, now }
}
