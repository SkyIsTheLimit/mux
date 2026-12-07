import {
  Ban,
  Circle,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CircleX,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { Task } from '@mux/protocol'
import { useTaskNow } from './task-time.ts'
import type { TaskProjectOption } from './task-project-option.ts'

export type TaskViewProps = {
  tasks: Task[]
  projects: readonly TaskProjectOption[]
  busy: boolean
  onOpen: (task: Task) => void
  onBuild: (id: string, targetId?: string) => Promise<boolean>
}

const statuses: { value: Task['status']; label: string; icon: LucideIcon }[] = [
  { value: 'todo', label: 'To do', icon: Circle },
  { value: 'in_progress', label: 'In progress', icon: CircleDashed },
  { value: 'completed', label: 'Completed', icon: CircleCheck },
  { value: 'stopped', label: 'Stopped', icon: Ban },
  { value: 'failed', label: 'Failed', icon: CircleX },
  { value: 'interrupted', label: 'Interrupted', icon: CircleAlert },
]

export function taskGroupStatus(task: Task): Task['status'] {
  const status = task.runStatus ?? task.status
  return status === 'queued' || status === 'running' ? 'in_progress' : status
}

export function getTaskDisplayStatus(task: Task) {
  const status = taskGroupStatus(task)
  return statuses.find(({ value }) => value === status)
}

export function useTaskGroups(tasks: Task[]) {
  const now = useTaskNow()
  const groups = statuses.map(({ value, ...status }) => ({
    value,
    ...status,
    tasks: tasks.filter((task) => taskGroupStatus(task) === value),
  }))
  return { groups, now }
}
