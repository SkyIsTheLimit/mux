import {
  Card,
  CardAction,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { EllipsisIcon, PlayIcon, RefreshCcw } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu'
import { Spinner } from '@/components/ui/spinner'
import type { Task } from '@mux/protocol'
import type { TaskViewProps } from './use-task-groups'
import { formatUpdatedAt } from './task-time'

export function TaskItem({
  task,
  projects,
  now,
  busy,
  onOpen,
  onBuild,
  layout = 'kanban',
}: Omit<TaskViewProps, 'tasks'> & {
  task: Task
  now: number
  layout?: 'list' | 'kanban'
}) {
  const title = task.title ?? task.content
  const project = projects.find(({ id }) => id === task.projectId)
  const worktreePath = project?.worktrees?.find(
    ({ id }) => id === task.worktreeId,
  )?.localPath
  const worktreeName =
    worktreePath?.split('/').filter(Boolean).at(-1) ?? worktreePath
  const updatedAt =
    task.updatedAt && task.updatedAt > 0 ? task.updatedAt : undefined
  const hasProject = task.projectName !== ''
  const isKanban = layout === 'kanban'
  const runStatus = task.runStatus ?? task.status
  const targets =
    project?.worktrees?.filter(({ online }) => online === true) ?? []
  const buildLabel = task.status === 'todo' ? 'Build' : 'Retry'
  const buildIcon = task.status === 'todo' ? <PlayIcon /> : <RefreshCcw />
  const action =
    hasProject &&
    (runStatus === 'queued' ? (
      <span role="status" aria-label="Queued" title="Queued">
        <EllipsisIcon
          aria-hidden="true"
          className="size-4 text-muted-foreground"
        />
      </span>
    ) : runStatus === 'running' ? (
      <Spinner aria-label="Pi is working on this task" />
    ) : task.status !== 'completed' && targets.length > 1 ? (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="outline"
              size="icon"
              aria-label={buildLabel}
              disabled={busy}
              className={`mx-2 ${isKanban ? '' : 'pointer-events-auto'}`}
            >
              {buildIcon}
            </Button>
          }
        />
        <DropdownMenuContent>
          {targets.map(({ id, machine, localPath }) => (
            <DropdownMenuItem
              key={id}
              onClick={() => void onBuild(task.id, id)}
            >
              {machine ? machine + ' · ' : ''}
              {localPath}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    ) : task.status !== 'completed' ? (
      <Button
        variant="outline"
        size="icon"
        aria-label={buildLabel}
        className={`mx-2 ${isKanban ? '' : 'pointer-events-auto'}`}
        disabled={busy || task.satelliteOnline !== true}
        onClick={() => {
          void onBuild(task.id)
        }}
      >
        {buildIcon}
      </Button>
    ) : null)
  const editButton = (
    <Button
      variant="ghost"
      className={
        isKanban
          ? 'absolute inset-0 h-full w-full rounded-xl'
          : 'absolute inset-0 h-full w-full rounded-none focus-visible:ring-inset'
      }
      aria-label={`Edit ${title}`}
      title={title}
      onClick={() => onOpen(task)}
    />
  )
  const updateTime = updatedAt && (
    <time
      dateTime={new Date(updatedAt).toISOString()}
      className={isKanban ? 'shrink-0' : 'truncate'}
    >
      {formatUpdatedAt(updatedAt, now)}
    </time>
  )

  if (!isKanban) {
    return (
      <li className="relative flex w-full min-w-0 items-center gap-0 border-b-0 py-1">
        {editButton}
        {runStatus !== 'completed' && (
          <div className="pointer-events-none relative flex w-12 shrink-0 justify-center">
            {action}
          </div>
        )}
        <div className="pointer-events-none relative min-w-0 flex-1">
          <div className="truncate font-heading text-sm leading-snug font-medium text-foreground/75">
            {title}
          </div>
        </div>
        {(updatedAt || hasProject) && (
          <div className="pointer-events-none relative flex gap-2 text-right text-xs text-muted-foreground">
            {updateTime}
            {hasProject && (
              <span className="truncate text-muted-foreground/75">
                {task.projectName}
                {worktreeName && ` · ${worktreeName}`}
              </span>
            )}
          </div>
        )}
      </li>
    )
  }

  const shortWorktreeName = worktreeName
    ? Array.from(worktreeName).slice(0, 6).join('')
    : undefined

  return (
    <li className="min-w-0">
      <Card size="sm" className="relative">
        {editButton}
        <CardHeader className="pointer-events-none">
          <CardTitle className="relative min-w-0 truncate">{title}</CardTitle>
          <CardDescription className="relative min-w-0 truncate">
            {task.content}
          </CardDescription>
          <div className="relative col-span-full flex min-h-4 min-w-0 items-baseline gap-2 text-xs text-muted-foreground">
            {updateTime}
            {task.projectName && (
              <span className="ml-auto min-w-0 wrap-anywhere text-right">
                {task.projectName}
                {shortWorktreeName && ` · ${shortWorktreeName}`}
              </span>
            )}
          </div>
          {action && (
            <CardAction className="pointer-events-auto relative flex flex-col items-end gap-1">
              {action}
            </CardAction>
          )}
        </CardHeader>
      </Card>
    </li>
  )
}
